import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { archiveCourses, FACE, overflows, shot, tapAt } from "./hotspot-helpers";
import { ADMIN_EMAIL, ADMIN_PASSWORD, newAccount, signIn, STUDENT_EMAIL, type FakeAccount } from "./sign-in";

const ALT = "Line drawing of a face, front view";
const ONE_ASK = "Tap the place where the forehead thermometer goes first.";
const TWO_ASK = "Tap the two places where the temporal pulse can be felt.";
const FOREHEAD = "Center of the forehead";
const LEFT = "Temple, left of the picture";
const RIGHT = "Temple, right of the picture";

/** Where to tap, as parts of the picture's width and height. */
const AT = {
  forehead: [0.5, 0.3],
  cheek: [0.6, 0.62],
  leftTemple: [0.3, 0.4],
  rightTemple: [0.7, 0.4],
  chin: [0.5, 0.75],
} as const;

function source(title: string): string {
  return JSON.stringify({
    title,
    desc: "Invented practice set.",
    terms: {},
    questions: [
      {
        id: "Q1",
        type: "hotspot",
        topic: "Taking a temperature",
        stem: "The nurse takes an invented client's temperature with a forehead thermometer.",
        ask: ONE_ASK,
        picture: { svg: FACE, alt: ALT, credit: "Drawn for this test" },
        spots: [{ label: FOREHEAD, areas: [{ shape: "ellipse", x: 0.5, y: 0.3, rx: 0.16, ry: 0.07 }], why: "The scan starts flat on the middle of the forehead." }],
        rationale: "The reading comes from the artery under the forehead skin.",
        takeaway: "Forehead thermometer: middle of the forehead first.",
        terms: [],
      },
      {
        id: "Q2",
        type: "hotspot",
        topic: "Pulses of the head",
        stem: "The nurse checks the pulses of an invented client's head.",
        ask: TWO_ASK,
        picture: { svg: FACE, alt: ALT },
        spots: [
          { label: LEFT, areas: [{ shape: "ellipse", x: 0.3, y: 0.4, rx: 0.06, ry: 0.06 }], why: "The temporal artery runs over the temple." },
          { label: RIGHT, areas: [{ shape: "rect", x: 0.64, y: 0.34, w: 0.12, h: 0.12 }], why: "The same artery on the other side." },
        ],
        rationale: "The temporal pulse is felt in front of each ear.",
        takeaway: "Two temples, two temporal pulses.",
        terms: [],
      },
    ],
  });
}

