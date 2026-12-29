import type { CourseDetail, CourseExam, CourseFolder, SetSummary } from "../api";
import { looseFolders, pageFolders, setsProgress, type FolderProgress } from "./folders";
import { examSetupPath } from "./pages";

/** A page of the course with its folders, or the folders on no page. */
export interface CourseGroup {
  /** The page's id, or the course's for the folders on no page: what a fold is remembered by. */
  key: string;
  /** Null for the folders on no page. */
  page: CourseExam | null;
  title: string;
  folders: CourseFolder[];
  progress: FolderProgress;
}

/** The course's pages in turn, empty ones included, then its folders on no page when it has any. */
export function courseGroups(course: CourseDetail): CourseGroup[] {
  const group = (key: string, page: CourseExam | null, title: string, folders: CourseFolder[]): CourseGroup => ({
    key,
    page,
    title,
    folders,
    progress: setsProgress(folders.flatMap((folder) => folder.sets)),
  });
  const groups = course.exams.map((page) => group(page.id, page, page.name, pageFolders(course, page.id)));
  const loose = looseFolders(course);
  if (loose.length > 0) groups.push(group(course.id, null, course.exams.length === 0 ? "Folders" : "On no page", loose));
  return groups;
}

/** Where a page's Start exam goes, with the folders an exam can draw from ticked; null when none has a question. */
export function groupExamPath(courseId: string, group: CourseGroup): string | null {
  if (group.page === null) return null;
  const asked = group.folders.filter((folder) => folder.examBankCount > 0 || setsProgress(folder.sets).questionCount > 0);
  return asked.length === 0 ? null : examSetupPath(courseId, group.page.name, asked.map((folder) => folder.id));
}

/** The set last left midway, and where it is: what Pick up where you left off continues. */
export interface PickUp {
  set: SetSummary;
  folder: CourseFolder;
  /** The question it opens at, counted from 1. */
  at: number;
}

export function pickUpOf(course: CourseDetail): PickUp | null {
  let latest: PickUp | null = null;
  for (const folder of course.folders) {
    for (const set of folder.sets) {
      if (set.run !== "midway" || set.lastAnsweredAt === null) continue;
      if (latest !== null && (latest.set.lastAnsweredAt ?? "") >= set.lastAnsweredAt) continue;
      latest = { set, folder, at: (set.sitting?.answeredCount ?? set.answeredCount) + 1 };
    }
  }
  return latest;
}
