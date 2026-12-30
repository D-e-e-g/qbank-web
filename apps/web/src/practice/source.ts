import type { CourseDetail } from "../api";
import { folderPath, type PracticeMatch } from "../router";

/** Where the runner reads its questions from and where closing it goes. */
export interface PracticeSource {
  kind: "set" | "review";
  /** Changes when the questions change, so the runner starts over. */
  key: string;
  loadPath: string;
  closeTo: string;
  /** The button that closes the results: "Back to Home", "Back to course", "Back to Review", or "Back to folder", which `closeLabelIn` names. */
  closeLabel: string;
  /** The folder closing goes back to, or null when it goes elsewhere. */
  folderId: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** What the results' button says once the course is known: "Back to Week 3". */
export function closeLabelIn(source: PracticeSource, course: Pick<CourseDetail, "folders"> | null): string {
  const folder = course?.folders.find((item) => item.id === source.folderId);
  return folder === undefined ? source.closeLabel : `Back to ${folder.name}`;
}

/** A practice set, opened from its folder (`?folder=`) or from Pick up where you left off (`?from=`), or the course's Review list with `?filter=` or one `?question=`. */
export function practiceSource(match: PracticeMatch, search: string): PracticeSource {
  const params = new URLSearchParams(search);
  if (match.kind === "set") {
    const folder = params.get("folder");
    const from = params.get("from");
    const set = { kind: "set" as const, key: match.setId, loadPath: `/api/practice-sets/${match.setId}`, folderId: null };
    if (from === "home") return { ...set, closeTo: "/", closeLabel: "Back to Home" };
    if (from !== "course" && folder !== null && UUID.test(folder)) {
      return { ...set, closeTo: folderPath(match.courseId, folder), closeLabel: "Back to folder", folderId: folder };
    }
    return { ...set, closeTo: `/course/${match.courseId}`, closeLabel: "Back to course" };
  }
  const question = params.get("question");
  const filter = params.get("filter");
  const query = new URLSearchParams();
  if (question !== null) query.set("question", question);
  else if (filter === "missed" || filter === "partial" || filter === "guessed") query.set("filter", filter);
  const suffix = query.toString() === "" ? "" : `?${query.toString()}`;
  return {
    kind: "review",
    key: `review${suffix}`,
    loadPath: `/api/courses/${match.courseId}/review/practice${suffix}`,
    closeTo: `/course/${match.courseId}/review`,
    closeLabel: "Back to Review",
    folderId: null,
  };
}
