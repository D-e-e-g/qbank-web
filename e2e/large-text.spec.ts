import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { archiveCourses } from "./hotspot-helpers";
import { signIn } from "./sign-in";

// Source: nothing overlaps or goes missing at the largest text size, 200 percent. A browser's own
// text size is out of a test's reach, so the pages load with every text size and line height
// doubled and their boxes as they are, which is what that setting does.

async function doubleText(page: Page): Promise<void> {
  await page.route("**/*.css", async (route) => {
    const response = await route.fetch();
    const css = (await response.text()).replace(
      /(--(?:size|lh)-[\w-]+:|[{;](?:font|font-size|line-height):)([^;}]*)/g,
      (_, property: string, value: string) => property + value.replace(/([\d.]+)px/g, (_px, size: string) => `${String(Number(size) * 2)}px`),
    );
    await route.fulfill({ response, body: css });
  });
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function box(locator: Locator): Promise<Box> {
  const found = await locator.boundingBox();
  if (found === null) throw new Error("nothing is drawn there");
  return found;
}

function overlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
}

/** Where an element's text is drawn, which can be past the element's own edge. */
function textBox(locator: Locator): Promise<Box> {
  return locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const { x, y, width, height } = range.getBoundingClientRect();
    return { x, y, width, height };
  });
}

for (const [width, height] of [
  [390, 844],
  [1280, 800],
] as const) {
  test(`with text at 200 percent nothing overlaps on Import, Home or a checked question at ${String(width)} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await doubleText(page);
    await signIn(page);
    // In the questions as well as the course, since every copy of a question shares its answers.
    const code = `C${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
    const response = await page.request.post("/api/imports", {
      data: {
        source: JSON.stringify({
          title: `${code} large text`,
          desc: "Invented practice set.",
          terms: {},
          questions: Array.from({ length: 14 }, (_, index) => index + 1).map((number) => ({
            id: `Q${String(number)}`,
            type: "single",
            topic: "Breathing",
            cj: "Take action",
            stem: `${code}: breathing is harder when lying flat.`,
            ask: "What comes first?",
            options: [
              { t: "Sit the client up", ok: true, why: "Sitting up eases the breathing." },
              { t: "Dim the lights", why: "Dim lights do not help." },
            ],
            rationale: "Fluid spreads when flat.",
            takeaway: "Sit up first.",
            terms: [],
          })),
        }),
        folderName: "Week 1",
        newCourse: { code, title: "Comprehensive adult medical nursing", semesterNumber: 1 },
      },
    });
    expect(response.status()).toBe(201);
    const { courseId, setId } = (await response.json()) as { courseId: string; setId: string };
    try {
      // Twelve wrong answers, so the course has a two-digit number of questions to review on Home.
      const course = (await (await page.request.get(`/api/courses/${courseId}`)).json()) as { folders: { sets: { id: string; questionIds: string[] }[] }[] };
      const questionIds = course.folders.flatMap((folder) => folder.sets).find((candidate) => candidate.id === setId)?.questionIds ?? [];
      for (const questionId of questionIds.slice(2)) {
        const saved = await page.request.post("/api/attempts", {
          data: { clientAttemptId: crypto.randomUUID(), questionId, response: { type: "single", choice: 1 }, guessed: false },
        });
        expect(saved.status()).toBe(201);
      }

      await page.goto("/import");
      const ways = page.locator(".segments").first();
      await expect(ways).toBeVisible();
      const wayBoxes = await Promise.all((await ways.getByRole("tab").all()).map(textBox));
      expect(wayBoxes.length).toBeGreaterThan(1);
      const control = await box(ways);
      for (const way of wayBoxes) expect.soft(way.x + way.width).toBeLessThanOrEqual(control.x + control.width);

      const field = page.locator(".form-row").filter({ has: page.locator("select") }).first();
      const label = await textBox(field.locator(".form-row-label"));
      const valueTop = await field.locator("select").evaluate((select) => select.getBoundingClientRect().top + parseFloat(getComputedStyle(select).paddingTop));
      expect.soft(label.y + label.height).toBeLessThanOrEqual(valueTop + 1);

      await page.getByRole("link", { name: "Home", exact: true }).click();
      const row = page.locator(".course-row").filter({ hasText: code });
      const amount = await textBox(row.locator(".amount-text"));
      expect.soft(overlap(await textBox(row.locator(".course-row-title")), amount)).toBe(false);
      const review = row.locator(".review-pill");
      await expect(review).toHaveText("12 to review");
      const column = await box(row.locator(".course-row-review"));
      for (const part of [await box(review), await textBox(review)]) {
        expect.soft(overlap(part, amount)).toBe(false);
        expect.soft(overlap(part, await textBox(row.locator(".course-row-title")))).toBe(false);
        expect.soft(part.x + part.width).toBeLessThanOrEqual(column.x + column.width + 1);
      }

      await page.goto(`/course/${courseId}/practice/${setId}`);
      await page.getByRole("radio", { name: "Dim the lights" }).click();
      await page.getByRole("button", { name: "Check answer" }).click();
      const result = page.locator(".feedback-label");
      await expect(result).toHaveText("Not correct");
      expect(parseFloat(await result.evaluate((line) => getComputedStyle(line).fontSize))).toBe(32);
      const next = await box(page.getByRole("button", { name: "Next question" }));
      expect.soft(overlap(await textBox(result), next)).toBe(false);
      expect(next.y + next.height).toBeLessThanOrEqual(height);
    } finally {
      await archiveCourses(page);
    }
  });
}
