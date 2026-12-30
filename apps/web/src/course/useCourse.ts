import { useCallback, useEffect, useState } from "react";
import { api, type CourseDetail, type CourseKind, type ExamSetup } from "../api";
import { useCatalogCourse } from "../catalog";
import { useSession } from "../login/session-context";
import { useCourseVersion } from "./deletion";
import { courseName, kindWords, type KindWords } from "./pages";
import { loadCourse, reloadCourse, replaceCourse, useOpenCourse } from "./store";

/**
 * Keeps the open course read: when it opens, each time another of its pages is shown (`page`), and
 * after a delete or an Undo. The shell calls it once for the outline and the page. Nothing is read
 * while a question is open (`page` null), and the course stays for when it closes.
 */
export function useCourseReads(courseId: string | null, page: string | null): void {
  const version = useCourseVersion(courseId ?? "");
  useEffect(() => {
    if (courseId !== null && page !== null) void loadCourse(courseId);
  }, [courseId, page, version]);
}

/** The open course, for its outline and its pages. What another course left behind is never shown while this one loads. */
export function useCourse(courseId: string): { course: CourseDetail | null; error: string | null; reload: () => void; replace: (course: CourseDetail) => void } {
  const open = useOpenCourse();
  const reload = useCallback(() => {
    void reloadCourse(courseId);
  }, [courseId]);
  const mine = open.courseId === courseId;
  return { course: mine ? open.course : null, error: mine ? open.error : null, reload, replace: replaceCourse };
}

/** The course's exams, for the overview's last score. Null until it is read, and when it cannot be: the overview shows without it. */
export function useCourseExams(courseId: string): ExamSetup | null {
  const version = useCourseVersion(courseId);
  const [loaded, setLoaded] = useState<{ courseId: string; setup: ExamSetup } | null>(null);
  useEffect(() => {
    let cancel = false;
    api<ExamSetup>(`/api/courses/${courseId}/exams`).then(
      (setup) => {
        if (!cancel) setLoaded({ courseId, setup });
      },
      (caught: unknown) => {
        console.error(caught);
      },
    );
    return () => {
      cancel = true;
    };
  }, [courseId, version]);
  return loaded?.courseId === courseId ? loaded.setup : null;
}

/**
 * What a screen under a course or topic calls it: its name ("NURS 420", or a topic's title) and
 * its full title, each null until it is known, and the words for its kind. Home's card answers before the course is read.
 */
export function useCourseNaming(courseId: string, course: { kind: CourseKind; code: string; title: string } | null): { name: string | null; title: string | null; words: KindWords } {
  const card = useCatalogCourse(courseId);
  const known = course ?? card;
  return { name: known ? courseName(known) : null, title: known?.title ?? null, words: kindWords(known?.kind ?? "course") };
}

/** She lands on the course she used last, so opening it, or one of its folders or exam pages, says so. */
export function useRememberPlace(courseId: string): void {
  const session = useSession();
  useEffect(() => {
    if (session.user.role !== "student") return;
    void api("/api/me/place", { method: "PUT", json: { courseId } }).catch((caught: unknown) => {
      console.error(caught);
    });
  }, [courseId, session.user.role]);
}
