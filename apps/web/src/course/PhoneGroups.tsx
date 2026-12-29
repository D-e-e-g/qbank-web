import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import type { CourseDetail, CourseFolder } from "../api";
import { Icon } from "../components/Icon";
import { ResultBar } from "../progress/Bars";
import { folderPath, replacePath } from "../router";
import { folderAmount } from "./amounts";
import { folderProgress } from "./folders";
import { FolderSets } from "./FolderSets";
import { EmptyGroup, GroupHeading, PrimerLink } from "./GroupHeading";
import { courseGroups, type CourseGroup } from "./groups";
import { fold, openFolder, takeShown, useFolded } from "./place";

/**
 * A course's groups on a phone, with one folder open at a time. The open folder is in the address,
 * so a link to it, and closing a set in it, come back to it open (`linkedId`). Without one, the
 * folder open here last is (`rememberedId`), in a group that stays folded if it was.
 */
export function PhoneGroups({ course, linkedId, rememberedId }: { course: CourseDetail; linkedId: string | null; rememberedId: string | null }) {
  const openId = linkedId ?? rememberedId;
  const groups = courseGroups(course);
  const root = useRef<HTMLDivElement>(null);

  // A folder in the address shows even when its group was folded here.
  const home = course.folders.find((folder) => folder.id === linkedId)?.examPageId ?? course.id;
  useEffect(() => {
    if (linkedId !== null) fold(home, false);
  }, [linkedId, home]);

  useEffect(() => {
    const shown = takeShown([...course.exams.map((page) => page.id), course.id]);
    if (shown !== null) root.current?.querySelector(`[data-group="${shown}"]`)?.scrollIntoView({ block: "start" });
  }, [course]);

  /**
   * Opens or closes a folder without moving its row, though another may close above it. Where the
   * page cannot scroll far enough for that, at its top, at its end or when it all fits, the rest is
   * left as space over or under the groups, worked out again at the next press. All of it is before
   * the next paint.
   */
  const toggle = (folder: CourseFolder, row: HTMLElement) => {
    const next = folder.id === openId ? null : folder.id;
    const scroller = row.closest("main");
    const before = row.getBoundingClientRect().top;
    const moved = () => row.getBoundingClientRect().top - before;
    root.current?.style.removeProperty("padding-block");
    flushSync(() => {
      openFolder(course.id, next);
      replacePath(next === null ? `/course/${course.id}` : folderPath(course.id, next));
    });
    if (scroller === null) return;
    scroller.scrollTop += moved();
    const rest = moved();
    // Space under a page that ends above the window's end adds no scroll until it reaches that end.
    const end = row.closest(".screen-body")?.getBoundingClientRect().bottom ?? 0;
    const short = Math.max(0, scroller.getBoundingClientRect().bottom - end);
    root.current?.style.setProperty("padding-block", `${String(Math.max(0, -rest))}px ${String(rest > 0 ? rest + short : 0)}px`);
    scroller.scrollTop += moved();
  };

  return (
    <div ref={root} className="phone-groups">
      {groups.map((group) => (
        <PhoneGroup
          key={group.key}
          course={course}
          group={group}
          openId={openId}
          onToggle={toggle}
          onFold={(folded) => {
            // The address would open the group again when the page is next loaded.
            if (folded && linkedId !== null && group.key === home) replacePath(`/course/${course.id}`);
          }}
        />
      ))}
    </div>
  );
}

function PhoneGroup({
  course,
  group,
  openId,
  onToggle,
  onFold,
}: {
  course: CourseDetail;
  group: CourseGroup;
  openId: string | null;
  onToggle: (folder: CourseFolder, row: HTMLElement) => void;
  onFold: (folded: boolean) => void;
}) {
  const folded = useFolded(group.key);
  return (
    <section className="phone-group">
      <GroupHeading course={course} group={group} level={2} onFold={onFold} />
      {folded ? null : (
        <div className="list-group">
          {group.page?.linkUrl == null ? null : <PrimerLink url={group.page.linkUrl} className="primer-row" />}
          {group.folders.length === 0 ? <EmptyGroup course={course} group={group} /> : null}
          {group.folders.map((folder) => {
            const open = folder.id === openId;
            // The header stays the same element as its folder opens, so it keeps focus and its place.
            return (
              <div key={folder.id} className={open ? "fold fold-open" : "fold"}>
                <FolderHeader folder={folder} open={open} onToggle={onToggle} />
                {open ? (
                  <FolderSets
                    course={course}
                    folder={folder}
                    onDeleted={() => {
                      openFolder(course.id, null);
                      replacePath(`/course/${course.id}`);
                    }}
                  >
                    {({ menu, sets }) => (
                      <>
                        {menu}
                        <div className="folder-sets">{sets}</div>
                      </>
                    )}
                  </FolderSets>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function FolderHeader({ folder, open, onToggle }: { folder: CourseFolder; open: boolean; onToggle: (folder: CourseFolder, row: HTMLElement) => void }) {
  const progress = folderProgress(folder);
  return (
    <button
      type="button"
      className="fold-head"
      aria-expanded={open}
      data-folder={folder.id}
      onClick={(event) => {
        onToggle(folder, event.currentTarget);
      }}
    >
      <Icon name="chevron-right" size={16} strokeWidth={2} />
      <span className="fold-name">{folder.name}</span>
      <span className="amount">
        <span className="amount-text">{folderAmount(folder)}</span>
        {progress.questionCount === 0 ? null : <ResultBar right={progress.fullyRightCount} answered={progress.answeredCount} total={progress.questionCount} />}
      </span>
    </button>
  );
}
