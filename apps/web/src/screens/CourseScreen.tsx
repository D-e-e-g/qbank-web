import { useCallback, useEffect, useState } from "react";
import { api, type CourseDetail, type QuestionMakerStatus } from "../api";
import { refreshCatalog } from "../catalog";
import { RenameCourseSheet } from "../components/CourseSheets";
import { EmptyState } from "../components/EmptyState";
import { ExamPageEditor } from "../components/ExamPageEditor";
import { NewFolderSheet } from "../components/FolderSheets";
import { Icon, type IconName } from "../components/Icon";
import { AddMenu, MoreMenu, type MenuItem } from "../components/Menu";
import { answeredLine, examMinutes } from "../course/amounts";
import { CourseOverview } from "../course/CourseOverview";
import { courseName } from "../course/pages";
import { PhoneGroups } from "../course/PhoneGroups";
import { fold, openFolder, showNext, useOpenFolder } from "../course/place";
import { useCourse, useCourseNaming, useRememberPlace } from "../course/useCourse";
import { useFrozen } from "../frozen";
import { ResultBar } from "../progress/Bars";
import { deletedPath, importPath, makePath, navigate, redirect } from "../router";
import { Screen } from "../shell/Screen";
import { ShellLink } from "../shell/ShellLink";
import { useWide } from "../shell/useMediaQuery";
import { MissingFolder } from "./FolderScreen";

/**
 * A course. With room, its folders are in the outline beside it and this is its overview; on a phone
 * this one page holds both, and `folderId` is the folder open in it. The "…" beside + renames it and
 * opens Recently deleted; its + adds into it: a question file (Import with the course picked), Make
 * questions when this account may start a set, a folder, or a page. A study topic is the same screen,
 * called by its name.
 */
export function CourseScreen({ courseId, folderId }: { courseId: string; folderId: string | null }) {
  const wide = useWide();
  const { course, error, reload } = useCourse(courseId);
  const { words } = useCourseNaming(courseId, course);
  const { action, sheets } = useCourseActions(courseId, course, reload, wide);
  const remembered = useOpenFolder(courseId);
  useRememberPlace(courseId);

  useEffect(() => {
    if (folderId !== null) openFolder(courseId, folderId);
  }, [courseId, folderId]);

  useEffect(() => {
    if (course) document.title = `${courseName(course)} · Qbank`;
  }, [course]);

  const back = { to: "/", label: "Home" };
  if (course === null) {
    return (
      <Screen title={words.Container} back={back}>
        {error ? <p className="form-error">{error}</p> : <p className="note">Loading the {words.container}.</p>}
      </Screen>
    );
  }
  const empty = course.folders.length === 0 && course.exams.length === 0;
  const missing = folderId !== null && !course.folders.some((folder) => folder.id === folderId);
  return (
    <Screen title={course.title} eyebrow={course.kind === "topic" ? undefined : course.code} back={back} action={action} lead={wide && !empty ? sizeLine(course) : null}>
      {error ? <p className="form-error">{error}</p> : null}
      {missing ? <MissingFolder container={words.container} /> : null}
      {empty ? (
        <div className="empty-card">
          <EmptyState icon="layers" message={`This ${words.container} has no question sets yet. Tap + to import a question file.`} />
        </div>
      ) : wide ? (
        <CourseOverview course={course} />
      ) : (
        <>
          <div className="course-progress">
            <ResultBar right={course.fullyRightCount} answered={course.answeredCount} total={course.questionCount} />
            <p>{answeredLine(course.answeredCount, course.questionCount, course.fullyRightCount)}</p>
          </div>
          <CourseLinks course={course} />
          <PhoneGroups course={course} openId={folderId ?? remembered} />
        </>
      )}
      {sheets}
    </Screen>
  );
}

