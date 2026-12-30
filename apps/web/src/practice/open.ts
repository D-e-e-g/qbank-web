// Reads a practice set or Review for the runner and opens it where she stands.

import { ApiError, api } from "../api";
import { readPracticeSet } from "./model";
import { beginSession, type Session } from "./session";
import { setSettled } from "./set-work";
import type { PracticeSource } from "./source";

/** The opened runner, or the words to show instead. */
export type Opening = { session: Session } | { error: string };

/** One request, once a Start over on its way has landed: the set says where she stands in its `run`. */
export async function openPractice(courseId: string, source: PracticeSource): Promise<Opening> {
  try {
    return await readOpening(courseId, source);
  } catch (caught: unknown) {
    return { error: caught instanceof ApiError ? caught.message : "Could not open that set." };
  }
}

async function readOpening(courseId: string, source: PracticeSource): Promise<Opening> {
  if (source.kind === "set") await setSettled(source.key);
  const body = await api<unknown>(source.loadPath);
  if (typeof body === "object" && body !== null && "kind" in body && body.kind === "exam") {
    return { error: "This set’s questions are asked only on exams." };
  }
  const loaded = readPracticeSet(body);
  if (loaded?.courseId !== courseId) {
    return { error: loaded ? "That set is not in this course." : "This set could not be read." };
  }
  return { session: beginSession(loaded, source.kind) };
}
