import { useLayoutEffect, useRef, type RefObject } from "react";
import { homeLayout, useCatalog, type CourseLink } from "../catalog";
import { Icon } from "../components/Icon";
import { ResultRing } from "../progress/Bars";
import { inSection, type AppRoute } from "../routes";
import { BrandMark } from "./BrandMark";
import { ShellLink } from "./ShellLink";

export function Sidebar({ items, pathname }: { items: readonly AppRoute[]; pathname: string }) {
  const catalog = useCatalog();
  // No semester and no topic is listed until they are known: a load that failed is not an empty account.
  const layout = catalog.status === "ready" ? homeLayout(catalog) : null;
  return (
    <aside className="sidebar" aria-label="Sidebar">
      <ShellLink to="/" className="brand" current={false}>
        <BrandMark />
        <span>Qbank</span>
      </ShellLink>
      <nav className="sidebar-nav" aria-label="Sections">
        {items.map((item) => (
          <ShellLink key={item.id} to={item.path} className="side-item" current={inSection(pathname, item.path)}>
            <Icon name={item.icon} size={18} />
            <span className="side-item-label">{item.label}</span>
          </ShellLink>
        ))}
      </nav>
      {layout?.semesters.map(({ semester, courses }) => (
        <div key={semester.id} className="sidebar-semester">
          <div className="sidebar-semester-label">{semester.label}</div>
          {courses.length === 0 ? <div className="sidebar-empty">No courses yet</div> : null}
          {courses.map((course) => (
            <SideCourse key={course.id} course={course} pathname={pathname} />
          ))}
        </div>
      ))}
      {layout ? (
        <div className="sidebar-semester">
          <div className="sidebar-semester-label">Study topics</div>
          {layout.topics.length === 0 ? <div className="sidebar-empty">No topics yet</div> : null}
          {layout.topics.map((topic) => (
            <SideCourse key={topic.id} course={topic} pathname={pathname} />
          ))}
        </div>
      ) : null}
    </aside>
  );
}

/** A course by its name, with how much of it is answered around a small ring. */
function SideCourse({ course, pathname }: { course: CourseLink; pathname: string }) {
  const to = `/course/${course.id}`;
  return (
    <ShellLink to={to} className="side-item side-item-course" current={pathname === to || pathname.startsWith(`${to}/`)}>
      <span className="side-item-label">{course.title}</span>
      {course.questionCount === 0 ? null : (
        <ResultRing right={course.fullyRightCount} answered={course.answeredCount} total={course.questionCount} size={18} stroke={2.5} />
      )}
    </ShellLink>
  );
}

/**
 * The sidebar where there is no room to keep it open: it slides over the page from the brand
 * button. Choosing a place in it, Escape, or a tap outside closes it. It is a modal dialog of the
 * browser's own, which keeps the focus out of the page behind it.
 */
export function SidebarDrawer({
  items,
  pathname,
  opener,
  onClose,
}: {
  items: readonly AppRoute[];
  pathname: string;
  /** The button that opened it, which takes the focus back. */
  opener: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}) {
  const layer = useRef<HTMLDialogElement>(null);
  // It closes as it goes, not before: the browser tells of a close only later, and the button pressed
  // in between would open nothing. Until it is closed the page behind takes no focus, and Safari does
  // not give it back to a button that was clicked.
  useLayoutEffect(() => {
    const dialog = layer.current;
    const button = opener.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      button?.focus();
    };
  }, [opener]);
  return (
    <dialog
      ref={layer}
      className="drawer-layer"
      aria-label="Navigation"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The browser may close it without asking first. Its word comes late, so it counts only while the
      // dialog is still here and closed: in development, effects run twice and open it again by then.
      onClose={() => {
        if (layer.current?.open === false) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget || (event.target as Element).closest("a") !== null) onClose();
      }}
    >
      <div className="drawer">
        <Sidebar items={items} pathname={pathname} />
      </div>
    </dialog>
  );
}
