import type { ExamLength, ExamPreview, ExamRules } from "../api";
import { minutesText } from "./names";

/** A length as the setup's address and the segmented control carry it: "20", "40", "60" or "all". */
export type LengthKey = `${ExamLength}`;

export function lengthKey(length: ExamLength): LengthKey {
  return length === "all" ? "all" : (String(length) as LengthKey);
}

/** The length a key names, back in the shape POST takes (a number, or `all`). */
export function lengthOf(key: LengthKey): ExamLength {
  return key === "all" ? "all" : (Number(key) as Exclude<ExamLength, "all">);
}

/** The default length, the one an exam started without a length draws: ExamRules.maxQuestions (40). */
export function defaultLength(rules: Pick<ExamRules, "maxQuestions" | "lengths">): ExamLength {
  return rules.lengths.find((length) => length === rules.maxQuestions) ?? rules.lengths[0] ?? "all";
}

/** The length a key from an address names, when the server offers it; otherwise, or with no key, the default length. */
export function lengthFrom(rules: Pick<ExamRules, "maxQuestions" | "lengths">, key: string | null): ExamLength {
  return rules.lengths.find((length) => lengthKey(length) === key) ?? defaultLength(rules);
}

/** The length in words, as a ceiling, since the twin page reads no plan: "Up to 40 questions" or "All questions". */
export function lengthText(length: ExamLength): string {
  return length === "all" ? "All questions" : `Up to ${String(length)} questions`;
}

/** The choices, in the order the server says to offer them: "20", "40", "60", "All". */
export function lengthOptions(rules: Pick<ExamRules, "lengths">): { value: LengthKey; label: string }[] {
  return rules.lengths.map((length) => ({ value: lengthKey(length), label: length === "all" ? "All" : String(length) }));
}

/**
 * The line after the folders' split that says why the exam is not the length picked, or what All
 * means: "Fewer than 60, so it’s all of them at 1.5 minutes each.", "All of them at 1.5 minutes
 * each.", or, past the most All draws, "All is at most 1000 questions, drawn in proportion, at 1.5 minutes each."
 * Empty when the exam is the length picked.
 */
export function lengthNote(preview: Pick<ExamPreview, "questionCount" | "folders">, rules: Pick<ExamRules, "secondsPerQuestion" | "allMaxQuestions">, length: ExamLength): string {
  const each = `at ${minutesText(rules.secondsPerQuestion)} each`;
  if (length !== "all") return preview.questionCount < length ? `Fewer than ${String(length)}, so it’s all of them ${each}.` : "";
  const held = preview.folders.reduce((sum, folder) => sum + folder.questionCount, 0);
  if (held > preview.questionCount) return `All is at most ${String(rules.allMaxQuestions)} questions, drawn in proportion, ${each}.`;
  return `All of them ${each}.`;
}

/** How many questions an exam at `length` takes from folders holding `held`: the length, or all of them when they hold fewer. */
export function drawnAt(rules: Pick<ExamRules, "allMaxQuestions">, length: ExamLength, held: number): number {
  return Math.min(length === "all" ? rules.allMaxQuestions : length, held);
}

/** Whether a length other than the one drawn gives folders holding `held` a different number of questions. */
export function otherLengthsDiffer(rules: Pick<ExamRules, "lengths" | "allMaxQuestions">, drawn: number, held: number): boolean {
  return rules.lengths.some((length) => drawnAt(rules, length, held) !== drawn);
}
