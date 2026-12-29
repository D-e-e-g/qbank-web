import { useEffect, useRef } from "react";
import { useCatalogCourse } from "../catalog";
import { Icon, type IconName } from "../components/Icon";
import { folderProgress } from "../course/folders";
import { EmptyGroup, GroupHeading, PrimerLink } from "../course/GroupHeading";
import { courseGroups } from "../course/groups";
import { takeShown, useFolded } from "../course/place";
import { useCourse } from "../course/useCourse";
import type { CourseDetail } from "../api";
import type { CourseGroup } from "../course/groups";
import { folderAmount } from "../course/amounts";
import { ResultBar } from "../progress/Bars";
import { folderPath } from "../router";
import { ShellLink } from "./ShellLink";

const PAGES: readonly { path: string; label: string; icon: IconName }[] = [
  { path: "", label: "Overview", icon: "layers" },
  { path: "/exam", label: "Exam", icon: "timer" },
  { path: "/review", label: "Review", icon: "inbox" },
  { path: "/terms", label: "Terms", icon: "book-open" },
];

/** The open course beside its pages: the course's own pages, then each group of folders. */
export function CourseOutline({ courseId, pathname }: { courseId: string; pathname: string }) {
  const { course } = useCourse(courseId);
  const card = useCatalogCourse(courseId);
  const known = course ?? card;
  const root = `/course/${courseId}`;
  const pane = useRef<HTMLElement>(null);
  // A page just made, or one an old address named. The address changes with the course already read, so it is asked again then.
  useEffect(() => {
    const shown = course === null ? null : takeShown([...course.exams.map((page) => page.id), course.id]);
    if (shown !== null) pane.current?.querySelector(`[data-group="${shown}"]`)?.scrollIntoView({ block: "start" });
  }, [course, pathname]);
  return (
    <aside ref={pane} className="outline" aria-label="Course outline">
      <header className="outline-head">
        {known === undefined || known.kind === "topic" ? null : <p className="eyebrow">{known.code}</p>}
        <h2 className="outline-title">{known?.title ?? "Course"}</h2>
      </header>
      <nav className="outline-pages" aria-label="Course pages">
        {PAGES.map((page) => (
          <ShellLink key={page.label} to={`${root}${page.path}`} className="outline-row" current={pathname === `${root}${page.path}`}>
            <Icon name={page.icon} size={18} />
            <span>{page.label}</span>
          </ShellLink>
        ))}
      </nav>
      {course === null ? null : courseGroups(course).map((group) => <OutlineGroup key={group.key} course={course} group={group} pathname={pathname} />)}
    </aside>
  );
}

function OutlineGroup({ course, group, pathname }: { course: CourseDetail; group: CourseGroup; pathname: string }) {
  const folded = useFolded(group.key);
  return (
    <section className="outline-group">
      <GroupHeading course={course} group={group} level={3} />
      {folded ? null : (
        <>
          {group.page?.linkUrl == null ? null : <PrimerLink url={group.page.linkUrl} className="outline-row outline-primer" />}
          {group.folders.length === 0 ? (
            <EmptyGroup course={course} group={group} />
          ) : (
            <ul className="outline-folders" aria-label={group.title}>
              {group.folders.map((folder) => {
                const progress = folderProgress(folder);
                const to = folderPath(course.id, folder.id);
                return (
                  <li key={folder.id}>
                    <ShellLink to={to} className="outline-folder" current={pathname === to}>
                      <span className="outline-folder-name">{folder.name}</span>
                      <span className="outline-folder-count">{folderAmount(folder)}</span>
                      {progress.questionCount === 0 ? null : <ResultBar right={progress.fullyRightCount} answered={progress.answeredCount} total={progress.questionCount} />}
                    </ShellLink>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
