import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "../api";
import type { CourseLink, ReadyCatalog, SemesterGroup } from "../catalog";
import { courseStanding, homeLayout, refreshCatalog, useCatalog } from "../catalog";
import { Button } from "../components/Button";
import { NewCourseSheet, RenameCourseSheet } from "../components/CourseSheets";
import { DeleteSheet } from "../components/DeleteSheet";
import { EmptyState } from "../components/EmptyState";
import { Icon, type IconName } from "../components/Icon";
import { AddMenu, Menu, type MenuAnchor, type MenuItem } from "../components/Menu";
import { RowBody } from "../components/NavRow";
import { NewTopicSheet } from "../components/NewTopicSheet";
import { Notice, type NoticeMessage } from "../components/Notice";
import { recentlyDeletedCourses, useCoursesVersion } from "../course/deletion";
import { pickUpOf } from "../course/groups";
import { courseName } from "../course/pages";
import { PickUpRow } from "../course/PickUpRow";
import { saveTopicOrder } from "../course/requests";
import { loadCourse, useOpenCourse } from "../course/store";
import { cardActionLabel, cardActions, homeAdds, semesterOf, topicOrderAfterMove, type CardAction, type HomeAdd } from "../home/menus";
import { useFrozen } from "../frozen";
import { ResultBar } from "../progress/Bars";
import { DELETED_COURSES_PATH, navigate } from "../router";
import { Screen } from "../shell/Screen";
import { ShellLink } from "../shell/ShellLink";

type Sheet = { kind: "course"; semester: SemesterGroup } | { kind: "topic" } | { kind: "rename"; course: CourseLink } | { kind: "delete"; course: CourseLink } | null;

const ADD_ICONS: Record<HomeAdd["kind"], IconName> = { course: "graduation-cap", topic: "book-marked", semester: "calendar" };

const ACTION_ICONS: Record<CardAction["kind"], IconName> = {
  open: "arrow-right",
  rename: "pencil",
  move: "move",
  up: "chevron-up",
  down: "chevron-down",
  archive: "archive",
  unarchive: "archive-restore",
  delete: "trash-2",
};

/**
 * Home, once the courses are known. Until then it says they are loading, and when the read failed
 * it says so and offers Try again: a load that failed is never shown as an account with no courses.
 */
export function HomeScreen() {
  const catalog = useCatalog();
  if (catalog.status === "loading") {
    return (
      <Screen title="Home">
        <p className="note">Loading your courses.</p>
      </Screen>
    );
  }
  if (catalog.status === "failed") {
    return (
      <Screen title="Home">
        <div className="empty-card">
          <EmptyState
            icon="circle-alert"
            message={catalog.message}
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  void refreshCatalog();
                }}
              >
                Try again
              </Button>
            }
          />
        </div>
      </Screen>
    );
  }
  return <HomeCourses catalog={catalog} />;
}

/**
 * The set left midway in the course studied last, then the semesters with their courses, the study
 * topics, and what was archived. One + at the top adds a course to a semester, a topic, or the next
 * semester; each course's "…" (or a right-click) opens,
 * renames, moves, archives or deletes it. Recently deleted, last, brings a deleted course or topic
 * back for 30 days.
 */
