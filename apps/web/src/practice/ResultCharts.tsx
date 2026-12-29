import { ResultBar } from "../progress/Bars";
import { GuessMark, Mark, type Outcome } from "../progress/Marks";

/**
 * The score at a glance: a bar split into fully right, partly right and missed (and not answered,
 * for an exam), then each count under its mark. The counts carry the numbers; the bar is only a
 * picture of them. A guess is not an outcome, so guesses have a line of their own.
 */
export function ScoreSummary({
  right,
  partial,
  missed,
  guessed = 0,
  unanswered = 0,
}: {
  right: number;
  partial: number;
  missed: number;
  /** Answers marked as a guess. */
  guessed?: number;
  /** An exam's questions left unanswered. */
  unanswered?: number;
}) {
  const outcomes: { outcome: Outcome | "none"; label: string; count: number }[] = [
    { outcome: "correct", label: "Fully right", count: right },
    { outcome: "partial", label: "Partly right", count: partial },
    { outcome: "incorrect", label: "Missed", count: missed },
  ];
  if (unanswered > 0) outcomes.push({ outcome: "none", label: "Not answered", count: unanswered });
  return (
    <div className="result-score">
      <div className="result-split" aria-hidden="true">
        {outcomes.map(({ outcome, count }) => (count > 0 ? <span key={outcome} className={`result-split-${outcome}`} style={{ flexGrow: count }} /> : null))}
      </div>
      <ul className="result-stats" aria-label="Score summary">
        {outcomes.map(({ outcome, label, count }) => (
          <li key={outcome}>
            <strong>
              <Mark outcome={outcome} />
              {count}
            </strong>
            {label}
          </li>
        ))}
      </ul>
      {guessed > 0 ? (
        <p className="result-guesses">
          <GuessMark />
          {guessed} of these {guessed === 1 ? "was" : "were"} a guess
        </p>
      ) : null}
    </div>
  );
}

/** A breakdown, such as by clinical judgment step: how many of each row's questions were fully right. */
export function MeterList({ label, rows }: { label: string; rows: readonly { label: string; right: number; total: number }[] }) {
  return (
    <ul className="judgment" aria-label={label}>
      {rows.map((row) => (
        <li key={row.label}>
          <span className="judgment-step">{row.label}</span>
          <span className="judgment-meter" aria-hidden="true">
            <ResultBar right={row.right} answered={row.right} total={row.total} />
          </span>
          <span className="judgment-count">
            {row.right} of {row.total}
          </span>
        </li>
      ))}
    </ul>
  );
}
