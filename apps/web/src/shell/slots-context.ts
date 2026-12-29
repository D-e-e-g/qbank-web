import { createContext } from "react";

/**
 * Two places a screen draws outside its own scrolling column: a bar pinned under it, over the tab
 * bar, and the card that says what just happened. They are in the shell's layout rather than fixed
 * over it, so nothing has to know how tall the tab bar is or where the outline ends.
 */
export interface ShellSlots {
  bar: HTMLElement | null;
  toast: HTMLElement | null;
  /** A runner places the card itself, over its footer. */
  setToast: (element: HTMLElement | null) => void;
}

export const ShellSlotsContext = createContext<ShellSlots>({ bar: null, toast: null, setToast: () => undefined });
