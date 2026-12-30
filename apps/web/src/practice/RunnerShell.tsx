import { useContext, useEffect, useRef, type ReactNode, type Ref } from "react";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { ResultStrip, type StripStep as ResultStep } from "../progress/Bars";
import { ShellSlotsContext } from "../shell/slots-context";

/**
 * The runner's frame: a header with the question count and the set's strip, the scrolling question,
 * and a pinned footer. Practice closes from the leading X; an exam puts its own controls at both
 * ends of the header. `beside` opens a second column next to the question where there is room, and
 * follows it on a narrow screen.
 */
export function RunnerShell({
  wide,
  title,
  count,
  progress = 0,
  strip,
  current,
  onClose,
  leading,
  trailing,
  layout = "question",
  beside,
  notice,
  footer,
  partRef,
  partHeight,
  children,
}: {
  wide: boolean;
  title: string;
  count: string;
  progress?: number;
  strip?: readonly StripStep[] | undefined;
  /** The question on screen, from 0; without it, the strip's own `now`. */
  current?: number;
  onClose?: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** One column for a question, one with the column beside it kept free for the explanation, or the results. */
  layout?: "question" | "split" | "summary";
  beside?: ReactNode;
  /** A line over the footer's own row, in sight wherever the question is scrolled to. */
  notice?: ReactNode;
  footer?: ReactNode;
  partRef?: Ref<HTMLDivElement>;
  /** The least height the question keeps beside its explanation. */
  partHeight?: number | undefined;
  children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [count]);
  const { setToast } = useContext(ShellSlotsContext);
  const ends = leading !== undefined || trailing !== undefined;
  return (
    <div className={`${wide ? "runner runner-wide" : "runner"} runner-${layout}`}>
      <div className="runner-top">
        <div className={ends ? "runner-header runner-header-ends" : "runner-header"}>
          <div className="runner-leading">
            {leading ??
              (onClose ? (
                <Button variant="plain" className="btn-icon" aria-label="Close" onClick={onClose}>
                  <Icon name="x" />
                </Button>
              ) : null)}
          </div>
          <div className="runner-heading">
            <div className="runner-count">{count}</div>
            <div className="runner-set">{title}</div>
          </div>
          <div className="runner-trailing">{trailing}</div>
        </div>
        {strip === undefined ? null : (
          <div
            className="runner-progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            aria-label="Progress"
          >
            <ResultStrip steps={strip.map((step) => (step === "now" ? "todo" : step))} current={current ?? strip.indexOf("now")} />
          </div>
        )}
      </div>
      <div className="runner-scroll" ref={scroller}>
        <div className="runner-column">
          <div className="runner-part" ref={partRef} style={layout === "split" ? { minHeight: partHeight } : undefined}>
            {children}
          </div>
          {beside}
        </div>
      </div>
      <div ref={setToast} className="runner-toast" />
      {footer ? (
        <div className="runner-footer">
          {notice ? <div className="runner-footer-inner runner-notice">{notice}</div> : null}
          <div className="runner-footer-inner">{footer}</div>
        </div>
      ) : null}
    </div>
  );
}

/** One question on a runner's strip. `now` is the one on screen while it has nothing to show yet. */
export type StripStep = ResultStep | "now";
