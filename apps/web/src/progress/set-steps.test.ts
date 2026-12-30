import { describe, expect, it } from "vitest";
import { doneSteps, midwaySteps } from "./set-steps";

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

// The row that resumes a set names the question it opens at: the first one with no answer, not the
// one after as many as were answered.
describe("midwaySteps", () => {
  const question = (id: string, position: number) => ({
    id,
    publicId: id,
    position,
    type: "single",
    topic: "Heart failure",
    cj: null,
    stem: "A client is short of breath.",
    ask: "Which action comes first?",
    rationale: "Sitting up eases breathing.",
    takeaway: "Position first.",
    body: { options: [{ t: "Sit the client up", ok: true }, { t: "Offer water" }] },
    table: null,
    images: [],
    terms: [],
  });
  const answer = (questionId: string, status: string) => ({
    clientAttemptId: `attempt-${questionId}`,
    questionId,
    status,
    points: 0,
    maxPoints: 1,
    guessed: false,
    answeredAt: "2026-12-10T10:00:00.000Z",
    inReview: true,
    label: "Not correct",
    pointsText: null,
    ruleText: null,
    response: { type: "single", choice: 1 },
    shuffle: null,
  });
  const set = (sitting: unknown) => ({ id: "s1", courseId: "c1", title: "Week 1", weekLabel: "Week 1", run: "midway", sitting, questions: ["a", "b", "c"].map(question) });

  it("leaves the questions answered out of order where they are, so the first one open is question 1", () => {
    expect(midwaySteps(set({ id: null, startedAt: null, answeredQuestionIds: ["b"], answers: [answer("b", "incorrect")] }))).toEqual(["todo", "missed", "todo"]);
  });

  it("gives no steps for a set with nothing to continue", () => {
    expect(midwaySteps(set(null))).toBeNull();
  });
});
