import { useSyncExternalStore } from "react";

/** iPhone keeps bottom tabs, including in landscape. iPad and Mac get a course's outline beside its pages. */
export const WIDE_LAYOUT_QUERY = "(min-width: 720px) and (min-height: 600px)";

/** Room for the sidebar, the outline and the page at once. Below it, the brand button opens the sidebar. */
export const SIDEBAR_QUERY = "(min-width: 1100px) and (min-height: 600px)";

/** Room for a question and, beside it, its explanation, each at a readable width. */
export const EXPLANATION_BESIDE_QUERY = "(min-width: 960px) and (min-height: 600px)";

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onStoreChange) => subscribe(query, onStoreChange),
    () => window.matchMedia(query).matches,
    () => false,
  );
}

function subscribe(query: string, onStoreChange: () => void): () => void {
  const media = window.matchMedia(query);
  media.addEventListener("change", onStoreChange);
  return () => {
    media.removeEventListener("change", onStoreChange);
  };
}

export function useWide(): boolean {
  return useMediaQuery(WIDE_LAYOUT_QUERY);
}
