import { Icon } from "../components/Icon";

export type Outcome = "correct" | "partial" | "incorrect";

const GLYPHS = { correct: "check", partial: "minus", incorrect: "x" } as const;

/**
 * How a check came out, as a filled mark: a check, a dash or a cross, or an empty ring for a question
 * never answered. `label` says it where no words do.
 */
export function Mark({ outcome, label, large = false }: { outcome: Outcome | "none"; label?: string; large?: boolean }) {
  return (
    <span
      className={`mark mark-${outcome}${large ? " mark-large" : ""}`}
      role={label === undefined ? undefined : "img"}
      aria-label={label}
      aria-hidden={label === undefined ? true : undefined}
    >
      {outcome === "none" ? null : <Icon name={GLYPHS[outcome]} size={large ? 16 : 12} strokeWidth={2.8} />}
    </span>
  );
}

/** A guess is not a result, so it is a plain question mark beside one. `label` says it where no words do. */
export function GuessMark({ label }: { label?: string }) {
  return (
    <span className="mark mark-guess" role={label === undefined ? undefined : "img"} aria-label={label} aria-hidden={label === undefined ? true : undefined} title={label}>
      <Icon name="question" size={13} strokeWidth={2.2} />
    </span>
  );
}
