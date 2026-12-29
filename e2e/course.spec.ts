import type { Browser, Page } from "@playwright/test";
import { expectFolderOpen, folderRow, folderRows, group, groupNames, onPhone, openFolder, pickFromMore } from "./course-page";
import { expect, test } from "./fixtures";
import { ADMIN_EMAIL, ADMIN_PASSWORD, signIn } from "./sign-in";

/** A set of single-answer questions; option 0 is right. */
function set(title: string, size: number): string {
  return JSON.stringify({
    title,
    desc: "Invented practice set.",
    terms: {},
    questions: Array.from({ length: size }, (_, index) => ({
      id: `Q${String(index + 1)}`,
      type: "single",
      topic: `${title} topic ${String(index + 1)}`,
      stem: `Invented stem ${String(index + 1)}.`,
      ask: "Which action comes first?",
      options: [
        { t: "The useful action", ok: true, why: "It addresses the finding." },
        { t: "A distractor", why: "It does not change the finding." },
        { t: "Another distractor", why: "It does not change the finding either." },
      ],
      rationale: "The useful action matches the finding.",
      takeaway: "Match the action to the finding.",
      terms: [],
    })),
  });
}

interface Detail {
  code: string;
  title: string;
  folders: { id: string; name: string; examPageId: string | null; sets: { id: string; title: string; questionIds: string[] }[] }[];
}

interface Course {
  id: string;
  code: string;
  /** Folder ids by name. */
  folders: Record<string, string>;
}

// What a phone's browser shows between its bars. Seven weeks are taller than that, so the page
// scrolls. They all fit in `TALL_PHONE`.
const PHONE = { width: 390, height: 660 };
const TALL_PHONE = { width: 390, height: 844 };

/**
 * Seven weeks, as she has them today: she finished Weeks 1 and 2, is partway through Week 3, and
 * has not started Weeks 4 to 7. Imported into folders named after the weeks and answered through
 * the API, as the Import screen and the runner would.
 */
