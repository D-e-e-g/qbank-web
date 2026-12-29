import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

/** The icon and the copy of a list's row. */
export function RowBody({
  icon,
  title,
  strong = false,
  tag = null,
  meta,
}: {
  icon: IconName;
  title: string;
  strong?: boolean;
  tag?: string | null;
  meta?: ReactNode;
}) {
  return (
    <>
      <span className="list-icon">
        <Icon name={icon} size={22} />
      </span>
      <span className="list-copy">
        {tag === null ? (
          <span className={strong ? "list-title list-title-strong" : "list-title"}>{title}</span>
        ) : (
          <span className="list-title-line">
            <span className={strong ? "list-title list-title-strong" : "list-title"}>{title}</span>
            <span className="list-tag">{tag}</span>
          </span>
        )}
        {meta === undefined || meta === null ? null : <span className="list-meta">{meta}</span>}
      </span>
    </>
  );
}

/** At the end of a row that opens something. */
export function RowChevron() {
  return (
    <span className="list-chevron">
      <Icon name="chevron-right" size={18} strokeWidth={2} />
    </span>
  );
}