/** The course's exam, Review and terms, across the top of a phone's page. */
function CourseLinks({ course }: { course: CourseDetail }) {
  const minutes = examMinutes(course);
  const links: { path: string; icon: IconName; label: string; amount: string }[] = [
    { path: "exam", icon: "timer", label: "Exam", amount: minutes === null ? "Not ready" : `${minutes} min` },
    { path: "review", icon: "inbox", label: "Review", amount: String(course.reviewCount) },
    { path: "terms", icon: "book-open", label: "Terms", amount: String(course.termCount) },
  ];
  return (
    <nav className="course-links" aria-label="Course pages">
      {links.map((link) => (
        <ShellLink key={link.path} to={`/course/${course.id}/${link.path}`} className="course-link" current={false}>
          <Icon name={link.icon} size={18} />
          <span>{link.label}</span>
          <span className="course-link-amount">{link.amount}</span>
        </ShellLink>
      ))}
    </nav>
  );
}

/** The course's "…" and +, and the sheets they open. */
function useCourseActions(courseId: string, course: CourseDetail | null, reload: () => void, wide: boolean) {
  const { guard } = useFrozen();
  const [sheet, setSheet] = useState<"rename" | "page" | "folder" | null>(null);
  const canMakeQuestions = useCanMakeQuestions(courseId);
  const close = useCallback(() => {
    setSheet(null);
  }, []);
  if (course === null) return { action: undefined, sheets: null };

  const saved = () => {
    setSheet(null);
    reload();
  };
  const show = (next: "rename" | "page" | "folder") =>
    guard(() => {
      setSheet(next);
    });
  const goTo = (path: string) => () => {
    navigate(path);
  };
  const adds: MenuItem[] = [
    { key: "import", label: "Import a question file", detail: "A JSON file from your agent", icon: "file-input", onSelect: goTo(importPath(course.id)) },
    ...(canMakeQuestions ? [{ key: "make", label: "Make questions", detail: "From your notes or photos", icon: "sparkles" as const, onSelect: goTo(makePath({ courseId })) }] : []),
    { key: "folder", label: "New folder", icon: "folder", onSelect: show("folder") },
    { key: "page", label: "New page", icon: "layers", onSelect: show("page") },
  ];
  return {
    action: (
      <>
        <MoreMenu
          name={courseName(course)}
          items={[
            { key: "rename", label: "Rename", icon: "pencil", onSelect: show("rename") },
            { key: "deleted", label: "Recently deleted", icon: "trash-2", onSelect: goTo(deletedPath(course.id)) },
          ]}
        />
        <AddMenu label={`Add to ${courseName(course)}`} items={adds} />
      </>
    ),
    sheets: (
      <>
        {sheet === "rename" ? <RenameCourseSheet course={course} onSaved={saved} onClose={close} /> : null}
        {sheet === "page" ? (
          <ExamPageEditor
            course={course}
            page={null}
            onSaved={(page) => {
              // The outline shows the new page where it is; on a phone it may be a long way down.
              if (!wide) showNext(page.id);
              saved();
            }}
            onClose={close}
          />
        ) : null}
        {sheet === "folder" ? (
          <NewFolderSheet
            course={course}
            page={null}
            onMade={() => {
              saved();
              void refreshCatalog();
            }}
            onClose={close}
          />
        ) : null}
      </>
    ),
  };
}

/** The + offers Make questions only when the server says this account may start a set now. */
function useCanMakeQuestions(courseId: string): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => {
    let cancel = false;
    void api<QuestionMakerStatus>("/api/question-maker")
      .then((status) => {
        if (!cancel) setCan(status.available);
      })
      .catch(() => {
        if (!cancel) setCan(false);
      });
    return () => {
      cancel = true;
    };
  }, [courseId]);
  return can;
}

/** "189 questions in 7 folders". */
function sizeLine(course: CourseDetail): string {
  return `${plural(course.questionCount, "question")} in ${plural(course.folders.length, "folder")}`;
}

function plural(count: number, noun: string): string {
  return `${String(count)} ${count === 1 ? noun : `${noun}s`}`;
}

/**
 * An address from when a page of the course had its own screen, such as a bookmark: it opens the
 * course with that page's group open and in view.
 */
export function PageAddress({ courseId, examPageId }: { courseId: string; examPageId: string }) {
  useEffect(() => {
    fold(examPageId, false);
    showNext(examPageId);
    redirect(`/course/${courseId}`);
  }, [courseId, examPageId]);
  return null;
}
