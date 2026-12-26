import asyncio
import json
from datetime import UTC, datetime, timedelta
from functools import partial

import httpx

from bizspot import analysis_context, evidence_questions, main
from bizspot.analysis_context import AnalysisContext
from bizspot.evidence_questions import (
    EvidenceQuestion,
    answer_question,
)
from bizspot.locations import DATA_BOUNDS
from bizspot.models import EvidenceSource, Poi
from bizspot.provider import DEFAULT_ENDPOINT, Dataset
from bizspot.scoring import score


def mapped_data(*, age=0, empty=False):
    now = datetime.now(UTC)
    outline = score("cafe", None)
    centres = {area.id: area.center for area in outline.areas}
    observations = (
        ("D4", "campus"),
        ("D4", "office"),
        ("D4", "cafe"),
        ("D4", "cafe"),
        ("D4", "transport"),
        ("A1", "campus"),
        ("A1", "cafe"),
    )
    points = (
        []
        if empty
        else [
            Poi(
                id=f"node/{index}",
                name=f"Test mapped {category} {index}",
                category=category,
                coordinates=centres[area],
                source_url="https://example.invalid/do-not-use",
            )
            for index, (area, category) in enumerate(observations, 1)
        ]
    )
    return Dataset(
        points,
        EvidenceSource(
            retrieved_at=now,
            dataset_timestamp=now - timedelta(days=age),
            provider_url=DEFAULT_ENDPOINT,
            geographic_bounds=DATA_BOUNDS,
            sample_size=len(points),
            state="snapshot",
        ),
    )


def test_http_questions_reuse_the_named_analysis_and_cite_known_records(monkeypatch):
    monkeypatch.setattr(main, "analysis_context", AnalysisContext())

    class Provider:
        calls = 0

        async def fetch(self, _):
            self.calls += 1
            return mapped_data()

    provider = Provider()
    monkeypatch.setattr(main, "provider", provider)

    async def exercise():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=main.app),
            base_url="http://testserver",
        ) as client:
            analysis = (
                await client.post(
                    "/v1/analysis",
                    json={"location_id": 1268295, "category": "cafe"},
                )
            ).json()
            token = analysis["analysis_id"]
            assert len(token) == 32
            by_id = {area["id"]: area for area in analysis["areas"]}
            top = analysis["areas"][0]
            endpoint = "/v1/analysis-questions"

            async def ask(**question):
                response = await client.post(endpoint, json={"analysis_id": token, **question})
                assert response.status_code == 200
                return response.json()

            response = await ask(question="Why is the first area ranked first?")
            assert response["status"] == "answered"
            assert top["name"] in response["lines"][0]
            assert f"{top['suitability']} / 100" in " ".join(response["lines"])
            assert (
                response["source"]["dataset_timestamp"] == analysis["source"]["dataset_timestamp"]
            )
            assert response["examples"]
            assert all(
                item["url"]
                in {"https://www.openstreetmap.org/" + poi["id"] for poi in analysis["points"]}
                for item in response["examples"]
            )

            competition = await ask(topic="competition")
            assert "Among ranked areas" in competition["lines"][0]
            assert "A1" in competition["lines"][0]
            pair = await ask(question="Compare A1 and D4")
            assert "Grid cell A1" in pair["lines"][0]
            assert "Grid cell D4" in pair["lines"][1]
            assert "fewer similar businesses recorded" in " ".join(pair["lines"])
            selected = await ask(topic="area", area_id="D4")
            assert f"{by_id['D4']['anchor_count']} mapped places" in selected["lines"][0]
            gaps = await ask(question="What if my rent budget doubles?")
            assert "does not change the map scores" in gaps["lines"][0]
            out_of_scope = await ask(question="Compare A1 and H99")
            assert out_of_scope["status"] == "unsupported"
            for question in ("Why is Mumbai ranked first?", "Which area ranks first in Mumbai?"):
                another_place = await ask(question=question)
                assert another_place["status"] == "unsupported"
                assert "other place" in another_place["lines"][0]

            fabricated = await client.post(
                endpoint,
                json={
                    "analysis_id": token,
                    "topic": "area",
                    "analysis": {"points": []},
                },
            )
            assert fabricated.status_code == 422
            unknown = await client.post(endpoint, json={"analysis_id": "a" * 32, "topic": "top"})
            assert unknown.status_code == 404
        assert provider.calls == 1

    asyncio.run(exercise())


