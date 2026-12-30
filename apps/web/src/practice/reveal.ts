/** How one part of a checked answer came out: hers and right, hers and wrong, right but not picked, or neither. */
export type Outcome = "correct" | "wrong" | "missed" | "dim";

export function markText(selected: boolean, correct: boolean): string {
  if (selected && correct) return "Your answer · Correct";
  if (selected) return "Your answer · Not correct";
  if (correct) return "Missed";
  return "Not selected";
}

export function orderResult(original: number, index: number): string {
  return original === index ? "Right position" : `Belongs in position ${String(original + 1)}`;
}

export function revealState(selected: boolean, correct: boolean): Outcome {
  if (selected && correct) return "correct";
  if (selected) return "wrong";
  if (correct) return "missed";
  return "dim";
}

/** Names a choice's reason in the column beside the question, which shows one question at a time. */
export function reasonId(original: number): string {
  return `reason-${String(original)}`;
}
