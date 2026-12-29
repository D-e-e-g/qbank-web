import type { Page } from "@playwright/test";
import type { QuestionCopies, QuestionJob } from "../apps/web/src/api";
import { expect, test } from "./fixtures";
import { signIn } from "./sign-in";

// The page of a set being made. The test API has no Claude key, so no set is ever made there: these
// tests stand in for the job's answers and keep the rest real.
// Source: these pages take the new colors and type and keep every control and line they had, and
// green, amber and red are only for how a question was answered.

const JOB_ID = "6a1f0b8e-2c4d-4e6f-8a0b-1c2d3e4f5a6c";
const COURSE_ID = "6a1f0b8e-2c4d-4e6f-8a0b-1c2d3e4f5a6d";

const WRITING: QuestionJob = {
  id: JOB_ID,
  status: "running",
  step: "write",
  waitingFor: null,
  steps: [
    { key: "read", label: "Read your material", state: "done", done: null, total: null },
    { key: "write", label: "Write the questions", state: "current", done: 12, total: 30 },
    { key: "file", label: "Add the set", state: "todo", done: null, total: null },
  ],
  course: { id: COURSE_ID, code: "C101", title: "Invented course" },
  folder: { id: null, name: "Week 3" },
  materialKind: "notes",
  level: "course",
  reference: null,
  count: 30,
  examTwins: false,
  title: null,
  photoCount: 0,
  sets: [],
  createdAt: "2026-12-01T15:00:00.000Z",
  updatedAt: "2026-12-01T15:02:00.000Z",
  finishedAt: null,
  failure: null,
  warnings: [],
  usage: { calls: 3, inputTokens: 9000, outputTokens: 4000, cacheReadTokens: 0, cacheWriteTokens: 0 },
};

const COPYING: QuestionJob = {
  ...WRITING,
  status: "waiting",
  step: "review",
  waitingFor: "copies",
  materialKind: "questions",
  count: null,
  photoCount: 1,
  steps: [
    { key: "read", label: "Read your photos", state: "done", done: null, total: null },
    { key: "review", label: "You check the questions", state: "waiting", done: null, total: null },
    { key: "file", label: "Add the set", state: "todo", done: null, total: null },
  ],
};

function copy(id: string, answerFrom: "photo" | "suggested"): QuestionCopies["questions"][number] {
  return {
    id,
    photo: 1,
    answerFrom,
    explanationsFrom: "photo",
    question: {
      id,
      type: "single",
      topic: "Breathing",
      cj: "Take action",
      need: null,
      difficulty: null,
      stem: "Breathing is harder when lying flat.",
      ask: "What comes first?",
      rationale: "Fluid spreads when flat.",
      takeaway: "Sit up first.",
      body: {
        options: [
          { t: "Sit the client up", ok: true, why: "Sitting up eases the breathing." },
          { t: "Dim the lights", ok: false, why: "Dim lights do not help." },
        ],
      },
      table: null,
      images: [],
      terms: [],
      source: null,
      twinOf: null,
    },
    file: {},
  };
}

const COPIES: QuestionCopies = { title: "Quiz 3", photoCount: 1, questions: [copy("A01", "photo"), copy("A02", "suggested")], unreadable: [] };

async function openJob(page: Page, job: QuestionJob): Promise<void> {
  await page.route(`**/api/question-jobs/${JOB_ID}`, (route) => route.fulfill({ json: job }));
  await page.route(`**/api/question-jobs/${JOB_ID}/copies`, (route) => route.fulfill({ json: COPIES }));
  await signIn(page);
  await page.goto(`/import/make/${JOB_ID}`);
}

test("a set being written shows how far it is as a bar, in no result's color", async ({ page }) => {
  await openJob(page, WRITING);
  await expect(page.getByText("12 of 30 written")).toBeVisible();
  const bar = page.getByRole("progressbar", { name: "Done" });
  await expect(bar).toBeVisible();
  const [track, fill] = [await bar.boundingBox(), await bar.locator("span").boundingBox()];
  expect(fill?.height).toBeGreaterThanOrEqual(4);
  // 12 of 30 is 40 percent.
  expect((fill?.width ?? 0) / (track?.width ?? 1)).toBeCloseTo(0.4, 1);
  const color = await bar.locator("span").evaluate((span) => getComputedStyle(span).backgroundColor);
  expect(await painted(page, ["--correct-mark", "--partial-mark", "--wrong-mark"])).not.toContain(color);
});

test("a question whose answer the photo does not mark says so in plain small text", async ({ page }) => {
  await openJob(page, COPYING);
  const suggested = page.getByText("No answer in the photo");
  await expect(suggested).toBeVisible();
  const [suggestedLook, stemSize] = [
    await suggested.evaluate((line) => ({ fill: getComputedStyle(line).backgroundColor, color: getComputedStyle(line).color, size: parseFloat(getComputedStyle(line).fontSize) })),
    await page.getByText("Breathing is harder").first().evaluate((stem) => parseFloat(getComputedStyle(stem).fontSize)),
  ];
  expect(suggestedLook.fill).toBe("rgba(0, 0, 0, 0)");
  expect(suggestedLook.size).toBeLessThanOrEqual(stemSize);
  expect(await painted(page, ["--partial", "--partial-mark", "--on-partial"])).not.toContain(suggestedLook.color);
});

/** The colors as the browser resolves them, to compare with a painted element. */
function painted(page: Page, tokens: string[]): Promise<string[]> {
  return page.evaluate((names) => {
    const probe = document.createElement("i");
    document.body.append(probe);
    const colors = names.map((name) => {
      probe.style.color = `var(${name})`;
      return getComputedStyle(probe).color;
    });
    probe.remove();
    return colors;
  }, tokens);
}
