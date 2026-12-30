import type { ReactNode } from "react";
import { Icon } from "../components/Icon";
import { GuessMark, Mark, type Outcome } from "../progress/Marks";
import { FORMAT_LABELS, questionTitle, type LoadedQuestion } from "./model";

/** One question of a finished set or exam: how it came out, opening to its text and explanation. */
export function QuestionResult({
  question,
  position,
  outcome,
  label,
  points,
  guessed,
  children,
}: {
  question: LoadedQuestion;
  position: number;
  outcome: Outcome | "none";
  /** The outcome in the server's words. */
  label: string;
  points: { got: number; max: number } | null;
  guessed: boolean;
  children: ReactNode;
}) {
  return (
    <details className="result-question">
      <summary>
        <Mark outcome={outcome} label={label} />
        <span className="result-question-copy">
          <span className="result-question-title question-title">
            {position}. {questionTitle(question)}
          </span>
          <span className="list-meta">
            {FORMAT_LABELS[question.question.type]}
            {outcome === "none" ? " · Not answered" : ""}
            {points === null || outcome === "none" ? "" : ` · ${String(points.got)} of ${String(points.max)} ${points.max === 1 ? "point" : "points"}`}
          </span>
        </span>
        {guessed ? <GuessMark label="Guessed" /> : null}
        <Icon name="chevron-right" size={16} strokeWidth={2} />
      </summary>
      <div className="result-detail">{children}</div>
    </details>
  );
}
