import type { Locator, Page, Request } from "@playwright/test";
import { openFolder } from "./course-page";
import { expect, test } from "./fixtures";
import { signIn } from "./sign-in";

const RIGHT = "The useful action";
const WRONG = "A distractor";
const OTHER = "Another distractor";

function single(id: string, topic: string): Record<string, unknown> {
  return {
    id,
    type: "single",
    topic,
    cj: "Take action",
    stem: `Invented stem for ${topic}.`,
    ask: "Which action comes first?",
    options: [
      { t: RIGHT, ok: true, why: "It addresses the finding." },
      { t: WRONG, why: "It does not change the finding." },
      { t: OTHER, why: "It does not change the finding either." },
    ],
    rationale: "The useful action matches the finding.",
    takeaway: "Match the action to the finding.",
    terms: [],
  };
}

/** A new course with one set in Week 1, imported through the API as from the Import screen. */
async function importSet(page: Page, title: string, questions: Record<string, unknown>[]): Promise<string> {
  const code = `K${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
  const response = await page.request.post("/api/imports", {
    data: {
      source: JSON.stringify({ title, desc: "Invented practice set.", terms: {}, questions }),
      folderName: "Week 1",
      newCourse: { code, title: `${code} checking`, semesterNumber: 1 },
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
      if (course.archivedAt !== null) continue;
      await page.request.patch(`/api/courses/${course.id}`, { data: { archived: true } });
    }
  }
}

/** The choice with this text. By its text, not its name: once checked, the name also carries the mark and the reason. */
function choice(page: Page, text: string): Locator {
  return page.locator(".choice").filter({ has: page.locator(".choice-text", { hasText: new RegExp(`^${text}$`) }) });
}

function strikeControl(page: Page, text: string): Locator {
  return page.locator(".choice-row").filter({ has: choice(page, text) }).getByRole("button", { name: /^Strike out [A-Z]$/ });
}

/** Every answer posted while the test runs. */
function postedAnswers(page: Page): string[] {
  const bodies: string[] = [];
  page.on("request", (request: Request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/attempts") bodies.push(request.postData() ?? "");
  });
  return bodies;
}

test.describe("a practice answer being checked", () => {
  test.afterEach(async ({ page }) => {
    await archiveCourses(page);
  });

  test("stays as it was sent while its score is on its way, so the score is shown over the answer the server saved", async ({ page }) => {
    await signIn(page);
    const posted = postedAnswers(page);
    const courseId = await importSet(page, "Checking practice", [single("Q1", "Checking topic 1"), single("Q2", "Checking topic 2")]);
    await page.goto(`/course/${courseId}`);
    await openFolder(page, "Week 1");
    await page.getByRole("link", { name: "Checking practice" }).click();
    await expect(page.getByText("1 of 2", { exact: true })).toBeVisible();

    // The first try is lost on the way, and the retry is held: a slow connection, for as long as the test needs.
    let tries = 0;
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/attempts", async (route) => {
      tries += 1;
      if (tries === 1) {
        await route.abort("connectionreset");
        return;
      }
      await held;
      await route.continue();
    });

    await choice(page, WRONG).click();
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.getByText("No connection. Your answer is saved as soon as you are back online.")).toBeVisible();
    await expect.poll(() => tries).toBe(2);

    // Nothing about the answer changes while its score is on its way: not the pick, not a strike, not the guess box.
    await choice(page, RIGHT).click();
    await expect(choice(page, WRONG)).toHaveAttribute("aria-checked", "true");
    await expect(choice(page, RIGHT)).toHaveAttribute("aria-checked", "false");
    await strikeControl(page, WRONG).click();
    await strikeControl(page, OTHER).click();
    await expect(page.locator(".choice-row-struck")).toHaveCount(0);
    await expect(choice(page, WRONG)).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("checkbox", { name: /I'm guessing/ })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Check answer" })).toBeDisabled();

    // The reply lands: the server's score for the wrong choice, over the wrong choice.
    release();
    await expect(page.locator(".feedback-label")).toHaveText("Not correct");
    await expect(page.getByText("No connection.", { exact: false })).toBeHidden();
    await expect(choice(page, WRONG)).toHaveClass(/choice-wrong/);
    await expect(choice(page, RIGHT)).toHaveClass(/choice-missed/);
    await expect(page.getByRole("checkbox", { name: /I'm guessing/ })).toHaveCount(0);

    // One answer, sent twice with the same id, never the pick tapped during the wait.
    expect(posted).toHaveLength(2);
    expect(posted[1]).toBe(posted[0]);
    await page.unroute("**/api/attempts");

    // The next question is open again and takes an answer as before.
    await page.getByRole("button", { name: "Next question" }).click();
    await expect(page.getByText("2 of 2", { exact: true })).toBeVisible();
    await choice(page, WRONG).click();
    await choice(page, RIGHT).click();
    await expect(choice(page, RIGHT)).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.locator(".feedback-label")).toHaveText("Correct");
    await expect(choice(page, RIGHT)).toHaveClass(/choice-correct/);
    await page.getByRole("button", { name: "See results" }).click();
    await expect(page.getByRole("heading", { name: "1 of 2 fully right" })).toBeVisible();
    expect(posted).toHaveLength(3);
  });
});

const LONG_STEM =
  "A practice client who came in this morning with swollen ankles now says that lying flat makes breathing harder, and asks for a second pillow before the lights go out for the night.";

/** One question of every format with rows to press, worded long enough to wrap, a reason on each part and a wrong answer to give. */
const FORMATS: { raw: Record<string, unknown>; answer: (page: Page) => Promise<void> }[] = [
  {
    raw: {
      type: "single",
      options: [
        { t: "Offer a warm drink and come back within the hour to ask again how the breathing feels", why: "Waiting leaves the breathing as it is, and an hour is a long time." },
        { t: "Raise the head of the bed until the client says that the breathing is easier again", ok: true, why: "Sitting up eases the work of breathing." },
        { t: "Turn the lights out now, since a night of rest is what the swollen ankles need most", why: "Rest alone does not help while the client lies flat." },
      ],
    },
    answer: (page) => page.getByRole("radio").last().click(),
  },
  {
    raw: {
      type: "sata",
      options: [
        { t: "Raise the head of the bed until the client says that the breathing is easier again", ok: true, why: "Sitting up eases the work of breathing." },
        { t: "Measure the oxygen level and the breathing rate before the next round of medicines", ok: true, why: "Both show how hard the breathing is." },
        { t: "Turn the lights out now, since a night of rest is what the swollen ankles need most", why: "Rest alone does not help while the client lies flat." },
      ],
    },
    answer: (page) => page.getByRole("checkbox", { name: /Turn the lights out/ }).click(),
  },
  {
    raw: {
      type: "highlight",
      segments: [
        { t: "The client asks for a second pillow before the lights go out,", ok: true, why: "Needing pillows is a finding." },
        { t: "has eaten most of the evening meal and enjoyed it,", why: "Appetite is as usual." },
        { t: "and breathes faster when lying flat than when sitting in the chair.", ok: true, why: "So is faster breathing." },
      ],
    },
    answer: (page) => page.locator(".passage-segment").nth(1).click(),
  },
  {
    raw: {
      type: "order",
      items: [
        { t: "Raise the head of the bed until the client says that the breathing is easier again", why: "The quickest help comes first." },
        { t: "Measure the oxygen level", why: "Then see how much it helped." },
        { t: "Call the provider with both of the readings", why: "The call needs the readings." },
      ],
    },
    answer: (page) => page.getByRole("button", { name: "Move down" }).first().click(),
  },
  {
    raw: {
      type: "match",
      pairs: [
        { l: "Swollen ankles", r: "Fluid held in the legs", why: "Fluid settles low." },
        { l: "Harder breathing when lying flat", r: "Fluid held in the lungs", why: "Fluid spreads when flat." },
      ],
      extra: [{ r: "A fever", why: "Nothing here is hot." }],
    },
    answer: async (page) => {
      for (const picker of await page.locator(".picker-select").all()) await picker.selectOption("A fever");
    },
  },
  {
    raw: {
      type: "matrix",
      columns: ["Indicated", "Not indicated"],
      rows: [
        { t: "Weigh the client at the same time each morning", ans: "Not indicated", why: "Invented: the weight is known, so it can wait for another day." },
        { t: "Keep the client flat for the night", ans: "Not indicated", why: "Flat makes the breathing harder." },
      ],
    },
    answer: async (page) => {
      for (const row of await page.getByRole("radiogroup").all()) await row.getByRole("radio").first().click();
    },
  },
  {
    raw: {
      type: "cloze",
      cloze: {
        text: "Sit the client {0} for the night, then weigh the client each {1} before breakfast and write the weight down.",
        blanks: [
          { opts: ["flat", "upright, with two pillows"], ans: 1, why: "Upright eases the breathing." },
          { opts: ["evening", "morning"], ans: 1, why: "Morning weights compare best." },
        ],
      },
    },
    answer: async (page) => {
      await page.getByLabel("Blank 1").selectOption("flat");
      await page.getByLabel("Blank 2").selectOption("evening");
    },
  },
];

/** Where the question and everything it can be answered with sit on screen: left, top, width and height. */
async function places(page: Page): Promise<number[][]> {
  return page
    .locator(".runner-stem, .runner-ask, .choice, .passage-segment, .order-row, .picker, .matrix-choice")
    .evaluateAll((parts) =>
      parts.map((part) => {
        const box = part.getBoundingClientRect();
        return [box.x, box.y, box.width, box.height].map(Math.round);
      }),
    );
}

test.describe("the question's place around a check", () => {
  test.afterEach(async ({ page }) => {
    await archiveCourses(page);
  });

  // Source: the owner's choice to keep the explanation's column free from the start, so the question
  // and the answer just picked are where they were. A narrow screen has no such column: there the
  // reasons open between the answers, and the question and the first answer stay.
  test("a check moves neither the question nor its answers, in every format", async ({ page }, testInfo) => {
    const wide = testInfo.project.name === "desktop-chrome";
    await signIn(page);
    const questions = FORMATS.map(({ raw }, index) => ({
      id: `Q${String(index + 1)}`,
      topic: "Breathing",
      cj: "Take action",
      stem: LONG_STEM,
      ask: "What fits this client best while the breathing is harder than it was this morning?",
      rationale: "Fluid spreads through the lungs when the client lies flat.",
      takeaway: "Sit up first.",
      terms: [],
      ...raw,
    }));
    const courseId = await importSet(page, "Still practice", questions);
    await page.goto(`/course/${courseId}`);
    await openFolder(page, "Week 1");
    await page.getByRole("link", { name: "Still practice" }).click();
    for (const [index, { raw, answer }] of FORMATS.entries()) {
      await expect(page.getByText(`${String(index + 1)} of ${String(FORMATS.length)}`, { exact: true })).toBeVisible();
      await answer(page);
      if (wide) await page.locator(".runner-scroll").evaluate((scroller) => { scroller.scrollTo(0, scroller.scrollHeight); });
      const before = await places(page);
      expect(before.length).toBeGreaterThan(3);
      await page.getByRole("button", { name: "Check answer" }).click();
      await expect(page.getByRole("heading", { name: "Rationale" })).toBeVisible();
      const kept = wide ? before.length : 2;
      expect((await places(page)).slice(0, kept), String(raw.type)).toEqual(before.slice(0, kept));
      if (wide) {
        const beside = page.getByRole("complementary", { name: "Explanation" });
        await expect(beside.getByRole("heading")).toHaveText(["Rationale", "Answers", "Key takeaway"]);
        await expect(beside.getByRole("listitem")).toHaveCount(raw.type === "match" || raw.type === "matrix" || raw.type === "cloze" ? 2 : 3);
        await expect(page.locator(".runner-part .choice-reason")).toHaveCount(0);
      }
      await page.getByRole("button", { name: index === FORMATS.length - 1 ? "See results" : "Next question" }).click();
    }
  });
});
