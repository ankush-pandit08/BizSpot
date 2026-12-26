import asyncio
import json
from functools import partial

import httpx
import pytest

from bizspot import main
from bizspot.openrouter_requirements import PLAN_SCHEMA, extract_with_openrouter

PLAN = "In Pune I want a coffeehouse for students. I have 8 lakhs to get started and 27k a month for the lease."


def _plan(**changes):
    result = dict.fromkeys(PLAN_SCHEMA["properties"])
    result.update(
        city="Pune",
        category="cafe",
        investment_inr=800_000,
        monthly_rent_inr=27_000,
        target_customers="students",
    )
    result.update(changes)
    return result


def _completion(result):
    return httpx.Response(
        200,
        json={"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(result)}}]},
    )


def _call_api(monkeypatch, responder, text=PLAN, *, configured=True):
    if configured:
        monkeypatch.setenv("OPENROUTER_API_KEY", "openrouter-test-fixture")
    else:
        monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    monkeypatch.delenv("OPENROUTER_MODEL", raising=False)
    provider = partial(extract_with_openrouter, transport=httpx.MockTransport(responder))
    monkeypatch.setattr(main, "extract_with_openrouter", provider)

    async def request():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=main.app), base_url="http://testserver"
        ) as client:
            response = await client.post("/v1/requirements", json={"text": text})
        assert response.status_code == 200
        return response.json()

    return asyncio.run(request())


def test_openrouter_populates_filters_and_resolves_a_mentioned_place(monkeypatch):
    def respond(request):
        assert request.url == "https://openrouter.ai/api/v1/chat/completions"
        assert request.headers["Authorization"] == "Bearer openrouter-test-fixture"
        assert request.extensions["timeout"]["read"] == 12
        sent = json.loads(request.content)
        assert sent["messages"][-1] == {"role": "user", "content": PLAN}
        assert sent["model"] == "openai/gpt-oss-20b"
        assert sent["provider"] == {"require_parameters": True, "ignore": ["groq"]}
        schema = sent["response_format"]["json_schema"]
        assert schema["strict"] is True
        assert "location_id" not in schema["schema"]["properties"]
        return _completion(_plan())

    answer = _call_api(monkeypatch, respond)
    assert answer["method"] == "openrouter"
    assert answer["location"]["id"] == 1259229
    assert answer["requirements"] == {
        key: value
        for key, value in {**_plan(), "location_id": 1259229}.items()
        if key != "business_profile"
    }


@pytest.mark.parametrize(
    ("city", "text"),
    [
        (
            "Mumbai",
            PLAN,
        ),
        (
            "Kalyan",
            "I want to open a coffeehouse in Kalyan.",
        ),
    ],
)
def test_openrouter_does_not_select_unmentioned_or_ambiguous_places(monkeypatch, city, text):
    answer = _call_api(monkeypatch, lambda _: _completion(_plan(city=city)), text)
    assert answer["method"] == "openrouter"
    assert answer["location"] is None
    assert answer["requirements"]["city"] is None
    assert answer["unresolved_location"] is True
    assert answer["requirements"]["location_id"] is None


@pytest.mark.parametrize(
    "result",
    [
        httpx.Response(429),
        httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": []}]}),
        _completion(_plan(monthly_rent_inr="27000")),
        _completion(_plan(location_id=123)),
        _completion({"city": "Pune"}),
    ],
)
def test_openrouter_failure_or_invalid_filters_use_local_rules(monkeypatch, result):
    answer = _call_api(monkeypatch, lambda _: result, "A café in Pune with rent of ₹30000.")
    assert answer["method"] == "local_rules"
    assert answer["location"]["id"] == 1259229
    assert answer["requirements"]["monthly_rent_inr"] == 30000


def test_missing_key_does_not_send_the_plan_outside_bizspot(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "unused-legacy-fixture")

    def respond(request):
        pytest.fail("OpenRouter request attempted without a configured key")

    answer = _call_api(monkeypatch, respond, "I want to open a café near me.", configured=False)
    assert answer["method"] == "local_rules"
    assert answer["unresolved_location"] is False


def test_openrouter_extracts_locations_and_custom_comparable_tags(monkeypatch):
    note = "A hair salon for shoppers near a market in Pune with monthly rent of 27000."
    profile = {
        "name": "Hair salon",
        "competitor_tags": [{"key": "shop", "value": "hairdresser"}],
        "customer_places": ["market", "retail"],
    }
    answer = _call_api(
        monkeypatch, lambda _: _completion(_plan(category=None, business_profile=profile)), note
    )
    assert answer["method"] == "openrouter"
    assert answer["business_profile"] == profile
    assert answer["location"]["id"] == 1259229
    assert answer["requirements"]["category"] is None


def test_openrouter_normalizes_a_known_bicycle_shop_alias(monkeypatch):
    profile = {
        "name": "Bicycle shop",
        "competitor_tags": [{"key": "shop", "value": "cycle_shop"}],
        "customer_places": ["campus"],
    }
    answer = _call_api(
        monkeypatch,
        lambda _: _completion(_plan(category=None, business_profile=profile)),
        "A bicycle repair shop near colleges in Pune",
    )
    assert answer["business_profile"]["competitor_tags"] == [{"key": "shop", "value": "bicycle"}]
