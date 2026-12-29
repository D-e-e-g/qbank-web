import { useEffect, useState } from "react";
import { api, type ReviewList, type SetSummary } from "../api";
import { useCourseVersion } from "../course/deletion";
import { readPracticeSet } from "../practice/model";
import type { StripStep } from "./Bars";

/** Past this many questions a step is too thin to read, so the set shows its two counts as a bar. */
const MOST_STEPS = 120;

const STEP = { correct: "right", partial: "partial", incorrect: "missed" } as const;

type Outcomes = ReadonlyMap<string, keyof typeof STEP>;

/**
 * A finished set's steps, from the course's Review list: a question Review holds as missed or partly
 * right came out that way last, and the others were fully right. That holds only while Review was
 * never cleared, so when the count does not match the set's own, there is no answer (null) rather
 * than a wrong one.
 */
export function doneSteps(set: Pick<SetSummary, "questionIds" | "questionCount" | "fullyRightCount">, review: Outcomes): StripStep[] | null {
  if (set.questionIds.length !== set.questionCount) return null;
  const steps = set.questionIds.map((id) => STEP[review.get(id) ?? "correct"]);
  return steps.filter((step) => step === "right").length === set.fullyRightCount ? steps : null;
}

/** A set's steps, null when its results cannot be told question by question, or undefined until they are read. */
export type SetSteps = StripStep[] | null | undefined;

const midwayKey = (set: SetSummary) => `${set.id} ${set.lastAnsweredAt ?? ""}`;

// One set's steps change only when it is answered, which its key says, so a folder opened again draws at once.
const midway = new Map<string, StripStep[] | null>();

async function readMidway(setId: string): Promise<StripStep[] | null> {
  const loaded = readPracticeSet(await api<unknown>(`/api/practice-sets/${setId}`));
  if (loaded?.sitting == null) return null;
  const answers = new Map(loaded.sitting.answers.map((answer) => [answer.questionId, answer.status]));
  const answered = new Set(loaded.sitting.answeredQuestionIds);
  return loaded.questions.map((question) => {
    const status = answers.get(question.id);
    return status !== undefined ? STEP[status] : answered.has(question.id) ? "answered" : "todo";
  });
}

/** The steps of each set in an open folder. Nothing is read for a set not answered yet. */
export function useSetSteps(courseId: string, sets: readonly SetSummary[]): (set: SetSummary) => SetSteps {
  const version = useCourseVersion(courseId);
  const short = sets.filter((set) => set.questionCount > 0 && set.questionCount <= MOST_STEPS);
  const doneKey = short.filter((set) => set.run === "done").map((set) => `${set.id} ${set.lastAnsweredAt ?? ""}`).join(",");
  const [review, setReview] = useState<{ courseId: string; outcomes: Outcomes | null } | null>(null);
  const [, setRead] = useState(0);

  useEffect(() => {
    if (doneKey === "") return;
    let cancel = false;
    api<ReviewList>(`/api/courses/${courseId}/review?filter=all`).then(
      (list) => {
        if (!cancel) setReview({ courseId, outcomes: new Map(list.questions.map((question) => [question.questionId, question.status])) });
      },
      () => {
        if (!cancel) setReview({ courseId, outcomes: null });
      },
    );
    return () => {
      cancel = true;
    };
  }, [courseId, doneKey, version]);

  const unread = short.filter((set) => set.run === "midway" && !midway.has(midwayKey(set)));
  const unreadKeys = unread.map(midwayKey).join(",");
  useEffect(() => {
    if (unreadKeys === "") return;
    let cancel = false;
    const keep = (key: string, steps: StripStep[] | null) => {
      midway.set(key, steps);
      if (!cancel) setRead((count) => count + 1);
    };
    for (const key of unreadKeys.split(",")) {
      readMidway(key.split(" ")[0] ?? "").then(
        (steps) => {
          keep(key, steps);
        },
        () => {
          keep(key, null);
        },
      );
    }
    return () => {
      cancel = true;
    };
  }, [unreadKeys]);

  return (set) => {
    if (set.questionCount === 0 || set.questionCount > MOST_STEPS) return null;
    if (set.run === "new") return Array.from({ length: set.questionCount }, () => "todo" as const);
    if (set.run === "midway") return midway.get(midwayKey(set));
    if (set.run === "restarted") return null;
    if (review?.courseId !== courseId) return undefined;
    return review.outcomes === null ? null : doneSteps(set, review.outcomes);
  };
}
