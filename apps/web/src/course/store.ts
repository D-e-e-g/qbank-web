import { useSyncExternalStore } from "react";
import { ApiError, api, type CourseDetail } from "../api";

/**
 * The course being studied, shared by the outline and the page beside it, so both always show the
 * same counts and one read serves them. The last one read stays while a question is open and on
 * Home, so coming back shows it at once and it is then read again.
 */
export interface OpenCourse {
  courseId: string | null;
  course: CourseDetail | null;
  error: string | null;
}

const NONE: OpenCourse = { courseId: null, course: null, error: null };

const listeners = new Set<() => void>();
let snapshot: OpenCourse = NONE;
// Counts the changes `replaceCourse` showed. A read that started before the latest one is older than
// what is on screen, so it is dropped rather than undoing the change.
let edits = 0;
let reads = 0;

function publish(next: OpenCourse): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The course last read, whichever it is. */
export function currentCourse(): OpenCourse {
  return snapshot;
}

export function useOpenCourse(): OpenCourse {
  return useSyncExternalStore(subscribe, currentCourse, currentCourse);
}

/**
 * Makes a course the open one, and reads it. Only the newest read is taken, so a slow one never brings
 * back an older course. Only a screen being shown calls this; after a change, use `reloadCourse`.
 */
export async function loadCourse(courseId: string): Promise<void> {
  if (snapshot.courseId !== courseId) publish({ ...NONE, courseId });
  reads += 1;
  const read = reads;
  const startedAt = edits;
  try {
    const course = await api<CourseDetail>(`/api/courses/${courseId}`);
    if (read === reads && startedAt === edits) publish({ courseId, course, error: null });
  } catch (caught: unknown) {
    if (read === reads) publish({ ...snapshot, error: caught instanceof ApiError ? caught.message : "Could not load that course." });
  }
}

/** Reads the course again after a change to it, unless another course was opened since: a slow save never takes that one's place. */
export async function reloadCourse(courseId: string): Promise<void> {
  if (snapshot.courseId === courseId) await loadCourse(courseId);
}

/** Shows a change before the server has answered, such as a new folder order. */
export function replaceCourse(course: CourseDetail): void {
  if (snapshot.courseId !== course.id) return;
  edits += 1;
  publish({ ...snapshot, course });
}

/** Forgets the course on sign-out, and when the admin views another account, so no account's course shows under another's name. */
export function forgetCourse(): void {
  reads += 1;
  publish(NONE);
}
