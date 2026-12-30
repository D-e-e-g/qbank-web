import { useSyncExternalStore } from "react";

// What is still on its way to the server for a set once its question is closed: an answer being
// saved, or the set beginning again. The server takes them in the order they arrive, so the course
// page holds one back until the other has landed.

const answering = new Map<string, number>();
const changing = new Map<string, Promise<unknown>>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function tell(): void {
  for (const listener of listeners) listener();
}

/** An answer in the set is being saved, retries included, until `saved` settles. */
export function answerOnItsWay(setId: string, saved: Promise<unknown>): void {
  answering.set(setId, (answering.get(setId) ?? 0) + 1);
  tell();
  const landed = () => {
    const left = (answering.get(setId) ?? 1) - 1;
    if (left === 0) answering.delete(setId);
    else answering.set(setId, left);
    tell();
  };
  saved.then(landed, landed);
}

export type SetWork = "answer" | "change" | null;

/**
 * What the set waits for. An answer given before Start over belongs to the run it ends, so Start over
 * waits for it; and one change waits for another, which could otherwise land last and end a new run.
 */
export function useSetWork(setId: string): SetWork {
  const work = () => (changing.has(setId) ? "change" : answering.has(setId) ? "answer" : null);
  return useSyncExternalStore(subscribe, work, work);
}

/** The set is changing, by Start over or Restore, until `change` settles. */
export function changeOnItsWay(setId: string, change: Promise<unknown>): void {
  changing.set(setId, change);
  tell();
  const landed = () => {
    changing.delete(setId);
    tell();
  };
  change.then(landed, landed);
}

/** Settles as the set's change does, so opening the set right after Start over opens the new run, or says why there is none. */
export async function setSettled(setId: string): Promise<void> {
  await changing.get(setId);
}
