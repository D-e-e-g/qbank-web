import { describe, expect, it } from "vitest";
import type { CourseDetail, CourseExam, CourseFolder, SetSummary } from "../api";
import { courseGroups, groupExamPath, pickUpOf } from "./groups";

const COURSE = "0f8c4a7e-3b21-4d6a-9f11-2c5e8a7b9d01";

function set(over: Partial<SetSummary> = {}): SetSummary {
  return {
    id: "s1",
    title: "Invented set",
    description: "",
    questionCount: 9,
    importedAt: "2026-10-01T00:00:00Z",
    activeSince: "2026-10-01T00:00:00Z",
    status: "imported",
    canRestore: false,
    answeredCount: 0,
    fullyRightCount: 0,
    lastAnsweredAt: null,
    questionIds: [],
    importedByAgent: null,
    sitting: null,
    run: "new",
    ...over,
  };
}

function folder(id: string, name: string, sets: SetSummary[], examPageId: string | null = null, examBankCount = 0): CourseFolder {
  return { id, name, sets, examPageId, sortOrder: 0, examBankCount, examSets: [] };
}

function page(id: string, name: string, folderIds: string[]): CourseExam {
  return { id, name, sortOrder: 0, weekLabels: [], folderIds, linkUrl: null, badge: null };
}

function course(folders: CourseFolder[], exams: CourseExam[] = []): CourseDetail {
  return { id: COURSE, kind: "course", folders, exams } as unknown as CourseDetail;
}

// The exam page became a heading on the course page, with its own count and everything it could do.
describe("courseGroups", () => {
  const read = course(
    [
      folder("w1", "Week 1", [set({ answeredCount: 9 }), set({ answeredCount: 4 })], "e1"),
      folder("w2", "Week 2", [set()], "e1"),
      folder("w9", "Week 9", [set({ questionCount: 3, answeredCount: 3 })]),
    ],
    [page("e1", "Exam 1", ["w1", "w2"]), page("e2", "Exam 2", [])],
  );

  it("lists each page in turn, an empty one too, then the folders on no page, each with its own count", () => {
    expect(courseGroups(read).map((group) => [group.title, group.folders.map((item) => item.name), group.progress.answeredCount, group.progress.questionCount])).toEqual([
      ["Exam 1", ["Week 1", "Week 2"], 13, 27],
      ["Exam 2", [], 0, 0],
      ["On no page", ["Week 9"], 3, 3],
    ]);
  });

  it("calls the folders of a course with no page Folders", () => {
    expect(courseGroups(course([folder("w9", "Week 9", [])])).map((group) => group.title)).toEqual(["Folders"]);
  });

  it("starts an exam on the page's folders that hold a question, in practice or in the exam bank", () => {
    const exam = course(
      [folder("w1", "Week 1", [set()], "e1"), folder("w2", "Week 2", [], "e1"), folder("w3", "Week 3", [], "e1", 12)],
      [page("e1", "Exam 1", ["w1", "w2", "w3"])],
    );
    const [group] = courseGroups(exam);
    if (group === undefined) throw new Error("expected Exam 1");
    expect(new URL(groupExamPath(COURSE, group) ?? "", "http://localhost").searchParams.getAll("folder")).toEqual(["w1", "w3"]);
    expect(courseGroups(read).slice(1).map((other) => groupExamPath(COURSE, other))).toEqual([null, null]);
  });
});

// Home and the course page offer the one set left midway most recently.
describe("pickUpOf", () => {
  it("takes the set left midway most recently, at the question after the last one answered", () => {
    const found = pickUpOf(
      course([
        folder("w1", "Week 1", [set({ id: "older", run: "midway", answeredCount: 2, lastAnsweredAt: "2026-12-01T10:00:00Z" })]),
        folder("w2", "Week 2", [
          set({ id: "finished", run: "done", answeredCount: 9, lastAnsweredAt: "2026-12-20T10:00:00Z" }),
          set({ id: "latest", run: "midway", answeredCount: 5, lastAnsweredAt: "2026-12-10T10:00:00Z" }),
          set({ id: "between", run: "midway", answeredCount: 1, lastAnsweredAt: "2026-12-05T10:00:00Z" }),
        ]),
      ]),
    );
    expect([found?.set.id, found?.folder.name, found?.at]).toEqual(["latest", "Week 2", 6]);
  });

  it("offers nothing when no set is midway", () => {
    expect(pickUpOf(course([folder("w1", "Week 1", [set(), set({ run: "done", lastAnsweredAt: "2026-12-20T10:00:00Z" })])]))).toBeNull();
  });
});
