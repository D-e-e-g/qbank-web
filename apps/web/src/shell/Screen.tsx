import type { ReactNode } from "react";
import { Icon } from "../components/Icon";
import { ShellLink } from "./ShellLink";
import { useWide } from "./useMediaQuery";

/** Where a screen was opened from: a page, or an earlier step of the same one. */
export type ScreenBack = ({ to: string } | { onBack: () => void }) & {
  label: string;
  /** Also shown where the page has the course's outline or the sidebar beside it, for a page neither lists. */
  wide?: boolean;
};

/**
 * A page's heading and its body. On a phone a page opened from another has a bar pinned above it,
 * with the way back on the left and its actions on the right; everywhere else the actions sit at the
 * title's right edge.
 */
export function Screen({
  title,
  eyebrow,
  lead,
  back,
  action,
  primary,
  children,
}: {
  title: string;
  /** What the page belongs to, over its title: a course's code, or a folder's page. Left out where the way back already says it. */
  eyebrow?: string | undefined;
  /** One line under the title. */
  lead?: ReactNode;
  back?: ScreenBack | undefined;
  /** Its + and "…", as icon buttons. */
  action?: ReactNode;
  /** The page's one next step, beside the title where there is room. A phone pins it with BottomBar instead. */
  primary?: ReactNode;
  children?: ReactNode;
}) {
  const wide = useWide();
  const bar = !wide && back !== undefined;
  const actions = action === undefined || bar ? null : <div className="screen-actions">{action}</div>;
  const link = back === undefined || (wide && back.wide !== true) ? null : <BackLink back={back} />;
  return (
    <>
      {bar ? (
        <div className="screen-nav">
          {link}
          {action === undefined ? null : <div className="screen-actions">{action}</div>}
        </div>
      ) : (
        link
      )}
      <header className="screen-intro">
        {eyebrow === undefined || (link !== null && back?.label === eyebrow) ? null : <p className="eyebrow">{eyebrow}</p>}
        <div className="screen-intro-line">
          <h1 className="screen-title">{title}</h1>
          {wide ? primary : null}
          {actions}
        </div>
        {lead === undefined || lead === null ? null : <p className="screen-lead">{lead}</p>}
      </header>
      {children}
    </>
  );
}

function BackLink({ back }: { back: ScreenBack }) {
  const face = (
    <>
      <Icon name="chevron-left" size={22} />
      <span className="back-link-label">{back.label}</span>
    </>
  );
  if ("to" in back) {
    return (
      <ShellLink to={back.to} className="back-link" current={false}>
        {face}
      </ShellLink>
    );
  }
  return (
    <button type="button" className="back-link" onClick={back.onBack}>
      {face}
    </button>
  );
}
