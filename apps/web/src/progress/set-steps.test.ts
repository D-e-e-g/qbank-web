import { describe, expect, it } from "vitest";
import { doneSteps } from "./set-steps";

// A set's strip shows how each question came out, and never a result it only guessed at.
describe("doneSteps", () => {
  const set = { questionIds: ["a", "b", "c", "d"], questionCount: 4, fullyRightCount: 2 };

  it("marks the questions Review holds, in the set's order, and the rest as right", () => {
    expect(doneSteps(set, new Map([["d", "incorrect"], ["b", "partial"], ["elsewhere", "incorrect"]]))).toEqual(["right", "partial", "right", "missed"]);
  });

  it("gives no steps once Review was cleared and no longer adds up to the set's own count", () => {
    expect(doneSteps(set, new Map([["d", "incorrect"]]))).toBeNull();
  });

  it("gives no steps for a set whose questions are not all listed", () => {
    expect(doneSteps({ ...set, questionCount: 5, fullyRightCount: 4 }, new Map())).toBeNull();
  });
});