function HomeCourses({ catalog }: { catalog: ReadyCatalog }) {
  const { guard } = useFrozen();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const notices = useRef(0);
  const close = useCallback(() => {
    setSheet(null);
  }, []);
  const dismiss = useCallback((id: number) => {
    setNotice((current) => (current?.id === id ? null : current));
  }, []);
  const { semesters, topics, archived } = homeLayout(catalog);
  const deleted = useDeletedCourses();

  const say = (text: string, icon: IconName, extra: Partial<NoticeMessage> = {}) => {
    notices.current += 1;
    setNotice({ id: notices.current, text, icon, ...extra });
  };

  /** Saves one change, reads Home again, and says what happened, or the server's refusal. */
  const change = (work: () => Promise<unknown>, done?: () => void) => {
    void work()
      .then(async () => {
        await refreshCatalog();
        done?.();
      })
      .catch((caught: unknown) => {
        say(caught instanceof ApiError ? caught.message : "Could not save that. Try again.", "circle-alert", { failed: true });
      });
  };

  const patch = (course: CourseLink, json: Record<string, unknown>) => () => api(`/api/courses/${course.id}`, { method: "PATCH", json });

  const add = (item: HomeAdd) => {
    if (item.kind === "course") setSheet({ kind: "course", semester: item.semester });
    else if (item.kind === "topic") setSheet({ kind: "topic" });
    else change(() => api("/api/semesters", { method: "POST", json: { number: item.number } }));
  };

  const act = (course: CourseLink, action: CardAction) => {
    const name = courseName(course);
    switch (action.kind) {
      case "open":
        navigate(`/course/${course.id}`);
        return;
      case "rename":
        setSheet({ kind: "rename", course });
        return;
      case "move": {
        const from = semesterOf(course, catalog.semesters);
        change(patch(course, { semesterId: action.semester.id }), () => {
          say(`Moved ${name} to ${action.semester.label}.`, "move", from === undefined ? {} : { undo: () => { change(patch(course, { semesterId: from.id })); } });
        });
        return;
      }
      case "up":
      case "down":
        change(() => saveTopicOrder(topicOrderAfterMove(catalog.topics, course.id, action.kind === "up" ? -1 : 1)));
        return;
      case "archive":
        change(patch(course, { archived: true }), () => {
          say(`Archived ${name}. It is in Archived at the bottom of Home.`, "archive", { undo: () => { change(patch(course, { archived: false })); } });
        });
        return;
      case "unarchive":
        change(patch(course, { archived: false }));
        return;
      case "delete":
        // Undo for the delete shows where this notice would, so an older notice gives way.
        setNotice(null);
        setSheet({ kind: "delete", course });
        return;
    }
  };

  const actionsFor = (course: CourseLink): MenuItem[] =>
    cardActions(course, catalog).map((action) => ({
      key: action.kind === "move" ? `move-${action.semester.id}` : action.kind,
      label: cardActionLabel(action),
      icon: ACTION_ICONS[action.kind],
      destructive: action.kind === "delete",
      onSelect: () => {
        // Open only reads, so it opens in the frozen view too.
        if (action.kind === "open") act(course, action);
        else guard(act)(course, action);
      },
    }));

  const addItems: MenuItem[] = homeAdds(catalog).map((item) => ({
    key: item.kind === "course" ? `course-${item.semester.id}` : item.kind,
    label: item.label,
    icon: ADD_ICONS[item.kind],
    onSelect: () => {
      guard(add)(item);
    },
  }));

  return (
    <Screen title="Home" action={<AddMenu label="Add" items={addItems} />}>
      <HomePickUp catalog={catalog} />
      {semesters.map(({ semester, courses }) => (
        <section key={semester.id} className="group">
          <h2 className="group-header">{semester.label}</h2>
          {courses.length === 0 ? (
            <div className="empty-card">
              <EmptyState icon="layers" message="No courses yet. Tap + to add one, or import its first question file." />
            </div>
          ) : (
            <CourseRows courses={courses} actionsFor={actionsFor} />
          )}
        </section>
      ))}
      <section className="group">
        <h2 className="group-header">Study topics</h2>
        {topics.length === 0 ? (
          <div className="empty-card">
            <EmptyState icon="book-marked" message="A topic is a place for questions that are not a course: a certification, a language, your own notes." />
          </div>
        ) : (
          <CourseRows courses={topics} actionsFor={actionsFor} />
        )}
      </section>
      {archived.length > 0 ? (
        <details className="archived">
          <summary className="archived-summary">
            <Icon name="chevron-right" size={14} strokeWidth={2} />
            Archived
          </summary>
          <div className="archived-groups">
            {archived.map((group) => (
              <section key={group.key} className="group">
                <h3 className="group-header">{group.title}</h3>
                {group.courses.length === 0 ? <p className="note">No courses.</p> : <CourseRows courses={group.courses} actionsFor={actionsFor} />}
              </section>
            ))}
          </div>
        </details>
      ) : null}
      {deleted !== null && deleted.count > 0 ? (
        <section className="group">
          <ul className="list-group" aria-label="Recently deleted">
            <li>
              <ShellLink to={DELETED_COURSES_PATH} className="list-row" current={false}>
                <RowBody icon="trash-2" title="Recently deleted" meta={`${plural(deleted.count, "item")} · Undo for ${String(deleted.undoDays)} days`} />
                <span className="list-chevron">
                  <Icon name="chevron-right" size={18} strokeWidth={2} />
                </span>
              </ShellLink>
            </li>
          </ul>
        </section>
      ) : null}
      {sheet?.kind === "course" ? (
        <NewCourseSheet
          semester={sheet.semester}
          onMade={(course) => {
            setSheet(null);
            navigate(`/course/${course.id}`);
          }}
          onClose={close}
        />
      ) : null}
      {sheet?.kind === "topic" ? (
        <NewTopicSheet
          onMade={(topic) => {
            setSheet(null);
            navigate(`/course/${topic.id}`);
          }}
          onClose={close}
        />
      ) : null}
      {sheet?.kind === "rename" ? <RenameCourseSheet course={sheet.course} onSaved={close} onClose={close} /> : null}
      {sheet?.kind === "delete" ? (
        <DeleteSheet
          courseId={sheet.course.id}
          items={[{ kind: "course", id: sheet.course.id }]}
          title={`Delete ${courseName(sheet.course)}?`}
          onDeleted={close}
          onClose={close}
        />
      ) : null}
      <Notice notice={notice} onDismiss={dismiss} />
    </Screen>
  );
}

