import type { Page } from "@playwright/test";
import { openFolder } from "./course-page";
import { expect, test } from "./fixtures";
import { archiveCourses, FACE } from "./hotspot-helpers";
import { signIn } from "./sign-in";

// Source: the owner's choice to keep the explanation's column free from the start, so a question and
// the answer just picked stay where they are when it is checked, and its explanation is there to read.

const LONG_STEM =
  "A practice client who came in this morning with swollen ankles now says that lying flat makes breathing harder, and asks for a second pillow before the lights go out for the night.";

/** A question of every format, worded long enough to wrap, with a reason on each part and a wrong answer to give. */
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
    answer: (page) => page.getByRole("radio", { name: /Offer a warm drink/ }).click(),
  },
  {
    raw: {
      type: "priority",
      options: [
        { t: "Offer a warm drink and come back within the hour to ask again how the breathing feels", why: "Waiting leaves the breathing as it is, and an hour is a long time." },
        { t: "Raise the head of the bed until the client says that the breathing is easier again", ok: true, why: "Sitting up eases the work of breathing." },
        { t: "Turn the lights out now, since a night of rest is what the swollen ankles need most", why: "Rest alone does not help while the client lies flat." },
      ],
    },
    answer: (page) => page.getByRole("radio", { name: /Offer a warm drink/ }).click(),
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
    // The first step ends last, wherever the shuffle put it.
    answer: async (page) => {
      const first = page.locator(".order-row").filter({ hasText: "Raise the head" }).getByRole("button", { name: "Move down" });
      while (await first.isEnabled()) await first.click();
    },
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
      type: "matrixmulti",
      columns: ["Heart failure", "Asthma", "Pneumonia"],
      rows: [
        { t: "Ankles that swell over the day", ans: ["Heart failure"], why: "Fluid settles low when the heart falls behind." },
        { t: "Breathing that gets harder when lying flat", ans: ["Heart failure"], why: "Fluid spreads when flat." },
      ],
    },
    answer: async (page) => {
      for (const box of await page.getByRole("checkbox", { name: "Asthma", exact: true }).all()) await box.click();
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
  {
    raw: {
      type: "hotspot",
      picture: { svg: FACE, alt: "Line drawing of a face, front view" },
      spots: [{ label: "Center of the forehead", areas: [{ shape: "ellipse", x: 0.5, y: 0.3, rx: 0.16, ry: 0.07 }], why: "The scan starts there." }],
    },
    answer: (page) => page.locator(".hotspot-stage").click({ position: { x: 220, y: 250 } }),
  },
];

/** What each fixture has to answer with, a table's row words included, and its notes under Answers. */
const COUNTS: Record<string, { answers: number; notes: number }> = {
  single: { answers: 3, notes: 3 },
  priority: { answers: 3, notes: 3 },
  sata: { answers: 3, notes: 3 },
  highlight: { answers: 3, notes: 3 },
  order: { answers: 3, notes: 3 },
  match: { answers: 2, notes: 2 },
  matrix: { answers: 6, notes: 2 },
  matrixmulti: { answers: 8, notes: 2 },
  cloze: { answers: 2, notes: 2 },
  hotspot: { answers: 2, notes: 1 },
};

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where the question's words and everything it can be answered with sit on screen. */
async function places(page: Page): Promise<{ words: Box[]; answers: Box[] }> {
  const boxes = (selector: string) =>
    page.locator(selector).evaluateAll((parts) =>
      parts.map((part) => {
        const { x, y, width, height } = part.getBoundingClientRect();
        return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
      }),
    );
  const found = {
    words: await boxes(".runner-stem, .runner-ask"),
    answers: await boxes(".choice, .passage-segment, .order-row, .picker, .matrix-label, .matrix-choice, .hotspot-stage, .hotspot-mark"),
  };
  // Two empty lists are equal too, and would pass for answers that stayed.
  expect(found.answers.length, "the answers found").toBeGreaterThan(0);
  return found;
}