def test_questions_keep_absent_empty_and_stale_evidence_distinct(monkeypatch):
    async def unexpected_openrouter(*args, **kwargs):
        raise AssertionError("Missing evidence did not need external classification")

    monkeypatch.setattr(evidence_questions, "request_openrouter_form", unexpected_openrouter)
    request = EvidenceQuestion(analysis_id="a" * 32, topic="top")
    missing = asyncio.run(answer_question(score("cafe", None), request))
    assert missing.status == "insufficient" and missing.source is None
    assert "unavailable" in missing.lines[0]
    empty = asyncio.run(answer_question(score("cafe", mapped_data(empty=True)), request))
    assert empty.status == "insufficient" and empty.source is not None
    assert "zero mapped places" in empty.lines[0]
    stale = asyncio.run(answer_question(score("cafe", mapped_data(age=8)), request))
    assert stale.status == "insufficient" and stale.source is not None
    assert any("older than seven days" in line for line in stale.lines)
    assert not stale.examples


def test_openrouter_receives_only_the_question_and_cannot_supply_answer_text(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-only-value")
    question = "सबसे अच्छा इलाका कौन सा है?"
    analysis = score("cafe", mapped_data())
    request = EvidenceQuestion(analysis_id="a" * 32, area_id="D4", question=question)
    original = evidence_questions.request_openrouter_form

    def mock_handler(fields):
        def respond(http_request):
            assert http_request.url == "https://openrouter.ai/api/v1/chat/completions"
            assert http_request.headers["Authorization"] == "Bearer test-only-value"
            body = json.loads(http_request.content)
            assert body["messages"][-1] == {"role": "user", "content": question}
            assert body["response_format"]["json_schema"]["name"] == "bizspot_evidence_topic"
            assert "Test mapped" not in http_request.content.decode()
            assert request.analysis_id not in http_request.content.decode()
            assert "D4" not in http_request.content.decode()
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "finish_reason": "stop",
                            "message": {"content": json.dumps(fields)},
                        }
                    ],
                },
            )

        return respond

    monkeypatch.setattr(
        evidence_questions,
        "request_openrouter_form",
        partial(
            original,
            transport=httpx.MockTransport(mock_handler({"topic": "top"})),
        ),
    )
    answer = asyncio.run(answer_question(analysis, request))
    assert answer.status == "answered" and answer.source is not None
    assert "first in this analysis" in answer.lines[0]

    monkeypatch.setattr(
        evidence_questions,
        "request_openrouter_form",
        partial(
            original,
            transport=httpx.MockTransport(
                mock_handler({"topic": "top", "answer": "Fake score 999"})
            ),
        ),
    )
    invalid = asyncio.run(answer_question(analysis, request))
    assert invalid.status == "unsupported"
    assert "Fake score" not in " ".join(invalid.lines)


def test_analysis_references_are_bounded_and_expire(monkeypatch):
    clock = [1]
    monkeypatch.setattr(analysis_context, "monotonic", lambda: clock[0])
    context = AnalysisContext(capacity=1, lifetime=5)
    first = context.remember(score("cafe", mapped_data()))
    assert context.get(first.analysis_id) == first
    second = context.remember(score("cafe", None))
    assert context.get(first.analysis_id) is None
    assert context.get(second.analysis_id) == second
    clock[0] = 6
    assert context.get(second.analysis_id) is None
    old = score("cafe", mapped_data(age=8)).model_copy(update={"status": "complete"})
    assert context.get(context.remember(old).analysis_id) is None
