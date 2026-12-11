import { describe, expect, it } from "vitest";
import type { ExamLength, ExamRules } from "../api";
import { defaultLength, drawnAt, lengthFrom, lengthKey, lengthNote, lengthOf, lengthOptions, lengthText, otherLengthsDiffer } from "./length";

const RULES: ExamRules = { maxQuestions: 40, fullTimeSeconds: 3600, secondsPerQuestion: 90, lengths: [20, 40, 60, "all"], allMaxQuestions: 1000 };

function plan(questionCount: number, held: number[]) {
  return { questionCount, folders: held.map((count, index) => ({ id: `f${String(index)}`, name: `Week ${String(index + 1)}`, questionCount: count, drawn: 0, source: "practice" as const })) };
}

describe("lengths", () => {
  it("offers the server's lengths in its order, and round-trips each through its key", () => {
    expect(lengthOptions(RULES)).toEqual([
      { value: "20", label: "20" },
      { value: "40", label: "40" },
      { value: "60", label: "60" },
      { value: "all", label: "All" },
    ]);
    for (const length of RULES.lengths) expect(lengthOf(lengthKey(length))).toBe(length);
  });

  it("reads a length from an address when the server offers it, and the default 40 otherwise", () => {
    expect(lengthFrom(RULES, "20")).toBe(20);
    expect(lengthFrom(RULES, "60")).toBe(60);
    expect(lengthFrom(RULES, "all")).toBe("all");
    for (const key of [null, "", "50", "All", "40.0", "1000"]) expect(lengthFrom(RULES, key)).toBe(40);
  });

  it("says a length in words, as a ceiling", () => {
    expect(lengthText(20)).toBe("Up to 20 questions");
    expect(lengthText(40)).toBe("Up to 40 questions");
    expect(lengthText(60)).toBe("Up to 60 questions");
    expect(lengthText("all")).toBe("All questions");
  });

  it("starts at the server's default length", () => {
    expect(defaultLength(RULES)).toBe(40);
    expect(defaultLength({ maxQuestions: 25, lengths: [20, "all"] })).toBe(20);
  });
});

describe("lengthNote", () => {
  it("says nothing when the exam is the length picked", () => {
    for (const length of [20, 40, 60] as ExamLength[]) expect(lengthNote(plan(length as number, [100]), RULES, length)).toBe("");
  });

  it("says when the folders hold fewer than the length picked", () => {
    expect(lengthNote(plan(22, [22]), RULES, 40)).toBe("Fewer than 40, so it’s all of them at 1.5 minutes each.");
    expect(lengthNote(plan(50, [50]), RULES, 60)).toBe("Fewer than 60, so it’s all of them at 1.5 minutes each.");
  });

  it("says what All draws, and its cap", () => {
    expect(lengthNote(plan(150, [100, 50]), RULES, "all")).toBe("All of them at 1.5 minutes each.");
    expect(lengthNote(plan(1000, [600, 500]), RULES, "all")).toBe("All is at most 1000 questions, drawn in proportion, at 1.5 minutes each.");
  });
});

describe("otherLengthsDiffer", () => {
  it("is true only when some length draws a different number from the folders", () => {
    expect(drawnAt(RULES, "all", 1200)).toBe(1000);
    expect(drawnAt(RULES, 60, 26)).toBe(26);
    expect(otherLengthsDiffer(RULES, 40, 217)).toBe(true);
    expect(otherLengthsDiffer(RULES, 26, 26)).toBe(true);
    expect(otherLengthsDiffer(RULES, 12, 12)).toBe(false);
  });
});