async function open(page: Page, questions: Record<string, unknown>[]): Promise<void> {
  const full = questions.map((question, index) => ({
    id: `Q${String(index + 1)}`,
    type: "single",
    topic: "Breathing",
    cj: "Take action",
    stem: LONG_STEM,
    ask: "What fits this client best while the breathing is harder than it was this morning?",
    options: [
      { t: "Sit the client up", ok: true, why: "Sitting up eases the breathing." },
      { t: "Dim the lights", why: "Dim lights do not help the breathing." },
      { t: "Offer a drink", why: "A drink does not help the breathing." },
    ],
    rationale: "Fluid spreads through the lungs when the client lies flat.",
    takeaway: "Sit up first.",
    terms: [],
    ...question,
  }));
  const code = `P${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
  const response = await page.request.post("/api/imports", {
    data: {
      source: JSON.stringify({ title: "Still practice", desc: "Invented practice set.", terms: {}, questions: full }),
      folderName: "Week 1",
      newCourse: { code, title: `${code} places`, semesterNumber: 1 },
    },
  });
  expect(response.status()).toBe(201);
  const { courseId } = (await response.json()) as { courseId: string };
  await page.goto(`/course/${courseId}`);
  await openFolder(page, "Week 1");
  await page.getByRole("link", { name: "Still practice" }).click();
  await expect(page.getByText(`1 of ${String(questions.length)}`, { exact: true })).toBeVisible();
}

async function toTheEnd(page: Page): Promise<void> {
  await page.locator(".runner-scroll").evaluate((scroller) => {
    scroller.scrollTo(0, scroller.scrollHeight);
  });
}

test.describe("the question's place around a check", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test.afterEach(async ({ page }) => {
    await archiveCourses(page);
  });

  // A phone has no column beside the question: the reasons open inside the answers there, so of the
  // answers only the first one's corner stays: in a table, the corner of its first row's words.
  test("a check moves neither the question nor its answers, in every format", async ({ page }, testInfo) => {
    const wide = testInfo.project.name === "desktop-chrome";
    await open(page, FORMATS.map(({ raw }) => raw));
    for (const [index, { raw, answer }] of FORMATS.entries()) {
      const type = String(raw.type);
      await expect(page.getByText(`${String(index + 1)} of ${String(FORMATS.length)}`, { exact: true })).toBeVisible();
      await answer(page);
      if (wide) await toTheEnd(page);
      const before = await places(page);
      expect(before.words).toHaveLength(2);
      expect(before.answers, type).toHaveLength(COUNTS[type]?.answers ?? Number.NaN);
      await page.getByRole("button", { name: "Check answer" }).click();
      await expect(page.getByRole("heading", { name: "Rationale" })).toBeVisible();
      await expect(page.locator(".feedback-label")).toHaveText(/^(Not|Partly) correct$/);
      const after = await places(page);
      expect(after.words, type).toEqual(before.words);
      if (wide) {
        expect(after.answers, type).toEqual(before.answers);
        const beside = page.getByRole("complementary", { name: "Explanation" });
        await expect(beside.getByRole("heading")).toHaveText(["Rationale", "Answers", "Key takeaway"]);
        await expect(beside.getByRole("listitem")).toHaveCount(COUNTS[type]?.notes ?? Number.NaN);
        await expect(page.locator(".runner-part .choice-reason")).toHaveCount(0);
      } else {
        const corner = ({ answers }: { answers: Box[] }) => [answers[0]?.x, answers[0]?.y];
        expect(corner(after), type).toEqual(corner(before));
      }
      await page.getByRole("button", { name: index === FORMATS.length - 1 ? "See results" : "Next question" }).click();
    }
  });

  test("a scroll bar that takes room moves nothing when a long explanation brings it", async ({ page: signedIn, browser, baseURL, viewport }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chrome", "phones draw their scroll bars over the page");
    // Playwright starts Chrome with its scroll bars hidden, so this window comes from one that shows them.
    const chrome = await browser.browserType().launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
    try {
      const page = await chrome.newPage({ ...(baseURL ? { baseURL } : {}), viewport, storageState: await signedIn.context().storageState() });
      await open(page, [{ stem: "", rationale: "Fluid spreads through the lungs when the client lies flat. ".repeat(60) }]);
      // Styling the bar makes Chrome give it room, as a Mac set to always show scroll bars does.
      await page.evaluate(() => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(".runner ::-webkit-scrollbar { width: 16px; }");
        document.adoptedStyleSheets.push(sheet);
      });
      await page.getByRole("radio", { name: /Dim the lights/ }).click();
      const before = await places(page);
      const check = await page.getByRole("button", { name: "Check answer" }).boundingBox();
      expect(Math.round(check?.x ?? Number.NaN)).toBe(before.answers[0]?.x);
      await page.getByRole("button", { name: "Check answer" }).click();
      await expect(page.getByRole("heading", { name: "Rationale" })).toBeVisible();
      const bar = await page.locator(".runner-scroll").evaluate((scroller) => (scroller as HTMLElement).offsetWidth - scroller.clientWidth);
      expect(bar).toBe(16);
      expect(await places(page)).toEqual(before);
    } finally {
      await chrome.close();
    }
  });

  test("a late answer to a long question has its explanation in sight", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chrome", "a phone has no column beside the question");
    await open(page, [{ stem: `${LONG_STEM} `.repeat(12) }]);
    await page.getByRole("radio", { name: /Offer a drink/ }).click();
    await toTheEnd(page);
    await expect(page.locator(".runner-stem")).not.toBeInViewport({ ratio: 0.5 });
    await page.getByRole("button", { name: "Check answer" }).click();
    const beside = page.getByRole("complementary", { name: "Explanation" });
    await expect(beside).toBeInViewport({ ratio: 1 });
  });

  test("a lost or refused answer says so by the button, however far the question is scrolled", async ({ page }) => {
    await open(page, [{ stem: `${LONG_STEM} `.repeat(12) }]);
    let reply: "lose" | "refuse" | "pass" = "lose";
    await page.route("**/api/attempts", async (route) => {
      if (reply === "lose") await route.abort("connectionreset");
      else if (reply === "refuse") await route.fulfill({ status: 422, json: { error: "invented", message: "Invented refusal." } });
      else await route.continue();
    });
    await page.getByRole("radio", { name: /Sit the client up/ }).click();
    await page.locator(".runner-scroll").evaluate((scroller) => {
      scroller.scrollTo(0, 0);
    });
    await expect(page.getByRole("radio", { name: /Offer a drink/ })).not.toBeInViewport();
    const before = await places(page);
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.getByText("No connection. Your answer is saved as soon as you are back online.")).toBeInViewport({ ratio: 1 });
    expect(await places(page)).toEqual(before);
    const line = await page.getByRole("status").filter({ hasText: "No connection" }).boundingBox();
    const button = await page.getByRole("button", { name: "Check answer" }).boundingBox();
    expect([line?.x, line?.width]).toEqual([button?.x, button?.width]);
    reply = "refuse";
    await expect(page.getByRole("alert")).toBeInViewport({ ratio: 1 });
    expect(await places(page)).toEqual(before);
    reply = "pass";
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.locator(".feedback-label")).toHaveText("Correct");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
});
