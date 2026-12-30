import { describe, expect, it } from "vitest";
import { closeLabelIn, practiceSource } from "./source";

const COURSE = "0f8c4a7e-3b21-4d6a-9f11-2c5e8a7b9d01";
const SET = "6a1f0b8e-2c4d-4e6f-8a0b-1c2d3e4f5a6b";
const FOLDER = "1b2c3d4e-5f60-4718-8a9b-0c1d2e3f4a5b";
const match = { kind: "set" as const, courseId: COURSE, setId: SET };

// Closing a question goes back to the page the set was opened from.
describe("where closing a set goes", () => {
  it.each([
    ["?from=home", "/", "Back to Home"],
    ["?from=course", `/course/${COURSE}`, "Back to course"],
    [`?from=course&folder=${FOLDER}`, `/course/${COURSE}`, "Back to course"],
    [`?folder=${FOLDER}`, `/course/${COURSE}/folder/${FOLDER}`, "Back to folder"],
    ["?folder=not-an-id", `/course/${COURSE}`, "Back to course"],
    ["", `/course/${COURSE}`, "Back to course"],
  ])("opened with %j", (search, closeTo, closeLabel) => {
    expect(practiceSource(match, search)).toMatchObject({ closeTo, closeLabel });
  });

  it("names the folder once the course is known", () => {
    const source = practiceSource(match, `?folder=${FOLDER}`);
    const folders = [{ id: FOLDER, name: "Week 3", examPageId: null, sortOrder: 0, examBankCount: 0, examSets: [], sets: [] }];
    expect(closeLabelIn(source, { folders })).toBe("Back to Week 3");
    expect(closeLabelIn(source, null)).toBe("Back to folder");
  });
});
