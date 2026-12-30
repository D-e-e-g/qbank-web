import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ExamLength, ExamPreview, ExamRules } from "../api";
import { ExamLengthField, ExamPlanFolders, ExamPlanLine } from "./ExamPlan";

const RULES: ExamRules = { maxQuestions: 40, fullTimeSeconds: 3600, secondsPerQuestion: 90, lengths: [20, 40, 60, "all"], allMaxQuestions: 1000 };

/** The server's plan: `drawn` of `held` from each folder, at 90 seconds a question. */
function preview(folders: { held: number; drawn: number }[]): ExamPreview {
  const questionCount = folders.reduce((sum, folder) => sum + folder.drawn, 0);
  return {
    folders: folders.map((folder, index) => ({ id: `f${String(index)}`, name: `Week ${String(index + 1)}`, questionCount: folder.held, drawn: folder.drawn, source: "practice" })),
    weeks: [],
    questionCount,
    timeLimitSeconds: questionCount * 90,
    practiceWeeks: null,
  };
}

/** Exam setup's plan as the page stacks it: the length, the line, and the bars once there is a plan. */
function render(length: ExamLength, plan: ExamPreview | null): string {
  return renderToStaticMarkup(
    <>
      <ExamLengthField rules={RULES} length={length} onLength={() => undefined} />
      <ExamPlanLine preview={plan} hint="Tick at least one folder." />
      {plan === null ? null : <ExamPlanFolders preview={plan} rules={RULES} planLength={length} />}
    </>,
  );
}

/** The page's text, tags dropped. */
function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The segment that reads selected. */
function selected(html: string): string {
  return /aria-selected="true"[^>]*>([^<]+)</.exec(html)?.[1] ?? "";
}

// Weeks 1 to 3 hold 22, 27 and 37 questions: 86 in all.
const WEEKS = [22, 27, 37];

// The plan card of the approved layout: the count and time in one line, the folders it draws from, and a bar each.
describe("Exam setup's plan", () => {
  it("offers 20, 40, 60 and All in the server's order", () => {
    const html = render(40, null);
    expect([...html.matchAll(/role="tab"[^>]*>([^<]+)</g)].map((match) => match[1])).toEqual(["20", "40", "60", "All"]);
    expect(html).toContain('aria-label="Exam length"');
  });

  it.each([
    [20, [5, 6, 9], "20 questions · 30 minutes"],
    [40, [10, 13, 17], "40 questions · 60 minutes"],
    [60, [15, 19, 26], "60 questions · 90 minutes"],
  ] as const)("shows the plan at %s with no note when the folders hold that many", (length, drawn, head) => {
    const html = render(length, preview(WEEKS.map((held, index) => ({ held, drawn: drawn[index] ?? 0 }))));
    expect(selected(html)).toBe(String(length));
    expect(text(html)).toContain(head);
    expect(text(html)).not.toContain("Fewer than");
    expect(text(html)).not.toContain("All of them");
    expect(text(html)).toContain("From Week 1, Week 2 and Week 3");
    expect(text(html)).toContain(drawn.map((count, index) => `Week ${String(index + 1)} ${String(count)}`).join(" "));
  });

  it("says when the folders hold fewer than the length picked", () => {
    const html = render(60, preview([{ held: 22, drawn: 22 }, { held: 27, drawn: 27 }]));
    expect(text(html)).toContain("49 questions · 73.5 minutes");
    expect(text(html)).toContain("Fewer than 60, so it’s all of them at 1.5 minutes each.");
  });

  it("shows All as every question in the folders, with its time", () => {
    const html = render("all", preview(WEEKS.map((held) => ({ held, drawn: held }))));
    expect(selected(html)).toBe("All");
    expect(text(html)).toContain("86 questions · 129 minutes");
    expect(text(html)).toContain("All of them at 1.5 minutes each.");
  });

  it("caps All at the most it draws", () => {
    const html = render("all", preview([{ held: 700, drawn: 636 }, { held: 400, drawn: 364 }]));
    expect(text(html)).toContain("1000 questions · 1500 minutes");
    expect(text(html)).toContain("All is at most 1000 questions, drawn in proportion, at 1.5 minutes each.");
  });

  it("names two folders and counts the rest, in the line and in the bars, when an exam covers many", () => {
    const html = render(20, preview(Array.from({ length: 10 }, () => ({ held: 9, drawn: 2 }))));
    expect(text(html)).toContain("From Week 1, Week 2 and 8 more");
    expect(text(html)).toContain("Week 7 2 3 more folders 6");
    expect(text(html)).not.toContain("Week 8");
  });

  it("asks for a tick before there is a plan", () => {
    const html = render(40, null);
    expect(text(html)).not.toContain(" questions ");
    expect(text(html)).toContain("Tick at least one folder.");
  });
});
