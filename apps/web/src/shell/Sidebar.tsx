import { useEffect, useRef } from "react";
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
export function SidebarDrawer({ items, pathname, onClose }: { items: readonly AppRoute[]; pathname: string; onClose: () => void }) {
  const layer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    layer.current?.showModal();
  }, []);
  return (
    <dialog
      ref={layer}
      className="drawer-layer"
      aria-label="Navigation"
      onClose={onClose}
      onClick={(event) => {
        // Closed by the browser, as Escape closes it: until then the page behind takes no focus back.
        if (event.target === event.currentTarget || (event.target as Element).closest("a") !== null) layer.current?.close();
      }}
    >
      <div className="drawer">
        <Sidebar items={items} pathname={pathname} />
      </div>
    </dialog>
  );
}
