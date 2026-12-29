import { useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ShellSlotsContext } from "./slots-context";

/** The screen's one next step, pinned to the bottom of the screen while its page scrolls. */
export function BottomBar({ label, children }: { label?: string; children: ReactNode }) {
  const { bar } = useContext(ShellSlotsContext);
  if (bar === null) return null;
  return createPortal(
    <div className="bottom-bar" role={label === undefined ? undefined : "group"} aria-label={label}>
      <div className="bottom-bar-inner">{children}</div>
    </div>,
    bar,
  );
}

/** Where a notice shows: over the bottom of the screen, above any bar. */
export function ToastArea({ children }: { children: ReactNode }) {
  const { toast } = useContext(ShellSlotsContext);
  if (toast === null) return null;
  return createPortal(
    <div className="undo-toast-wrap" role="status">
      {children}
    </div>,
    toast,
  );
}
