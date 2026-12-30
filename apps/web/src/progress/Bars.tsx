import type { CSSProperties } from "react";

/** The two counts every course, folder and set has. */
export interface Counts {
  right: number;
  answered: number;
  total: number;
}

function said({ right, answered, total }: Counts): string {
  return `${String(answered)} of ${String(total)} answered, ${String(right)} fully right`;
}

const share = (part: number, total: number) => (total === 0 ? 0 : (part / total) * 100);

/** How much is answered: fully right in green, the rest of the answers in gray, over an empty track. */
export function ResultBar(counts: Counts) {
  const { right, answered, total } = counts;
  return (
    <span className="result-bar" role="img" aria-label={said(counts)}>
      {right > 0 ? <span className="result-bar-right" style={{ width: `${String(share(right, total))}%` }} /> : null}
      {answered > right ? <span className="result-bar-answered" style={{ width: `${String(share(answered - right, total))}%` }} /> : null}
    </span>
  );
}

/** The same two counts around a circle; `percent` writes how much is answered inside it. */
export function ResultRing({ size, stroke, percent = false, ...counts }: Counts & { size: number; stroke: number; percent?: boolean }) {
  const { right, answered, total } = counts;
  const middle = size / 2;
  const radius = (size - stroke) / 2;
  const round = 2 * Math.PI * radius;
  const arc = (part: number) => `${String((share(part, total) / 100) * round)} ${String(round)}`;
  return (
    <span className="ring" style={{ "--ring": `${String(size)}px` } as CSSProperties} role="img" aria-label={said(counts)}>
      <svg viewBox={`0 0 ${String(size)} ${String(size)}`} strokeWidth={stroke} aria-hidden="true">
        <circle className="ring-track" cx={middle} cy={middle} r={radius} />
        {answered > 0 ? <circle className="ring-answered" cx={middle} cy={middle} r={radius} strokeDasharray={arc(answered)} /> : null}
        {right > 0 ? <circle className="ring-right" cx={middle} cy={middle} r={radius} strokeDasharray={arc(right)} /> : null}
      </svg>
      {percent ? (
        <span className="ring-percent" aria-hidden="true">
          {Math.round(share(answered, total))}
          <small>%</small>
        </span>
      ) : null}
    </span>
  );
}

/**
 * One question of a set, in question order. Its height says how it came out, so the strip reads
 * without color: full for fully right, half for partly right, a low stub for missed. A timed exam
 * shows only answered and skipped, never right or wrong.
 */
export type StripStep = "right" | "partial" | "missed" | "answered" | "skipped" | "todo";

/** The widest gap between steps; pages.css narrows it where there is less room. A long set becomes one continuous bar. */
function stripGap(count: number): string {
  if (count <= 40) return "3px";
  if (count <= 100) return "1px";
  return "0px";
}

/** A set's questions, one step each. `current` is the question on screen, from 0. */
export function ResultStrip({ steps, current = null }: { steps: readonly StripStep[]; current?: number | null }) {
  return (
    <span className="strip" style={{ "--strip-gap": stripGap(steps.length), "--strip-count": steps.length } as CSSProperties} aria-hidden="true">
      {steps.map((step, index) => (
        <span key={index} className={`strip-step strip-${step}${index === current ? " strip-now" : ""}`} />
      ))}
    </span>
  );
}