function courseCode(): string {
  return `H${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
}

interface Imported {
  courseId: string;
  folderId: string;
  setId: string;
}

async function importSet(page: Page, title: string): Promise<Imported> {
  const response = await page.request.post("/api/imports", {
    data: { source: source(title), folderName: "Week 1", newCourse: { code: courseCode(), title: "Invented hot spot course", semesterNumber: 1 } },
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as Imported;
}

async function openSet(page: Page, imported: Imported, title: string): Promise<void> {
  await page.goto(`/course/${imported.courseId}/folder/${imported.folderId}`);
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("button", { name: "Close" })).toBeVisible();
}

/** The picture to mark, or after checking, the picture with the result on it. */
function picture(scope: Page | Locator): Locator {
  return scope.locator(".hotspot-stage").first();
}


/** Each mark's center on the picture, as parts of its width and height. */
async function markPoints(stage: Locator): Promise<[number, number][]> {
  return stage.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return [...element.querySelectorAll(".hotspot-mark")].map((mark) => {
      const at = mark.getBoundingClientRect();
      return [(at.left + at.width / 2 - box.left) / box.width, (at.top + at.height / 2 - box.top) / box.height] as [number, number];
    });
  });
}




test.describe("hot spot questions", () => {
  test.afterEach(async ({ page }) => {
    await archiveCourses(page);
  });

  test("one place: a tap places and moves the mark, and Check answer shows the right area", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    const touch = testInfo.project.name === "iphone-safari";
    await signIn(page);
    const title = "Invented forehead set";
    const imported = await importSet(page, title);
    await openSet(page, imported, title);
    await expect(page.locator(".runner-format")).toHaveText("Hot spot");
    await expect(page.getByText(ONE_ASK)).toBeVisible();
    await expect(page.getByText("Drawn for this test")).toBeVisible();
    await expect(page.getByText("Tap the picture to place your mark.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Check answer" })).toBeDisabled();
    // The picture keeps its own size: 400 wide where the column has room, never wider than the column.
    const stage = picture(page);
    const width = (await stage.boundingBox())?.width ?? 0;
    expect(width).toBeLessThanOrEqual(400.5);
    expect(width).toBeGreaterThan(touch ? 300 : 399);
    expect(await overflows(page)).toBe(false);

    await tapAt(page, stage, AT.forehead, touch);
    await expect(page.getByText("Mark placed. Tap to move it.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Check answer" })).toBeEnabled();
    // Another tap moves the one mark.
    await tapAt(page, stage, AT.cheek, touch);
    const marks = await markPoints(stage);
    expect(marks).toHaveLength(1);
    expect(marks[0]?.[0]).toBeCloseTo(AT.cheek[0], 2);
    expect(marks[0]?.[1]).toBeCloseTo(AT.cheek[1], 2);
    await shot(page, testInfo, "one-answering");

    const sent = page.waitForRequest((request) => request.method() === "POST" && request.url().includes("/api/attempts"));
    await page.getByRole("button", { name: "Check answer" }).click();
    const body = (await sent).postDataJSON() as { response: { type: string; marks: number[][] } };
    expect(body.response.type).toBe("hotspot");
    expect(body.response.marks).toHaveLength(1);
    expect(body.response.marks[0]?.[0]).toBeCloseTo(AT.cheek[0], 2);
    expect(body.response.marks[0]?.[1]).toBeCloseTo(AT.cheek[1], 2);
    await expect(page.getByRole("status")).toContainText("Not correct");
    await expect(page.locator(".hotspot-mark-wrong")).toHaveCount(1);
    await expect(page.locator(".hotspot-area-missed")).toHaveCount(1);
    await expect(page.locator(".hotspot-legend")).toContainText("Your mark");
    await expect(page.locator(".hotspot-legend")).toContainText("The right place");
    const note = page.locator(".hotspot-notes .segment-note-missed");
    await expect(note).toContainText(FOREHEAD);
    await expect(note).toContainText("Missed");
    await expect(note).toContainText("The scan starts flat on the middle of the forehead.");
    await expect(page.getByRole("button", { name: "Zoom in" })).toHaveCount(0);
    expect(await overflows(page)).toBe(false);
    await shot(page, testInfo, "one-revealed");
  });

  test("several places: a point for each place found, with marks picked up and cleared", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    const touch = testInfo.project.name === "iphone-safari";
    await signIn(page);
    const title = "Invented temples set";
    const imported = await importSet(page, title);
    await openSet(page, imported, title);
    await tapAt(page, picture(page), AT.forehead, touch);
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.getByRole("status")).toContainText("Correct");
    await page.getByRole("button", { name: "Next question" }).click();

    await expect(page.getByText(TWO_ASK)).toBeVisible();
    const stage = picture(page);
    await expect(page.getByText("Tap the picture to place 2 marks.")).toBeVisible();
    await tapAt(page, stage, AT.chin, touch);
    await expect(page.getByText("1 of 2 marks placed")).toBeVisible();
    await expect(page.getByRole("button", { name: "Check answer" })).toBeDisabled();
    await tapAt(page, stage, AT.leftTemple, touch);
    await expect(page.getByText("2 of 2 marks placed. Tap a mark to pick it up.")).toBeVisible();
    await expect(page.locator(".hotspot-mark-number")).toHaveText(["1", "2"]);
    // Every place has a mark: a tap elsewhere changes nothing.
    await tapAt(page, stage, AT.forehead, touch);
    expect(await markPoints(stage)).toHaveLength(2);
    // A tap on a mark picks it up again; the next tap puts it down.
    await tapAt(page, stage, AT.chin, touch);
    await expect(page.getByText("1 of 2 marks placed")).toBeVisible();
    await tapAt(page, stage, AT.cheek, touch);
    await page.getByRole("button", { name: "Clear marks" }).click();
    await expect(page.getByText("Tap the picture to place 2 marks.")).toBeVisible();
    await tapAt(page, stage, AT.leftTemple, touch);
    await tapAt(page, stage, AT.chin, touch);
    await shot(page, testInfo, "two-answering");

    await page.getByRole("button", { name: "Check answer" }).click();
    const status = page.getByRole("status");
    await expect(status).toContainText("Partly correct");
    await expect(status).toContainText("1 of 2 points");
    await expect(page.locator(".hotspot-mark-right")).toHaveCount(1);
    await expect(page.locator(".hotspot-mark-wrong")).toHaveCount(1);
    await expect(page.locator(".hotspot-area-found")).toHaveCount(1);
    await expect(page.locator(".hotspot-area-missed")).toHaveCount(1);
    const legend = page.locator(".hotspot-legend");
    await expect(legend).toContainText("Your mark, right");
    await expect(legend).toContainText("Your mark, not right");
    await expect(legend).toContainText("A right place you missed");
    const notes = page.locator(".hotspot-notes > li");
    await expect(notes).toHaveCount(3);
    await expect(notes.nth(0)).toContainText(`${LEFT}Mark 1 - Correct`);
    await expect(notes.nth(1)).toContainText("Mark 2Not on a right place");
    await expect(notes.nth(2)).toContainText(`${RIGHT}Missed`);
    expect(await overflows(page)).toBe(false);
    await shot(page, testInfo, "two-revealed");

    // The question waits in Review, and asked again there it can be answered fully right.
    await page.goto(`/course/${imported.courseId}/review`);
    const row = page.getByRole("button", { name: /Pulses of the head/ });
    await expect(row).toContainText("Hot spot");
    await expect(row).toContainText("Partly right");
    await row.click();
    await expect(page.locator(".runner-format")).toHaveText("Hot spot");
    await tapAt(page, picture(page), AT.rightTemple, touch);
    await tapAt(page, picture(page), AT.leftTemple, touch);
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.getByRole("status")).toContainText("Correct");
    await expect(page.getByRole("status")).toContainText("2 of 2 points");
    await expect(page.locator(".hotspot-area-found")).toHaveCount(2);
  });

  test("Zoom in: a larger picture to pan and mark, with marks that keep their size", async ({ page }, testInfo) => {
    const touch = testInfo.project.name === "iphone-safari";
    await signIn(page);
    const title = "Invented zoom set";
    const imported = await importSet(page, title);
    await openSet(page, imported, title);
    await page.getByRole("button", { name: "Zoom in" }).click();
    const viewer = page.getByRole("dialog", { name: ALT });
    await expect(viewer).toBeVisible();
    await expect(viewer.getByRole("heading", { name: "Place your mark" })).toBeVisible();
    const stage = picture(viewer);
    const before = (await stage.boundingBox())?.width ?? 0;
    await viewer.getByRole("button", { name: "Zoom in" }).click();
    await viewer.getByRole("button", { name: "Zoom in" }).click();
    await expect(viewer.getByText("225%")).toBeVisible();
    await expect.poll(async () => (await stage.boundingBox())?.width ?? 0).toBeCloseTo(before * 2.25, 0);
    // A drag moves the picture and places nothing. At this zoom the picture is taller than the
    // screen on every layout, so a drag down moves it all the way.
    const port = await viewer.locator(".hotspot-viewer-port").boundingBox();
    if (!port) throw new Error("no viewer");
    const startBox = await stage.boundingBox();
    await page.mouse.move(port.x + port.width / 2, port.y + port.height / 2);
    await page.mouse.down();
    await page.mouse.move(port.x + port.width / 2, port.y + port.height / 2 + 60, { steps: 6 });
    await page.mouse.up();
    const movedBox = await stage.boundingBox();
    expect((movedBox?.y ?? 0) - (startBox?.y ?? 0)).toBeCloseTo(60, 0);
    await expect(stage.locator(".hotspot-mark")).toHaveCount(0);
    // The forehead is on screen at this zoom; a tap there places the mark exactly there.
    const box = await stage.boundingBox();
    if (!box) throw new Error("no picture");
    const point = { x: box.x + box.width * AT.forehead[0], y: box.y + box.height * AT.forehead[1] };
    if (touch) await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
    await expect(stage.locator(".hotspot-mark")).toHaveCount(1);
    const mark = await stage.locator(".hotspot-mark").boundingBox();
    expect(mark?.width).toBeCloseTo(28, 0);
    await expect(viewer.getByText("Mark placed. Tap to move it.")).toBeVisible();
    await shot(page, testInfo, "zoomed");
    await viewer.getByRole("button", { name: "Done" }).click();
    await expect(viewer).toBeHidden();
    const marks = await markPoints(picture(page));
    expect(marks).toHaveLength(1);
    expect(marks[0]?.[0]).toBeCloseTo(AT.forehead[0], 2);
    expect(marks[0]?.[1]).toBeCloseTo(AT.forehead[1], 2);
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.getByRole("status")).toContainText("Correct");
  });

  test("on a touch screen a pinch zooms the picture and not the page, a drag moves it, and a tap marks", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chrome", "two fingers at once need Chromium's touch input");
    const context = await browser.newContext({ viewport: { width: 412, height: 839 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
    const phone = await context.newPage();
    try {
      await signIn(phone);
      const title = "Invented pinch set";
      const imported = await importSet(phone, title);
      await openSet(phone, imported, title);
      const touch = await phone.context().newCDPSession(phone);
      const fingers = async (from: { x: number; y: number }[], to: { x: number; y: number }[]) => {
        const at = (points: { x: number; y: number }[]) => points.map((point, index) => ({ ...point, id: index + 1 }));
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(from) });
        for (let step = 1; step <= 8; step += 1) {
          const now = from.map((point, index) => ({ x: point.x + (((to[index]?.x ?? point.x) - point.x) * step) / 8, y: point.y + (((to[index]?.y ?? point.y) - point.y) * step) / 8 }));
          await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(now) });
          await phone.waitForTimeout(12);
        }
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      };
      const pageScale = () => phone.evaluate(() => window.visualViewport?.scale ?? 1);

      await phone.getByRole("button", { name: "Zoom in" }).click();
      const viewer = phone.getByRole("dialog", { name: ALT });
      const level = viewer.locator(".hotspot-zoom-level");
      await expect(level).toHaveText("100%");
      const port = await viewer.locator(".hotspot-viewer-port").boundingBox();
      if (!port) throw new Error("no viewer");
      const middle = { x: port.x + port.width / 2, y: port.y + port.height / 2 };
      // Two fingers spread to three times as far apart: the picture zooms to 300%, the page not at all.
      await fingers(
        [{ x: middle.x - 40, y: middle.y }, { x: middle.x + 40, y: middle.y }],
        [{ x: middle.x - 120, y: middle.y }, { x: middle.x + 120, y: middle.y }],
      );
      await expect(level).toHaveText("300%");
      expect(await pageScale()).toBe(1);
      await expect(viewer.locator(".hotspot-mark")).toHaveCount(0);
      // One finger drags the picture and places nothing.
      const stage = picture(viewer);
      const before = await stage.boundingBox();
      await fingers([{ x: middle.x, y: middle.y }], [{ x: middle.x, y: middle.y + 80 }]);
      const after = await stage.boundingBox();
      expect((after?.y ?? 0) - (before?.y ?? 0)).toBeCloseTo(80, 0);
      await expect(viewer.locator(".hotspot-mark")).toHaveCount(0);
      // A tap places the mark where the finger lands; a quick second tap moves it and zooms nothing.
      const box = await stage.boundingBox();
      if (!box) throw new Error("no picture");
      await phone.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.32);
      await phone.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.3);
      await expect(viewer.locator(".hotspot-mark")).toHaveCount(1);
      await expect(level).toHaveText("300%");
      expect(await pageScale()).toBe(1);
      await shot(phone, testInfo, "pinched");
      await viewer.getByRole("button", { name: "Done" }).click();
      const marks = await markPoints(picture(phone));
      expect(marks[0]?.[0]).toBeCloseTo(0.5, 2);
      expect(marks[0]?.[1]).toBeCloseTo(0.3, 2);
      // On the question itself a double tap moves the mark and never zooms the page.
      await tapAt(phone, picture(phone), AT.forehead, true);
      await tapAt(phone, picture(phone), AT.forehead, true);
      expect(await pageScale()).toBe(1);
      await phone.getByRole("button", { name: "Check answer" }).click();
      await expect(phone.getByRole("status")).toContainText("Correct");
    } finally {
      await archiveCourses(phone);
      await context.close();
    }
  });

  test("the keyboard moves the mark by 1%, by 5% with Shift, and Enter places it", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chrome", "a keyboard on the desktop");
    await signIn(page);
    const title = "Invented keyboard set";
    const imported = await importSet(page, title);
    await openSet(page, imported, title);
    const stage = page.getByRole("application", { name: new RegExp(`^${ALT}`) });
    await stage.focus();
    // From the middle of the picture: up 20% to the forehead, then 1% left and back.
    for (let step = 0; step < 4; step += 1) await page.keyboard.press("Shift+ArrowUp");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Mark 1, 50% across, 30% down")).toBeAttached();
    await expect(stage.locator(".hotspot-pointer")).toHaveCount(1);
    await page.keyboard.press("Enter");
    await expect(page.getByText("Mark 1 placed, 50% across, 30% down")).toBeAttached();
    await expect(page.getByText("Mark placed. Tap to move it.")).toBeVisible();
    const marks = await markPoints(stage);
    expect(marks[0]?.[0]).toBeCloseTo(0.5, 2);
    expect(marks[0]?.[1]).toBeCloseTo(0.3, 2);
    await page.keyboard.press("Tab");
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.getByRole("status")).toContainText("Correct");
  });

  test("an exam asks it with no verdict, and its result draws the marks and the areas", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    const touch = testInfo.project.name === "iphone-safari";
    await signIn(page);
    const imported = await importSet(page, "Invented exam set");
    await page.goto(`/course/${imported.courseId}`);
    await page.getByRole("link", { name: /^Exam/ }).click();
    await page.getByRole("checkbox", { name: /^Week 1 / }).check();
    await page.getByRole("button", { name: "Start exam" }).click();
    // An exam another test left running on the shared account ends first, as Start asks.
    const sheet = page.getByRole("dialog", { name: "Start a new exam?" });
    await expect(page.getByText("1 of 2", { exact: true }).or(sheet)).toBeVisible();
    if (await sheet.isVisible()) await sheet.getByRole("button", { name: "Start new exam" }).click();
    for (let step = 0; step < 2; step += 1) {
      await expect(page.getByText(`${String(step + 1)} of 2`, { exact: true })).toBeVisible();
      await expect(page.locator(".runner-format")).toHaveText("Hot spot");
      const stage = picture(page);
      if (await page.getByText(TWO_ASK).isVisible()) {
        await tapAt(page, stage, AT.leftTemple, touch);
        await tapAt(page, stage, AT.cheek, touch);
      } else {
        await tapAt(page, stage, AT.forehead, touch);
      }
      await expect(page.getByRole("status")).toHaveCount(0);
      await page.getByRole("button", { name: step === 0 ? "Submit and continue" : "Finish exam" }).click();
    }
    await expect(page.getByRole("heading", { name: "1 of 2 fully right" })).toBeVisible();
    const result = page.locator(".result-question").filter({ hasText: "Pulses of the head" });
    await expect(result).toContainText("Hot spot · 1 of 2");
    await result.locator("summary").click();
    await expect(result.locator(".hotspot-mark-right")).toHaveCount(1);
    await expect(result.locator(".hotspot-mark-wrong")).toHaveCount(1);
    await expect(result.locator(".hotspot-area-missed")).toHaveCount(1);
    await expect(result.locator(".hotspot-notes")).toContainText(`${RIGHT}Missed`);
    await result.locator(".hotspot-notes").scrollIntoViewIfNeeded();
    expect(await overflows(page)).toBe(false);
    await shot(page, testInfo, "exam-result");
  });
});

test.describe("the frozen view of a hot spot question", () => {
  let user: FakeAccount;

  test.beforeEach(async ({ browser, page }) => {
    user = await newAccount(browser, "hotspot");
    await signIn(page, user.email, user.password);
  });

  test.afterEach(async ({ browser }) => {
    const context = await browser.newContext();
    const admin = await context.newPage();
    await signIn(admin, ADMIN_EMAIL, ADMIN_PASSWORD);
    const list = (await (await admin.request.get("/api/admin/students")).json()) as { students: { id: string; email: string }[] };
    const sample = list.students.find((item) => item.email === STUDENT_EMAIL);
    expect((await admin.request.put("/api/admin/students/viewing", { data: { studentId: sample?.id } })).ok()).toBe(true);
    await context.close();
  });

  test("a mark can be tried on screen, and Check answer is refused with nothing saved", async ({ browser, page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chrome", "admin on the wide layout");
    const imported = await importSet(page, "Frozen hot spot set");
    const adminContext = await browser.newContext();
    const admin = await adminContext.newPage();
    await signIn(admin, ADMIN_EMAIL, ADMIN_PASSWORD);
    await admin.goto("/admin");
    await admin.getByRole("list", { name: "User accounts" }).getByRole("button", { name: new RegExp(user.email) }).click();
    await expect(admin.getByText(`Viewing ${user.email}`)).toBeVisible();
    const writes: string[] = [];
    admin.on("request", (request) => {
      if (request.method() !== "GET" && request.url().includes("/api/")) writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
    });
    await admin.goto(`/course/${imported.courseId}/practice/${imported.setId}?folder=${imported.folderId}`);
    await expect(admin.locator(".runner-format")).toHaveText("Hot spot");
    await tapAt(admin, picture(admin), AT.forehead, false);
    await expect(admin.getByText("Mark placed. Tap to move it.")).toBeVisible();
    await admin.getByRole("button", { name: "Check answer" }).click();
    await expect(admin.getByRole("status").getByText(`This is a frozen view of ${user.email}. Nothing here can be changed.`)).toBeVisible();
    await shot(admin, testInfo, "frozen");
    expect(writes).toEqual([]);
    const sitting = await page.request.get(`/api/practice-sets/${imported.setId}`);
    const body = (await sitting.json()) as { sitting: { answeredQuestionIds: string[] } | null };
    expect(body.sitting === null || body.sitting.answeredQuestionIds.length === 0).toBe(true);
    await adminContext.close();
  });
});
