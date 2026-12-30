import type { Page } from "@playwright/test";
import { openFolder } from "./course-page";
import { expect, test } from "./fixtures";
import { signIn } from "./sign-in";

// A question written by hand has no topic. Its file still gives it an id, which no list may show.
const RIGHT = "A regular bedtime";

const QUESTIONS = [
  {
    id: "W0a1b2c3d",
    topic: "",
    stem: "A client who works nights says that sleep during the day is short and broken.\n\nThe client asks   what would help most.",
    ask: "Which habit should the nurse suggest first?",
    title: "A client who works nights says that sleep during the day is…",
  },
  { id: "W1e2f3a4b", ask: "Which habit helps sleep?", title: "Which habit helps sleep?" },
  { id: "W5c6d7e8f", topic: "Rest and sleep", ask: "Which habit comes first?", title: "Rest and sleep" },
];

const TITLES = QUESTIONS.map((question) => question.title);

async function importWrittenSet(page: Page): Promise<string> {
  const code = `T${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
  const questions = QUESTIONS.map(({ id, topic, stem, ask }) => ({
    id,
    type: "single",
    topic,
    stem,
    ask,
    options: [
      { t: RIGHT, ok: true, why: "It keeps the body clock steady." },
      { t: "A late nap", why: "It delays sleep." },
    ],
  }));
  const response = await page.request.post("/api/imports", {
    data: {
      source: JSON.stringify({ title: "Written sleep", desc: "Invented set.", terms: {}, questions }),
      folderName: "Week 1",
      newCourse: { code, title: `${code} written`, semesterNumber: 1 },
    },
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { courseId: string }).courseId;
}

async function archiveCourses(page: Page): Promise<void> {
  const response = await page.request.get("/api/semesters");
  if (!response.ok()) return;
  const body = (await response.json()) as { semesters: { courses: { id: string; archivedAt: string | null }[] }[] };
  for (const semester of body.semesters) {
    for (const course of semester.courses) {
      if (course.archivedAt === null) await page.request.patch(`/api/courses/${course.id}`, { data: { archived: true } });
    }
  }
}

/** The result list calls each question by its title, and shows no id anywhere. */
async function expectTitles(page: Page): Promise<void> {
  await expect(page.locator(".result-question")).toHaveCount(QUESTIONS.length);
  for (const { id } of QUESTIONS) await expect(page.getByText(id)).toHaveCount(0);
  const titles = page.locator(".result-question .question-title");
  // The questions come in a shuffled order, and each row counts its place in it.
  const shown = await titles.allTextContents();
  expect(shown.map((title) => title.split(".")[0])).toEqual(["1", "2", "3"]);
  expect(shown.map((title) => title.replace(/^\d\. /, "")).sort()).toEqual([...TITLES].sort());
  // The result mark and the chevron leave the title most of the row.
  const row = page.locator(".result-question summary").first();
  const share = (await row.locator(".result-question-copy").evaluate((node) => node.clientWidth)) / (await row.evaluate((node) => node.clientWidth));
  expect(share).toBeGreaterThan(0.7);
}

test.describe("a written question with no topic", () => {
  test.afterEach(async ({ page }) => {
    await archiveCourses(page);
  });

  test("is called by its own text in the practice summary and the exam result, never by its id", async ({ page }) => {
    await signIn(page);
    const courseId = await importWrittenSet(page);

    await page.goto(`/course/${courseId}`);
    await openFolder(page, "Week 1");
    await page.getByRole("link", { name: "Written sleep" }).click();
    for (const index of QUESTIONS.keys()) {
      await page.getByRole("radio", { name: RIGHT }).click();
      await page.getByRole("button", { name: "Check answer" }).click();
      await page.getByRole("button", { name: index === QUESTIONS.length - 1 ? "See results" : "Next question" }).click();
    }
    await expect(page.getByRole("heading", { name: "3 of 3 fully right" })).toBeVisible();
    await expectTitles(page);

    await page.goto(`/course/${courseId}/exam`);
    await page.getByRole("checkbox", { name: /^Week 1 / }).check();
    await page.getByRole("button", { name: "Start exam" }).click();
    for (const index of QUESTIONS.keys()) {
      await expect(page.getByText(`${String(index + 1)} of 3`, { exact: true })).toBeVisible();
      await page.getByRole("radio", { name: RIGHT }).click();
      await page.getByRole("button", { name: index === QUESTIONS.length - 1 ? "Finish exam" : "Submit and continue" }).click();
    }
    await expect(page.getByRole("heading", { name: "3 of 3 fully right" })).toBeVisible();
    await expectTitles(page);
  });
});