/** How many courses and topics Undo can still bring back, and for how long; null until it is read. */
function useDeletedCourses(): { count: number; undoDays: number } | null {
  const version = useCoursesVersion();
  const [loaded, setLoaded] = useState<{ count: number; undoDays: number } | null>(null);
  useEffect(() => {
    let cancel = false;
    recentlyDeletedCourses().then(
      (deleted) => {
        if (!cancel) setLoaded({ count: deleted.courses.length, undoDays: deleted.undoDays });
      },
      (caught: unknown) => {
        console.error(caught);
      },
    );
    return () => {
      cancel = true;
    };
  }, [version]);
  return loaded;
}

function plural(count: number, noun: string): string {
  return `${String(count)} ${count === 1 ? noun : `${noun}s`}`;
}

/**
 * Offers to go on with the set last left midway in the course studied last, and shows nothing when
 * there is none, or when that course was archived or deleted. The course shows at once when it is the
 * one last open here.
 */
function HomePickUp({ catalog }: { catalog: ReadyCatalog }) {
  const { course } = useOpenCourse();
  useEffect(() => {
    let cancel = false;
    api<{ courseId: string | null }>("/api/me/place")
      .then((place) => (cancel || place.courseId === null ? undefined : loadCourse(place.courseId)))
      .catch((caught: unknown) => {
        console.error(caught);
      });
    return () => {
      cancel = true;
    };
  }, []);
  const pickUp = course === null || courseStanding(catalog, course.id) !== "theirs" ? null : pickUpOf(course);
  return course === null || pickUp === null ? null : <PickUpRow course={course} pickUp={pickUp} hero />;
}

/** Courses or topics, one row each, with a "…" and a right-click menu of what `actionsFor` offers for it. */
function CourseRows({ courses, actionsFor }: { courses: readonly CourseLink[]; actionsFor: (course: CourseLink) => MenuItem[] }) {
  return (
    <ul className="list-group">
      {courses.map((course) => (
        <CourseRow key={course.id} course={course} actionsFor={actionsFor} />
      ))}
    </ul>
  );
}

function CourseRow({ course, actionsFor }: { course: CourseLink; actionsFor: (course: CourseLink) => MenuItem[] }) {
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const closeMenu = useCallback(() => {
    setAnchor(null);
  }, []);
  const name = courseName(course);
  return (
    <li
      className="link-row course-row"
      onContextMenu={(event) => {
        event.preventDefault();
        setAnchor({ x: event.clientX, y: event.clientY });
      }}
    >
      <ShellLink to={`/course/${course.id}`} className="link-row-link course-row-link" current={false}>
        <span className="course-row-copy">
          <span className="course-row-title">{course.title}</span>
          {course.kind === "topic" ? null : <span className="list-meta">{course.code}</span>}
        </span>
        <span className="course-row-review">
          {course.reviewCount > 0 ? (
            <span className="review-pill">
              <Icon name="inbox" size={14} />
              {course.reviewCount} to review
            </span>
          ) : null}
        </span>
        <span className="amount">
          {course.questionCount === 0 ? (
            <span className="amount-text">No questions yet</span>
          ) : (
            <>
              <span className="amount-text">
                {course.answeredCount} of {course.questionCount} answered
              </span>
              <ResultBar right={course.fullyRightCount} answered={course.answeredCount} total={course.questionCount} />
            </>
          )}
        </span>
      </ShellLink>
      <button
        type="button"
        className="card-more"
        aria-label={`Actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={(event) => {
          setAnchor(anchor === null ? { element: event.currentTarget } : null);
        }}
      >
        <Icon name="ellipsis" size={16} strokeWidth={2} />
      </button>
      <span className="list-chevron">
        <Icon name="chevron-right" size={16} strokeWidth={2} />
      </span>
      {anchor === null ? null : <Menu label={name} anchor={anchor} items={actionsFor(course)} onClose={closeMenu} />}
    </li>
  );
}
