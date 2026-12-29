import { useSyncExternalStore } from "react";

/**
 * Where the user was in their courses, kept on this device: the groups they folded, each course's open
 * folder on a phone, and the set just closed, so its row is in view when its folder shows again.
 */
const FOLDED_KEY = "qbank-folded-groups";
const OPEN_FOLDER_KEY = "qbank-open-folders";

const listeners = new Set<() => void>();

function changed(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function write(key: string, value: string): void {
  try {
    if (value === "") localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage is blocked: groups open unfolded and folders closed, as on a new device.
  }
  changed();
}

const foldedKeys = () => new Set(read(FOLDED_KEY).split(" ").filter(Boolean));

/** Whether a group (a page's id, or a course's id for its folders on no page) is folded on this device. */
export function useFolded(group: string): boolean {
  return useSyncExternalStore(subscribe, () => foldedKeys().has(group), () => false);
}

export function fold(group: string, folded: boolean): void {
  const keys = foldedKeys();
  if (folded) keys.add(group);
  else keys.delete(group);
  write(FOLDED_KEY, [...keys].join(" "));
}

/** "course:folder" for each course with a folder open. */
const openFolders = () => new Map(read(OPEN_FOLDER_KEY).split(" ").filter(Boolean).map((pair) => pair.split(":") as [string, string]));

/** The folder open on this device's course page, or null when none is. */
export function useOpenFolder(courseId: string): string | null {
  return useSyncExternalStore(subscribe, () => openFolders().get(courseId) ?? null, () => null);
}

export function openFolder(courseId: string, folderId: string | null): void {
  const folders = openFolders();
  if ((folders.get(courseId) ?? null) === folderId) return;
  if (folderId === null) folders.delete(courseId);
  else folders.set(courseId, folderId);
  write(OPEN_FOLDER_KEY, [...folders].map((pair) => pair.join(":")).join(" "));
}

let toShow: string | null = null;

/** Names the row to bring into view on the page shown next: a set just closed, or a page's group. */
export function showNext(id: string): void {
  toShow = id;
}

/** The row to bring into view, once: asking again finds none. Null unless it is one of `ids`. */
export function takeShown(ids: readonly string[]): string | null {
  if (toShow === null || !ids.includes(toShow)) return null;
  const id = toShow;
  toShow = null;
  return id;
}

/** Forgets all of it on sign-out. */
export function forgetPlace(): void {
  toShow = null;
  write(FOLDED_KEY, "");
  write(OPEN_FOLDER_KEY, "");
}
