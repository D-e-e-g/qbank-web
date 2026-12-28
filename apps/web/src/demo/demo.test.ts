// Intent: the approved demo plan - three newly written data-reading questions, two single answer and
// one select-all with the usual partial credit, scored on the page by a fixed answer key.
import { describe, expect, it } from "vitest";
import type { LoadedQuestion } from "../practice/model";
import { gradeSample } from "./grade";
import { demoSet } from "./questions";

const [library, garden, repairs] = demoSet().questions as [LoadedQuestion, LoadedQuestion, LoadedQuestion];

/** Where the options with these words are stored, which is what an answer holds. */
function indexesOf(loaded: LoadedQuestion, words: readonly string[]): number[] {
  if (loaded.question.type !== "single" && loaded.question.type !== "sata") throw new Error("expected a choice question");
  const { options } = loaded.question;
  return words.map((word) => {
    const index = options.findIndex((option) => option.t.startsWith(word));
    if (index === -1) throw new Error(`no option starts with ${word}`);
    return index;
  });
}

function pickOne(loaded: LoadedQuestion, word: string) {
  return gradeSample(loaded.question, { type: "single", choice: indexesOf(loaded, [word])[0] ?? -1 });
}

function pickMany(...words: string[]) {
  return gradeSample(garden.question, { type: "sata", picks: indexesOf(garden, words) });
}

/** The first cell of the row that scores highest. */
function topRow(loaded: LoadedQuestion, score: (first: number, second: number) => number): string {
  const rows = (loaded.table?.rows ?? []).map(([name = "", first, second]) => ({ name, score: score(Number(first), Number(second)) }));
  return rows.sort((a, b) => b.score - a.score)[0]?.name ?? "";
}

describe("the demo's answer key", () => {
  it("agrees with each single-answer question's own table", () => {
    expect(pickOne(library, topRow(library, (morning, afternoon) => morning + afternoon))?.status).toBe("correct");
    expect(pickOne(repairs, topRow(repairs, (broughtIn, fixed) => fixed / broughtIn))?.status).toBe("correct");
  });

  it("gives a single answer one point or none, with no points line", () => {
    expect(pickOne(library, "Wednesday")).toEqual({ status: "correct", points: 1, maxPoints: 1, label: "Correct", pointsText: null, ruleText: null });
    expect(pickOne(library, "Tuesday")).toEqual({ status: "incorrect", points: 0, maxPoints: 1, label: "Not correct", pointsText: null, ruleText: null });
  });
});

describe("the demo's select-all score", () => {
  const rule = "+1 for each correct choice, -1 for each wrong one";

  it("is full only for every correct choice and no wrong one", () => {
    expect(pickMany("The week with", "The same number", "More tomatoes")).toEqual({
      status: "correct",
      points: 3,
      maxPoints: 3,
      label: "Correct",
      pointsText: "3 of 3 points",
      ruleText: rule,
    });
  });

  it("is partial for some of them, and each wrong pick takes a point back", () => {
    expect(pickMany("The same number", "More tomatoes")).toMatchObject({ status: "partial", points: 2, label: "Partly correct", pointsText: "2 of 3 points" });
    expect(pickMany("The same number", "More tomatoes", "The water added")).toMatchObject({ status: "partial", points: 1, pointsText: "1 of 3 points" });
  });

  it("never goes below zero", () => {
    expect(pickMany("More tomatoes", "The water added", "Adding more water")).toMatchObject({ status: "incorrect", points: 0, label: "Not correct", pointsText: "0 of 3 points" });
  });
});