async function sevenWeekCourse(page: Page): Promise<Course> {
  const code = `F${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
  const plan: [string, string, number][] = [
    ["Week 1", "Week 1 - Set 1: Communication", 2],
    ["Week 2", "Week 2 - Set 1: Anxiety", 2],
    ["Week 3", "Week 3 - Set 1: Psychosis", 2],
    ["Week 3", "Week 3 - Set 2: Antipsychotics", 3],
    ["Week 4", "Week 4 - Set 1: Substance use", 2],
    ["Week 5", "Week 5 - Set 1: Personality", 2],
    ["Week 6", "Week 6 - Set 1: Adolescents", 2],
    ["Week 7", "Week 7 - Set 1: Crisis", 2],
  ];
  let courseId: string | undefined;
  for (const [week, title, size] of plan) {
    const imported = await page.request.post("/api/imports", {
      data: {
        source: set(title, size),
        folderName: week,
        ...(courseId === undefined ? { newCourse: { code, title: `${code} folders`, semesterNumber: 1 } } : { courseId }),
      },
    });
    expect(imported.status()).toBe(201);
    courseId = ((await imported.json()) as { courseId: string }).courseId;
  }
  if (courseId === undefined) throw new Error("no sets imported");

  const detail = await courseDetail(page, courseId);
  const ids = (title: string) => detail.folders.flatMap((folder) => folder.sets).find((one) => one.title === title)?.questionIds ?? [];
  const answered = [
    ...ids("Week 1 - Set 1: Communication"),
    ...ids("Week 2 - Set 1: Anxiety"),
    ...ids("Week 3 - Set 1: Psychosis"),
    ...ids("Week 3 - Set 2: Antipsychotics").slice(0, 1),
  ];
  for (const questionId of answered) {
    const saved = await page.request.post("/api/attempts", {
      data: { clientAttemptId: crypto.randomUUID(), questionId, response: { type: "single", choice: 0 }, guessed: false },
    });
    expect(saved.status()).toBe(201);
  }
  return { id: courseId, code, folders: Object.fromEntries(detail.folders.map((folder) => [folder.name, folder.id])) };
}

async function courseDetail(page: Page, courseId: string): Promise<Detail> {
  const response = await page.request.get(`/api/courses/${courseId}`);
  expect(response.status()).toBe(200);
  return (await response.json()) as Detail;
}

function folderIds(course: Course, names: string[]): string[] {
  return names.map((name) => {
    const id = course.folders[name];
    if (id === undefined) throw new Error(`no folder ${name}`);
    return id;
  });
}

function listRows(page: Page, list: string) {
  return page.getByRole("list", { name: list, exact: true }).getByRole("listitem");
}

function sheet(page: Page, title: string) {
  return page.getByRole("dialog", { name: title });
}

/** How much of a folder is answered: under its title, or on a phone in its row. */
async function expectAnswered(page: Page, name: string, amount: string): Promise<void> {
  if (onPhone(page)) await expect(folderRow(page, name)).toContainText(amount);
  else await expect(page.locator(".screen-lead")).toContainText(`${amount} answered`);
}

/** The amounts that must not change however a course is organized. */
async function counts(page: Page, courseId: string): Promise<{ sets: number; questions: number; answered: number; right: number }> {
  const response = await page.request.get(`/api/courses/${courseId}`);
  const body = (await response.json()) as { questionCount: number; answeredCount: number; fullyRightCount: number; folders: { sets: unknown[] }[] };
  return { sets: body.folders.flatMap((folder) => folder.sets).length, questions: body.questionCount, answered: body.answeredCount, right: body.fullyRightCount };
}

test.describe("course page", () => {
  test("day one: seven weeks are seven folders in today's order, each says how far she is, and opens to its sets", async ({ page }) => {
    await signIn(page);
    const course = await sevenWeekCourse(page);
    await page.goto(`/course/${course.id}`);

    await expect(page.getByRole("heading", { level: 1, name: `${course.code} folders` })).toBeVisible();
    await expect(groupNames(page)).toHaveText(["Folders"]);
    await expect(group(page, "Folders")).toContainText("7 of 17 answered");
    await expect(folderRows(page, "Folders")).toHaveText([
      "Week 12 of 2",
      "Week 22 of 2",
      "Week 33 of 5",
      "Week 40 of 2",
      "Week 50 of 2",
      "Week 60 of 2",
      "Week 70 of 2",
    ]);

    await openFolder(page, "Week 3");
    await expect(page).toHaveURL(new RegExp(`/course/${course.id}/folder/${course.folders["Week 3"] ?? ""}$`));
    await expectAnswered(page, "Week 3", "3 of 5");
    // On the phone, Home stays selected on the screens under a course.
    if (onPhone(page)) {
      await expect(page.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    }
    const sets = page.getByRole("list", { name: "Sets in Week 3" }).getByRole("link");
    await expect(sets).toHaveText([/^Week 3 - Set 1: Psychosis/, /^Week 3 - Set 2: Antipsychotics/]);
    await expect(sets.nth(1)).toContainText("1 of 3 answered");
    await expect(page.locator(".folder-bank")).toHaveCount(0);

    // A set opens from its folder, and closing it comes back here.
    await sets.first().click();
    await expect(page.getByText(/^1 of 2$/)).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await expectFolderOpen(page, "Week 3");
    await expect(sets.first()).toBeInViewport();
  });

  // Source: the approved layout. Folding is per group and keeps the group's count on screen; a phone
  // has one folder open at a time, and the row pressed does not move under the finger.
  test("a group folds to its heading, which keeps its count, and stays folded after a reload", async ({ page }) => {
    await signIn(page);
    const course = await sevenWeekCourse(page);
    await addExamPage(page, course.id, "Exam 1", folderIds(course, ["Week 1", "Week 2", "Week 3"]));
    await page.goto(`/course/${course.id}`);
    const fold = group(page, "Exam 1").getByRole("button", { name: /^Exam 1/ });
    await expect(folderRows(page, "Exam 1")).toHaveCount(3);

    await fold.click();
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    await expect(folderRows(page, "Exam 1")).toHaveCount(0);
    await expect(fold).toContainText("7 of 9 answered");
    await expect(folderRows(page, "On no page")).toHaveCount(4);

    await page.reload();
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    await fold.click();
    await expect(folderRows(page, "Exam 1")).toHaveCount(3);
  });

  // Source: on a phone one folder is open at a time, and the row she pressed does not move, also
  // where the page has too little to scroll to make up for the folder that closed.
  for (const { where, screen, from, press, opens, scroll } of [
    { where: "in the middle of the page", screen: PHONE, from: "Week 3", press: "Week 7", opens: true, scroll: "into view" },
    { where: "at the top of the page", screen: PHONE, from: "Week 1", press: "Week 2", opens: true, scroll: "none" },
    { where: "at the end of the page", screen: PHONE, from: "Week 7", press: "Week 7", opens: false, scroll: "to the end" },
    { where: "at the end of a page that fits once its folder closes", screen: "just too short", from: "Week 7", press: "Week 7", opens: false, scroll: "to the end" },
    { where: "on a page that fits", screen: TALL_PHONE, from: "Week 1", press: "Week 2", opens: true, scroll: "none" },
  ]) {
    test(`on a phone one folder is open at a time, and the row she taps stays where it is ${where}`, async ({ page }) => {
      await page.setViewportSize(typeof screen === "string" ? PHONE : screen);
      await signIn(page);
      const course = await sevenWeekCourse(page);
      await page.goto(`/course/${course.id}/folder/${course.folders[from] ?? ""}`);
      await expectFolderOpen(page, from);

      const main = page.getByRole("main");
      if (screen === "just too short") {
        // 40 pixels of scroll, less than the open folder's sets take.
        const over = await main.evaluate((element) => element.scrollHeight - element.clientHeight);
        await page.setViewportSize({ width: PHONE.width, height: PHONE.height + over - 40 });
        await expect.poll(() => main.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(40);
        expect((await page.locator(".folder-sets").boundingBox())?.height).toBeGreaterThan(41);
      }
      const row = folderRow(page, press);
      if (scroll === "into view") await row.scrollIntoViewIfNeeded();
      const room = await main.evaluate((element, toEnd) => {
        if (toEnd) element.scrollTop = element.scrollHeight;
        return { above: element.scrollTop, all: element.scrollHeight - element.clientHeight };
      }, scroll === "to the end");
      if (screen === TALL_PHONE) expect(room.all).toBe(0);
      else expect(room.all).toBeGreaterThan(0);
      if (scroll === "none") expect(room.above).toBe(0);

      await expect(row).toBeInViewport({ ratio: 1 });
      const before = await row.boundingBox();
      await row.click();
      await expect(row).toHaveAttribute("aria-expanded", String(opens));
      await expect(page.locator('.fold-head[aria-expanded="true"]')).toHaveCount(opens ? 1 : 0);
      await expect(folderRow(page, from)).toHaveAttribute("aria-expanded", "false");
      const after = await row.boundingBox();
      if (before === null || after === null) throw new Error("the row is not drawn");
      expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    });
  }

  // Source: a fold is kept, and only an address that names the folder opens its group again.
  test("on a phone a group folded over its open folder stays folded after a reload, and a link to the folder opens it", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await signIn(page);
    const course = await sevenWeekCourse(page);
    const link = `/course/${course.id}/folder/${course.folders["Week 3"] ?? ""}`;
    await page.goto(link);
    await expectFolderOpen(page, "Week 3");
    const fold = group(page, "Folders").getByRole("button", { name: /^Folders/ });
    await fold.click();
    await expect(page).toHaveURL(`/course/${course.id}`);
    await page.reload();
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    await expect(folderRows(page, "Folders")).toHaveCount(0);
    await page.goto(link);
    await expectFolderOpen(page, "Week 3");
  });

  // Source: an address a page had when it was a screen of its own lands on its group, in view.
  test("an old page address opens its group and brings it into view, however far down it is", async ({ page }) => {
    await signIn(page);
    const course = await sevenWeekCourse(page);
    // Low enough to need the scroll, and no lower than the outline needs to be there with room.
    await page.setViewportSize({ width: page.viewportSize()?.width ?? 0, height: onPhone(page) ? 500 : 600 });
    const names = ["Exam 1", "Exam 2", "Exam 3", "Exam 4", "Exam 5", "Exam 6"];
    let last = "";
    for (const [index, name] of names.entries()) last = await addExamPage(page, course.id, name, folderIds(course, [`Week ${String(index + 1)}`]));
    await page.goto(`/course/${course.id}/exam-page/${last}`);
    await expect(page).toHaveURL(`/course/${course.id}`);
    await expect(page.getByRole("complementary", { name: "Course outline" })).toHaveCount(onPhone(page) ? 0 : 1);
    await expect(group(page, "Exam 6").locator(".group-name")).toBeInViewport();
    await expect(folderRow(page, "Week 6")).toBeVisible();
    await expect(group(page, "Exam 1").locator(".group-name")).not.toBeInViewport();
  });

  test("a folder's More imports into it, renames it, changes its page and deletes it", async ({ page }) => {
    await signIn(page);
    const course = await sevenWeekCourse(page);
    await addExamPage(page, course.id, "Exam 1", folderIds(course, ["Week 3"]));
    const week3 = `/course/${course.id}/folder/${course.folders["Week 3"] ?? ""}`;
    await page.goto(week3);
    await expectFolderOpen(page, "Week 3");

    // Change page says where the folder is, and the red Delete folder is last, after a line.
    await page.getByRole("button", { name: "More for Week 3", exact: true }).click();
    const more = page.getByRole("menu", { name: "Week 3" });
    await expect(more.getByRole("menuitem")).toHaveText(["Import here", "Select sets", "Rename", /^Change page/, "Delete folder"]);
    await expect(more.getByRole("menuitem", { name: "Change page" })).toHaveAccessibleDescription("On Exam 1");
    await expect(more.locator("[role=separator] + [role=menuitem]").last()).toHaveText("Delete folder");
    await expect(more.getByRole("menuitem").last()).toHaveClass(/menu-row-destructive/);

    // Change page opens the Page sheet, and Delete folder the warning; each cancels without a change.
    await more.getByRole("menuitem", { name: "Change page" }).click();
    await expect(sheet(page, "Page").getByRole("radio", { name: /^Exam 1 / })).toBeChecked();
    await sheet(page, "Page").getByRole("button", { name: "Cancel" }).click();
    await pickFromMore(page, "Week 3", "Delete folder");
    await expect(sheet(page, "Delete Week 3?")).toContainText("You can undo this for 30 days.");
    await sheet(page, "Delete Week 3?").getByRole("button", { name: "Cancel" }).click();
    await expect(folderRows(page, "Exam 1")).toHaveText([/^Week 3/]);

    // A folder on no page says so.
    await page.goto(`/course/${course.id}/folder/${course.folders["Week 4"] ?? ""}`);
    await page.getByRole("button", { name: "More for Week 4", exact: true }).click();
    await expect(page.getByRole("menu", { name: "Week 4" }).getByRole("menuitem", { name: "Change page" })).toHaveAccessibleDescription("On no page");
    await page.keyboard.press("Escape");

    // Import here opens Import with this folder picked; with room it is also the folder's +.
    await page.goto(week3);
    if (onPhone(page)) await pickFromMore(page, "Week 3", "Import here");
    else await page.getByRole("link", { name: "Import here" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Import" })).toBeVisible();
    await expect(page.getByLabel("Course", { exact: true })).toHaveValue(course.id);
    await expect(page.getByLabel("Folder", { exact: true }).locator("option:checked")).toHaveText("Week 3");
  });

  test("an empty folder's card has Import here, which opens Import with it picked", async ({ page }) => {
    await signIn(page);
    const course = await sevenWeekCourse(page);
    const made = await page.request.post(`/api/courses/${course.id}/folders`, { data: { name: "Week 8" } });
    expect(made.status()).toBe(201);
    await page.goto(`/course/${course.id}/folder/${((await made.json()) as { id: string }).id}`);

    const card = page.locator(".folder-empty");
    await expect(card.getByText("No sets yet. Import a question file here, or move sets here from another folder.")).toBeVisible();
    await page.getByRole("button", { name: "More for Week 8" }).click();
    await expect(page.getByRole("menuitem", { name: "Select sets" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await card.getByRole("link", { name: "Import here" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Import" })).toBeVisible();
    await expect(page.getByLabel("Folder", { exact: true }).locator("option:checked")).toHaveText("Week 8");
  });

  test("she renames a folder, and its sets and progress stay with it", async ({ page }) => {
    await signIn(page);
    const course = await sevenWeekCourse(page);
    await page.goto(`/course/${course.id}/folder/${course.folders["Week 3"] ?? ""}`);

    await pickFromMore(page, "Week 3", "Rename");
    const rename = sheet(page, "Rename folder");
    await expect(rename.getByRole("textbox", { name: "Folder name" })).toHaveValue("Week 3");
    await expect(rename.getByRole("textbox", { name: "Folder name" })).toBeFocused();
    await rename.getByRole("textbox", { name: "Folder name" }).fill("  ");
    await rename.getByRole("button", { name: "Save" }).click();
    await expect(rename.getByRole("alert")).toHaveText("Give the folder a name.");

    // A name another folder of the same list has is refused by the server, and her typing stays.
    await rename.getByRole("textbox", { name: "Folder name" }).fill("week 4");
    await rename.getByRole("button", { name: "Save" }).click();
    await expect(rename.getByRole("alert")).toContainText("Week 4");
    await expect(rename.getByRole("textbox", { name: "Folder name" })).toHaveValue("week 4");

    await rename.getByRole("textbox", { name: "Folder name" }).fill("Psychosis");
    await rename.getByRole("textbox", { name: "Folder name" }).press("Enter");
    await expect(rename).toBeHidden();
    await expectFolderOpen(page, "Psychosis");
    await expectAnswered(page, "Psychosis", "3 of 5");
    await expect(page.getByRole("list", { name: "Sets in Psychosis" }).getByRole("link")).toHaveCount(2);

    // Same id, same place in her list, new name.
    await page.reload();
    await expect(folderRows(page, "Folders")).toHaveText([/^Week 1/, /^Week 2/, "Psychosis3 of 5", /^Week 4/, /^Week 5/, /^Week 6/, /^Week 7/]);
    const detail = await courseDetail(page, course.id);
    expect(detail.folders.find((folder) => folder.id === course.folders["Week 3"])?.name).toBe("Psychosis");
  });

  test("she selects sets and moves them to another folder or a new one, with their progress, and deletes the empty folder", async ({ page }) => {
    await signIn(page);
    const course = await sevenWeekCourse(page);
    const before = await counts(page, course.id);
    await page.goto(`/course/${course.id}/folder/${course.folders["Week 3"] ?? ""}`);

    // Select puts a circle on each set; Move waits for a tick.
    await pickFromMore(page, "Week 3", "Select sets");
    const picks = page.getByRole("list", { name: "Sets in Week 3" }).getByRole("checkbox");
    await expect(picks).toHaveCount(2);
    await expect(page.getByRole("button", { name: "Move", exact: true })).toBeDisabled();
    await picks.nth(1).check();
    await page.getByRole("button", { name: "Move 1 set" }).click();

    const move = sheet(page, "Move to");
    await expect(move.getByText("Moving “Week 3 - Set 2: Antipsychotics” out of Week 3.")).toBeVisible();
    await expect(move.getByRole("radio", { name: /^Week 3 Here now$/ })).toBeDisabled();
    await move.getByRole("button", { name: "Move" }).click();
    await expect(move.getByRole("alert")).toHaveText("Pick a folder to move to.");
    await move.getByRole("radio", { name: /^Week 4 / }).check();
    await move.getByRole("button", { name: "Move" }).click();
    await expect(move).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "Moved" })).toHaveText("Moved “Week 3 - Set 2: Antipsychotics” to Week 4.");
    await expect(page.getByRole("list", { name: "Sets in Week 3" }).getByRole("link")).toHaveText([/^Week 3 - Set 1: Psychosis/]);
    await expectAnswered(page, "Week 3", "2 of 2");

    // The last set, from its own More, goes to a new folder made at the end of her Folders list.
    await pickFromMore(page, "Week 3 - Set 1: Psychosis", "Move to another folder");
    await move.getByRole("radio", { name: /^New folder/ }).check();
    await expect(move.getByRole("textbox", { name: "New folder name" })).toBeFocused();
    await move.getByRole("button", { name: "Move" }).click();
    await expect(move.getByRole("alert")).toHaveText("Give the new folder a name.");
    await move.getByRole("textbox", { name: "New folder name" }).fill("Psych review");
    await move.getByRole("button", { name: "Move" }).click();
    await expect(move).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "Moved" })).toHaveText("Moved “Week 3 - Set 1: Psychosis” to Psych review.");
    await expect(page.getByText("No sets yet. Import a question file here, or move sets here from another folder.")).toBeVisible();

    // Week 3 is empty now, and the warning says so. Nothing else changes.
    await pickFromMore(page, "Week 3", "Delete folder");
    await expect(sheet(page, "Delete Week 3?")).toContainText("It has no sets. You can undo this for 30 days.");
    await sheet(page, "Delete Week 3?").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Deleted" })).toContainText("Deleted Week 3.");
    await expect(page.getByRole("heading", { level: 1, name: `${course.code} folders` })).toBeVisible();
    // Her answers moved with the sets.
    await expect(folderRows(page, "Folders")).toHaveText([/^Week 1/, /^Week 2/, "Week 41 of 5", /^Week 5/, /^Week 6/, /^Week 7/, "Psych review2 of 2"]);
    expect(await counts(page, course.id)).toEqual(before);

    // The moved set still opens, with its answers.
    await openFolder(page, "Week 4");
    await expect(page.getByRole("list", { name: "Sets in Week 4" }).getByRole("link", { name: /^Week 3 - Set 2: Antipsychotics/ })).toContainText(
      "1 of 3 answered",
    );
  });

  test("she puts her folders in her own order with up and down or by dragging, and it survives a reload", async ({ page }) => {
    await signIn(page);
    const course = await sevenWeekCourse(page);
    await page.goto(`/course/${course.id}`);

    const order = sheet(page, "Order folders");
    const row = (name: string) => listRows(page, "folders").filter({ has: page.getByText(name, { exact: true }) });
    await pickFromMore(page, "Folders", "Order folders");
    await expect(order.getByText("Drag a folder by its handle, or move it up or down.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Move Week 1 up" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Move Week 7 down" })).toBeDisabled();

    await page.getByRole("button", { name: "Move Week 4 up" }).click();
    await expect(page.getByRole("status").filter({ hasText: "moved to" })).toHaveText("Week 4 moved to 3 of 7.");
    // From the keyboard, the button keeps focus after its row moves, so she can press it again.
    const week1Down = page.getByRole("button", { name: "Move Week 1 down" });
    await week1Down.focus();
    await week1Down.press("Enter");
    await expect(listRows(page, "folders")).toHaveText([/^Week 2/, /^Week 1/, /^Week 4/, /^Week 3/, /^Week 5/, /^Week 6/, /^Week 7/]);
    await expect(week1Down).toBeFocused();

    // Dragging Week 7 by its grip two rows up puts it after Week 3.
    // The mouse goes by screen position, so the grip is scrolled into view first.
    const grip = row("Week 7").locator(".list-grip");
    await grip.scrollIntoViewIfNeeded();
    const box = await grip.boundingBox();
    const height = (await row("Week 6").boundingBox())?.height ?? 0;
    if (box === null || height === 0) throw new Error("no grip to drag");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - height * 2, { steps: 8 });
    await expect(row("Week 7")).toHaveClass(/list-row-lifted/);
    await page.mouse.up();
    const arranged = [/^Week 2/, /^Week 1/, /^Week 4/, /^Week 3/, /^Week 7/, /^Week 5/, /^Week 6/];
    await expect(listRows(page, "folders")).toHaveText(arranged);
    await expect(row("Week 7")).not.toHaveClass(/list-row-lifted/);

    // Done saves the order; until then the course keeps the old one.
    expect((await courseDetail(page, course.id)).folders.map((folder) => folder.name)[0]).toBe("Week 1");
    await order.getByRole("button", { name: "Done" }).click();
    await expect(order).toBeHidden();
    await expect(folderRows(page, "Folders")).toHaveText(arranged);
    await page.reload();
    await expect(folderRows(page, "Folders")).toHaveText(arranged);
  });
});

/** An exam she took and finished over these folders, through the API as the exam screen would. */
async function takeExam(page: Page, courseId: string, folderIdList: string[]): Promise<void> {
  const started = await page.request.post(`/api/courses/${courseId}/exams`, { data: { folderIds: folderIdList, pool: "all" } });
  expect(started.status()).toBe(201);
  const { id } = (await started.json()) as { id: string };
  const finished = await page.request.post(`/api/exams/${id}/finish`, { data: { reason: "left" } });
  expect(finished.status()).toBe(200);
}

async function addExamPage(page: Page, courseId: string, name: string, folderIdList: string[]): Promise<string> {
  const made = await page.request.post(`/api/courses/${courseId}/course-exams`, { data: { name, folderIds: folderIdList } });
  expect(made.status()).toBe(201);
  return ((await made.json()) as { id: string }).id;
}

function chip(page: Page, title: string, name: string) {
  return sheet(page, title).getByRole("group", { name: "Folders on this page" }).getByRole("button", { name: new RegExp(`^${name}`) });
}

test.describe("pages", () => {
  test("she makes Exam 1 from her folders, starts an exam with them ticked, and finds the exam she already took over them", async ({ page }) => {
    await signIn(page);
    const course = await sevenWeekCourse(page);
    await takeExam(page, course.id, folderIds(course, ["Week 1", "Week 2", "Week 3"]));
    await takeExam(page, course.id, folderIds(course, ["Week 3", "Week 4"]));
    await page.goto(`/course/${course.id}`);

    await page.getByRole("button", { name: `Add to ${course.code}` }).click();
    await page.getByRole("menuitem", { name: "New page" }).click();
    const editor = sheet(page, "New page");
    // A new page is Page 1 in a course too, and asks for no badge; she names it Exam 1.
    await expect(editor.getByRole("textbox", { name: "Page name" })).toHaveValue("Page 1");
    await expect(editor.getByRole("tablist", { name: "Badge" })).toHaveCount(0);
    await editor.getByRole("textbox", { name: "Page name" }).fill("Exam 1");
    await expect(editor.getByText("No folders yet")).toBeVisible();
    for (const week of ["Week 1", "Week 2", "Week 3"]) await chip(page, "New page", week).click();
    await expect(chip(page, "New page", "Week 2")).toHaveAttribute("aria-pressed", "true");
    await expect(chip(page, "New page", "Week 4")).toHaveAttribute("aria-pressed", "false");
    await expect(editor.getByText("3 folders · 9 questions")).toBeVisible();
    await editor.getByRole("button", { name: "Done" }).click();

    // Done puts Exam 1 over its folders on the course, and the rest under On no page.
    await expect(editor).toBeHidden();
    await expect(groupNames(page)).toHaveText(["Exam 1", "On no page"]);
    await expect(folderRows(page, "Exam 1")).toHaveText([/^Week 1/, /^Week 2/, /^Week 3/]);
    await expect(folderRows(page, "On no page")).toHaveText([/^Week 4/, /^Week 5/, /^Week 6/, /^Week 7/]);
    await expect(group(page, "Exam 1")).toContainText("7 of 9 answered");

    // Two taps: Start exam opens Exam setup with Weeks 1-3 ticked, then Start exam.
    await page.getByRole("link", { name: "Start an exam over Exam 1" }).click();
    await expect(page.getByText("Exam 1 · 3 folders ticked for you")).toBeVisible();
    const exam1 = page.getByRole("list", { name: "Exam 1", exact: true }).filter({ has: page.getByRole("checkbox") });
    await expect(exam1.getByRole("checkbox")).toHaveCount(3);
    for (const week of ["Week 1", "Week 2", "Week 3"]) await expect(exam1.getByRole("checkbox", { name: new RegExp(`^${week} `) })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: /^Week 4 / })).not.toBeChecked();
    await expect(page.getByRole("list", { name: "Questions from each folder" }).getByRole("listitem")).toHaveText(["Week 12", "Week 22", "Week 35"]);

    // The exam over Weeks 1 to 3 is named by the page they are; the one that spans it and a loose folder, by its folders.
    await expect(page.getByRole("list", { name: "Past exams" }).getByRole("button")).toHaveText([/^Week 3, Week 4/, /^Exam 1/]);

    await page.getByRole("button", { name: "Start exam", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/course/${course.id}/exam/[0-9a-f-]{36}$`));

    // From the course's Exam link, Exam setup has nothing ticked.
    await page.goto(`/course/${course.id}/exam`);
    await expect(page.getByRole("checkbox", { name: /^Week 1 / })).not.toBeChecked();
    await expect(page.getByText(/ticked for you/)).toHaveCount(0);
  });

  test("a folder's Change page sheet moves it between pages, the editor greys another page's folders, and deleting a page keeps its folders", async ({ page }) => {
    await signIn(page);
    const course = await sevenWeekCourse(page);
    const before = await counts(page, course.id);
    await addExamPage(page, course.id, "Exam 1", folderIds(course, ["Week 1", "Week 2", "Week 3"]));

    // From Week 4 she makes Page 2 with it on.
    await page.goto(`/course/${course.id}/folder/${course.folders["Week 4"] ?? ""}`);
    await pickFromMore(page, "Week 4", "Change page");
    const pick = sheet(page, "Page");
    await expect(pick.getByRole("radio", { name: /^No page/ })).toBeChecked();
    await expect(pick.getByRole("radio", { name: /^Exam 1 / })).toHaveAccessibleName("Exam 1 3 folders · 4 practice sets · 9 questions");
    await pick.getByRole("radio", { name: /^New page Page 2$/ }).check();
    await pick.getByRole("button", { name: "Done" }).click();
    await expect(pick).toBeHidden();
    await expect(folderRows(page, "Page 2")).toHaveText([/^Week 4/]);

    // Week 5 goes on Exam 1 the same way.
    await page.goto(`/course/${course.id}/folder/${course.folders["Week 5"] ?? ""}`);
    await pickFromMore(page, "Week 5", "Change page");
    await pick.getByRole("radio", { name: /^Exam 1 / }).check();
    await pick.getByRole("button", { name: "Done" }).click();
    await expect(folderRows(page, "Exam 1")).toHaveText([/^Week 1/, /^Week 2/, /^Week 3/, /^Week 5/]);

    // Order folders arranges one page's folders.
    await pickFromMore(page, "Exam 1", "Order folders");
    await page.getByRole("button", { name: "Move Week 5 up" }).click();
    await sheet(page, "Order folders on Exam 1").getByRole("button", { name: "Done" }).click();
    await expect(folderRows(page, "Exam 1")).toHaveText([/^Week 1/, /^Week 2/, /^Week 5/, /^Week 3/]);

    // Edit page: Week 4 is greyed and names Page 2.
    await pickFromMore(page, "Exam 1", "Edit page");
    const editor = sheet(page, "Edit page");
    await expect(chip(page, "Edit page", "Week 4")).toBeDisabled();
    await expect(chip(page, "Edit page", "Week 4")).toHaveText("Week 4Page 2");
    await editor.getByRole("textbox", { name: "Page name" }).fill("Midterm");
    await chip(page, "Edit page", "Week 1").click();
    await expect(editor.getByText("3 folders · 9 questions")).toBeVisible();

    // Another device puts Week 6 on Page 2 while the sheet is open: Done shows the refusal and keeps her edits.
    await chip(page, "Edit page", "Week 6").click();
    const week6 = await page.request.patch(`/api/folders/${course.folders["Week 6"] ?? ""}`, {
      data: { examPageId: (await courseDetail(page, course.id)).folders.find((folder) => folder.name === "Week 4")?.examPageId },
    });
    expect(week6.status()).toBe(200);
    await editor.getByRole("button", { name: "Done" }).click();
    await expect(editor.getByRole("alert")).toHaveText("Week 6 is in Page 2.");
    await expect(chip(page, "Edit page", "Week 6")).toHaveAttribute("aria-pressed", "true");
    await chip(page, "Edit page", "Week 6").click();
    await editor.getByRole("button", { name: "Done" }).click();
    await expect(editor).toBeHidden();

    // Week 1 left the page for the end of the folders on no page.
    await expect(groupNames(page)).toHaveText(["Midterm", "Page 2", "On no page"]);
    await expect(folderRows(page, "Midterm")).toHaveText([/^Week 2/, /^Week 5/, /^Week 3/]);
    await expect(folderRows(page, "On no page")).toHaveText([/^Week 7/, /^Week 1/]);

    // Deleting Page 2 puts its folders at the end of the ones on no page; their sets are untouched.
    await pickFromMore(page, "Page 2", "Delete page");
    const confirm = page.getByRole("dialog", { name: "Delete Page 2?" });
    await expect(confirm).toContainText("Its 2 folders stay, with their sets and your progress, under Folders: Week 4 and Week 6. You can undo this for 30 days.");
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(groupNames(page)).toHaveText(["Midterm", "On no page"]);
    await expect(folderRows(page, "On no page")).toHaveText([/^Week 7/, /^Week 1/, /^Week 4/, /^Week 6/]);
    expect(await counts(page, course.id)).toEqual(before);
    await openFolder(page, "Week 4");
    await expect(page.getByRole("list", { name: "Sets in Week 4" }).getByRole("link", { name: /^Week 4 - Set 1: Substance use/ })).toBeVisible();

    // A folder already on a page can start a new one: it leaves Midterm for the new Page 2.
    await page.goto(`/course/${course.id}/folder/${course.folders["Week 5"] ?? ""}`);
    await pickFromMore(page, "Week 5", "Change page");
    await pick.getByRole("radio", { name: /^New page Page 2$/ }).check();
    await pick.getByRole("button", { name: "Done" }).click();
    await expect(pick).toBeHidden();
    await expect(folderRows(page, "Page 2")).toHaveText([/^Week 5/]);
  });

  test("the admin sees the same pages and folders, with the user's controls", async ({ page, browser }) => {
    await signIn(page);
    const course = await sevenWeekCourse(page);
    await addExamPage(page, course.id, "Exam 1", folderIds(course, ["Week 1", "Week 2", "Week 3"]));

    const admin = await signedInPage(browser, ADMIN_EMAIL, ADMIN_PASSWORD);
    await admin.goto(`/course/${course.id}`);
    await expect(admin.getByText("Viewing student@example.com")).toBeVisible();
    await expect(folderRows(admin, "Exam 1")).toHaveText([/^Week 1/, /^Week 2/, /^Week 3/]);
    await expect(folderRows(admin, "On no page")).toHaveText([/^Week 4/, /^Week 5/, /^Week 6/, /^Week 7/]);
    for (const control of [`Add to ${course.code}`, `More for ${course.code}`, "More for Exam 1"]) await expect(admin.getByRole("button", { name: control })).toBeVisible();

    await openFolder(admin, "Week 3");
    await expectAnswered(admin, "Week 3", "3 of 5");
    await expect(admin.getByRole("list", { name: "Sets in Week 3" }).getByRole("link", { name: /^Week 3 - Set/ })).toHaveCount(2);
    await expect(admin.getByRole("button", { name: "More for Week 3", exact: true })).toBeVisible();

    // An empty folder says what it says to the user.
    const empty = await page.request.post(`/api/courses/${course.id}/folders`, { data: { name: "Week 8" } });
    expect(empty.status()).toBe(201);
    await admin.goto(`/course/${course.id}/folder/${((await empty.json()) as { id: string }).id}`);
    await expect(admin.getByText("No sets yet. Import a question file here, or move sets here from another folder.")).toBeVisible();
    await admin.context().close();
  });

  test("she sets a page's badge, sees its tag beside the page's name, and clears it", async ({ page }) => {
    await signIn(page);
    const code = `B${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
    const imported = await page.request.post("/api/imports", {
      data: {
        source: set("Week 1 - Set 1: Communication", 2),
        folderName: "Week 1",
        newCourse: { code, title: `${code} badges`, semesterNumber: 1 },
      },
    });
    expect(imported.status()).toBe(201);
    const courseId = ((await imported.json()) as { courseId: string }).courseId;
    const week1 = (await courseDetail(page, courseId)).folders[0]?.id;
    if (week1 === undefined) throw new Error("no folder");
    await addExamPage(page, courseId, "Exam 1", [week1]);

    // A new page has no badge. She sets Concept in the editor.
    await page.goto(`/course/${courseId}`);
    await pickFromMore(page, "Exam 1", "Edit page");
    const editor = sheet(page, "Edit page");
    await expect(editor.getByRole("tab", { name: "None" })).toHaveAttribute("aria-selected", "true");
    await editor.getByRole("tab", { name: "Concept" }).click();
    await editor.getByRole("button", { name: "Done" }).click();
    await expect(editor).toBeHidden();
    const badge = group(page, "Exam 1").locator(".group-badge");
    await expect(badge).toHaveText("Concept");
    await page.reload();
    await expect(badge).toHaveText("Concept");

    // None takes the badge off, and the tag goes.
    await pickFromMore(page, "Exam 1", "Edit page");
    await expect(editor.getByRole("tab", { name: "Concept" })).toHaveAttribute("aria-selected", "true");
    await editor.getByRole("tab", { name: "None" }).click();
    await editor.getByRole("button", { name: "Done" }).click();
    await expect(editor).toBeHidden();
    await expect(folderRows(page, "Exam 1")).toHaveCount(1);
    await expect(badge).toHaveCount(0);
  });
});

async function signedInPage(browser: Browser, email?: string, password?: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, email, password);
  return page;
}
