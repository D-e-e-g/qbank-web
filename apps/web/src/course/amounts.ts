import type { CourseDetail, CourseFolder } from "../api";
import { folderProgress, setsProgress } from "./folders";

/** "22 of 27", or why a folder has nothing to answer: it holds only exam questions, or nothing at all. */
export function folderAmount(folder: CourseFolder): string {
  const { answeredCount, questionCount } = folderProgress(folder);
  if (questionCount > 0) return `${String(answeredCount)} of ${String(questionCount)}`;
  return folder.examBankCount > 0 ? "Exams only" : "Empty";
}

/** Under a folder's title: "22 of 27 answered · 16 fully right". Empty when it holds no set. */
export function folderLead(folder: CourseFolder): string {
  const { answeredCount, fullyRightCount, questionCount } = setsProgress(folder.sets);
  if (questionCount === 0) return "";
  return answeredLine(answeredCount, questionCount, fullyRightCount);
}

/** "76 of 189 answered · 59 fully right". Before any answer, only the first part. */
export function answeredLine(answered: number, total: number, right: number): string {
  const line = `${String(answered)} of ${String(total)} answered`;
  return answered === 0 ? line : `${line} · ${String(right)} fully right`;
}

/** How long an exam over every folder takes, in minutes: "60" or "28.5". Null when no question can be drawn. */
export function examMinutes(course: Pick<CourseDetail, "examQuestionCount" | "examTimeLimitSeconds">): string | null {
  if (course.examQuestionCount === 0) return null;
  const minutes = course.examTimeLimitSeconds / 60;
  return Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
}
