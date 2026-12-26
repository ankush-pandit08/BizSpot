"use client";

import { ArrowRight, MessageCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiPost, evidenceDate, type Area } from "@/lib/pilot";

const suggestions = [
  ["area", "Why this area?"],
  ["competition", "Fewer mapped competitors"],
  ["compare", "Compare with a ranked area"],
  ["gaps", "What should I check in person?"],
] as const;

type Topic = (typeof suggestions)[number][0];
type Citation = { name: string; url: string };
type EvidenceAnswer = {
  status: "answered" | "insufficient" | "unsupported";
  lines: string[];
  source: (Citation & { dataset_timestamp: string }) | null;
  examples: Citation[];
};

export function EvidenceQuestions({
  analysisId,
  area,
}: {
  analysisId: string;
  area?: Area;
}) {
  return (
    <details className="panel evidence-questions">
      <summary>
        <span>
          <MessageCircle aria-hidden="true" size={17} /> Ask about this analysis
        </span>
      </summary>
      <QuestionForm
        key={analysisId + ":" + (area?.id ?? "")}
        analysisId={analysisId}
        area={area}
      />
    </details>
  );
}

function QuestionForm({
  analysisId,
  area,
}: {
  analysisId: string;
  area?: Area;
}) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<EvidenceAnswer | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  async function ask(input: { topic: Topic } | { question: string }) {
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    setBusy(true);
    setAnswer(null);
    setError("");
    try {
      const result = await apiPost<EvidenceAnswer>(
        "analysis-questions",
        { analysis_id: analysisId, area_id: area?.id ?? null, ...input },
        request.signal,
      );
      if (!request.signal.aborted) setAnswer(result);
    } catch (err) {
      if (!request.signal.aborted)
        setError(
          err instanceof Error
            ? err.message
            : "Could not load an answer. Try again.",
        );
    } finally {
      if (!request.signal.aborted) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <div className="evidence-questions-body">
      <p className="filter-note">
        {area
          ? "Selected area · " +
            (area.landmark ? "near " + area.landmark + " · " : "") +
            area.name
          : "Questions use this search’s mapped evidence."}
      </p>
      <div
        className="question-suggestions"
        role="group"
        aria-label="Suggested questions"
      >
        {suggestions.map(([topic, label]) => (
          <button
            key={topic}
            type="button"
            disabled={busy}
            onClick={() => void ask({ topic })}
          >
            {label}
          </button>
        ))}
      </div>
      <form
        className="question-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (question.trim().length >= 3)
            void ask({ question: question.trim() });
        }}
      >
        <label htmlFor="evidence-question">Your question</label>
        <div className="question-input-row">
          <input
            id="evidence-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={240}
            minLength={3}
            required
            placeholder="e.g. Compare B2 and C4"
            aria-describedby="evidence-question-help"
          />
          <button
            className="button"
            type="submit"
            disabled={busy || question.trim().length < 3}
          >
            Ask <ArrowRight aria-hidden="true" size={16} />
          </button>
        </div>
        <p id="evidence-question-help" className="filter-note">
          BizSpot may send your typed question to OpenRouter to understand it.
        </p>
      </form>
      <div className="question-response" aria-live="polite" aria-atomic="true">
        {busy && <p>Checking this analysis…</p>}
        {error && <p className="question-error">{error}</p>}
        {answer && (
          <div className="evidence-answer" data-status={answer.status}>
            {answer.lines.map((line, index) => (
              <p key={index}>{line}</p>
            ))}
            {answer.source && (
              <p className="filter-note">
                Map data from{" "}
                <a href={answer.source.url} target="_blank" rel="noreferrer">
                  {answer.source.name}
                </a>{" "}
                dated{" "}
                <time dateTime={answer.source.dataset_timestamp}>
                  {evidenceDate(answer.source.dataset_timestamp)}
                </time>
              </p>
            )}
            {answer.examples.length > 0 && (
              <ul aria-label="Example map records">
                {answer.examples.map((example) => (
                  <li key={example.url}>
                    <a href={example.url} target="_blank" rel="noreferrer">
                      {example.name}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
