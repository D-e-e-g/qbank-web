import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { archiveCourses, FACE, overflows, shot, tapAt } from "./hotspot-helpers";
import { signIn } from "./sign-in";

const ASK = "Tap the two places on this drawing: the sun and the house.";

/** A PNG drawn in the page: a sky with a sun at the top left and a house at the bottom right. */
async function drawing(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 400;
    const context = canvas.getContext("2d");
    if (!context) return "";
    context.fillStyle = "#dbeefa";
    context.fillRect(0, 0, 600, 400);
    context.fillStyle = "#f2c230";
    context.beginPath();
    context.arc(150, 100, 50, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#b5563c";
    context.fillRect(380, 240, 140, 110);
    context.beginPath();
    context.moveTo(360, 240);
    context.lineTo(450, 170);
    context.lineTo(540, 240);
    context.fill();
    return canvas.toDataURL("image/png");
  });
  return Buffer.from(url.replace(/^data:image\/png;base64,/, ""), "base64");
}

/** A photo-like PNG far over 300 KB: every pixel a different shade. */
async function noisyPhoto(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2000;
    canvas.height = 1500;
    const context = canvas.getContext("2d");
    if (!context) return "";
    const image = context.createImageData(2000, 1500);
    let seed = 7;
    for (let index = 0; index < image.data.length; index += 4) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      image.data[index] = seed % 256;
      image.data[index + 1] = (seed >> 8) % 256;
      image.data[index + 2] = (index / 4) % 256;
      image.data[index + 3] = 255;
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png");
  });
  return Buffer.from(url.replace(/^data:image\/png;base64,/, ""), "base64");
}

/** A press at one point of the picture, a drag to another, and a release, with a real mouse. */
async function dragOn(page: Page, stage: Locator, from: readonly [number, number], to: readonly [number, number]): Promise<void> {
  await stage.scrollIntoViewIfNeeded();
  const box = await stage.boundingBox();
  if (!box) throw new Error("the picture is not on screen");
  await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * to[0], box.y + box.height * to[1], { steps: 8 });
  await page.mouse.up();
}

function courseCode(): string {
  return `K${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
}

interface SentFile {
  title: string;
  questions: {
    type: string;
    ask: string;
    picture: { src?: string; svg?: string; alt: string; credit?: string };
    spots: { label: string; why: string; areas: { shape: string; [key: string]: unknown }[] }[];
  }[];
}

test.describe("the marking tool on Import", () => {
  test.afterEach(async ({ page }) => {
    await archiveCourses(page);
  });

  test("draws the right places on a picture and makes a question the import check accepts", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const touch = testInfo.project.name === "iphone-safari";
    await signIn(page);
    await page.goto("/import");
    await page.getByRole("tab", { name: "Mark a picture" }).click();
    await expect(page.getByLabel("Paste JSON")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Check file" })).toBeDisabled();
    await page.getByLabel("Picture to mark").setInputFiles({ name: "sun-and-house.png", mimeType: "image/png", buffer: await drawing(page) });
    await expect(page.getByText(/^sun-and-house\.png · kept as it is, \d+ KB$/)).toBeVisible();
    const stage = page.getByRole("application", { name: /Drag to draw an area/ });
    await expect(stage.locator("img")).toBeVisible();

    await page.getByLabel("Question", { exact: true }).fill(ASK);
    await page.getByLabel("Picture description", { exact: true }).fill("A drawing of a sun in the sky and a house");
    await page.getByLabel("Credit", { exact: true }).fill("Drawn for this test");
    // Place 1: an oval over the sun.
    const first = page.getByRole("region", { name: "Place 1" });
    await dragOn(page, stage, [0.15, 0.1], [0.35, 0.4]);
    await expect(first.getByText(/^1 area: oval, 20% wide, 30% tall$/)).toBeVisible();
    await expect(page.getByText(/the area is 20% wide, 30% tall/)).toBeVisible();
    await first.getByLabel("Name of this place", { exact: true }).fill("The sun");
    await first.getByLabel("Why it is right", { exact: true }).fill("The yellow circle in the sky.");
    // Place 2: a box over the house's walls and a free outline over its roof.
    await page.getByRole("button", { name: "Another place" }).click();
    const second = page.getByRole("region", { name: "Place 2" });
    await expect(second).toHaveClass(/mark-place-active/);
    await page.getByRole("radio", { name: "Box" }).click();
    await dragOn(page, stage, [0.63, 0.6], [0.87, 0.88]);
    await page.getByRole("radio", { name: "Free outline" }).click();
    for (const corner of [[0.6, 0.6], [0.75, 0.42], [0.9, 0.6]] as const) await tapAt(page, stage, corner, false);
    await expect(page.getByText("3 corners. Tap the first corner, or Finish outline, to close it.")).toBeVisible();
    await tapAt(page, stage, [0.6, 0.6], false);
    await expect(second.getByText(/^2 areas: box, 24% wide, 28% tall; free outline, 30% wide, 18% tall$/)).toBeVisible();
    await second.getByLabel("Name of this place", { exact: true }).fill("The house");
    await second.getByLabel("Why it is right", { exact: true }).fill("The walls and the roof.");
    // The selected outline moves with the arrow keys; Delete would remove it.
    await page.keyboard.press("ArrowDown");
    await expect(second.getByText(/free outline, 30% wide, 18% tall$/)).toBeVisible();
    expect(await overflows(page)).toBe(false);
    await shot(page, testInfo, "marking");

    await page.getByLabel("Course code").fill(courseCode());
    await page.getByLabel("Course name").fill("Invented marking course");
    const checked = page.waitForRequest((request) => request.method() === "POST" && request.url().endsWith("/api/imports/check"));
    await page.getByRole("button", { name: "Check file" }).click();
    const sent = JSON.parse(((await checked).postDataJSON() as { source: string }).source) as SentFile;
    const question = sent.questions[0];
    expect(sent.questions).toHaveLength(1);
    expect(question?.type).toBe("hotspot");
    expect(question?.ask).toBe(ASK);
    expect(question?.picture.src?.startsWith("data:image/png;base64,")).toBe(true);
    expect(question?.picture.credit).toBe("Drawn for this test");
    expect(question?.spots.map((spot) => spot.areas.map((area) => area.shape))).toEqual([["ellipse"], ["rect", "polygon"]]);
    await expect(page.getByText("Ready: 1 question, 0 terms")).toBeVisible();
    await expect(page.locator(".chip").filter({ hasText: "Hot spot" })).toHaveText("1 Hot spot");
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Imported" })).toBeVisible();

    // The question it made is answered like any other: a mark on the sun and one on the roof.
    await page.getByRole("link", { name: "Open Unsorted" }).click();
    await page.getByRole("link", { name: "Hot spot question" }).click();
    await expect(page.getByText(ASK)).toBeVisible();
    const answer = page.locator(".hotspot-stage").first();
    await tapAt(page, answer, [0.25, 0.25], touch);
    await tapAt(page, answer, [0.75, 0.6], touch);
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.getByRole("status")).toContainText("Correct");
    await expect(page.getByRole("status")).toContainText("2 of 2 points");
    await expect(page.getByText("Drawn for this test")).toBeVisible();
    await shot(page, testInfo, "marked-question");
  });

  test("a pasted file's question with a place still to mark opens in the tool, and the areas go into the file", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const touch = testInfo.project.name === "iphone-safari";
    const ask = "Tap both places where the temporal pulse can be felt.";
    const pasted = JSON.stringify({
      title: "Invented file to mark",
      questions: [
        { id: "Q1", type: "single", topic: "Pulses", stem: "An invented stem.", ask: "Which pulse is in the neck?", options: [{ t: "Carotid", ok: true, why: "It is." }, { t: "Radial", why: "It is not." }], terms: [] },
        {
          id: "Q2",
          type: "hotspot",
          topic: "Pulses of the head",
          stem: "Kept as the file writes it.",
          ask,
          picture: { svg: FACE, alt: "Line drawing of a face, front view" },
          spots: [
            { label: "Temple, left of the picture", areas: [{ shape: "ellipse", x: 0.3, y: 0.4, rx: 0.06, ry: 0.06 }], why: "The temporal artery runs over the temple." },
            { label: "Temple, right of the picture", areas: [], why: "The same artery on the other side." },
          ],
          takeaway: "Two temples, two temporal pulses.",
          terms: [],
        },
      ],
    });
    await signIn(page);
    await page.goto("/import");
    await page.getByLabel("Paste JSON").fill(pasted);
    await page.getByLabel("Course code").fill(courseCode());
    await page.getByLabel("Course name").fill("Invented marking course");
    await page.getByRole("button", { name: "Check file" }).click();
    await expect(page.locator(".issues-error")).toContainText("no area yet");
    // The check result draws the question's picture with the area the file already has.
    const card = page.getByRole("article", { name: "Question 2" });
    await expect(card).toContainText(ask);
    await expect(card).toContainText("2 places: Temple, left of the picture; Temple, right of the picture, no area yet");
    await expect(card.locator(".mark-area")).toHaveCount(1);
    expect(await overflows(page)).toBe(false);
    await card.scrollIntoViewIfNeeded();
    await shot(page, testInfo, "file-check");
    await card.getByRole("button", { name: "Mark the places" }).click();

    // The tool opens on that question, on the place still to mark.
    await expect(page.getByText(/^Question 2 of the pasted file\./)).toBeVisible();
    // The new-question tool stays on the page, hidden, so what it holds is kept; this is the one shown.
    const tool = page.locator(".mark-tool").filter({ visible: true });
    await expect(tool.getByLabel("Question", { exact: true })).toHaveValue(ask);
    const second = tool.getByRole("region", { name: "Place 2" });
    await expect(second).toHaveClass(/mark-place-active/);
    await expect(second.getByLabel("Name of this place", { exact: true })).toHaveValue("Temple, right of the picture");
    await expect(tool.getByText("1 area: oval, 12% wide, 12% tall")).toBeVisible();
    await tool.getByRole("radio", { name: "Box" }).click();
    const stage = tool.getByRole("application", { name: /Drag to draw an area/ });
    await stage.scrollIntoViewIfNeeded();
    const box = await stage.boundingBox();
    if (!box) throw new Error("no picture");
    await page.mouse.move(box.x + box.width * 0.64, box.y + box.height * 0.34);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.76, box.y + box.height * 0.46, { steps: 8 });
    await page.mouse.up();
    await expect(second.getByText(/^1 area: box, 12% wide, 12% tall$/)).toBeVisible();
    await shot(page, testInfo, "file-marking");
    await page.getByRole("button", { name: "Back to the file" }).click();

    // Back on the pasted file, which now carries the area, checked whole.
    await expect(page.getByText("Ready: 2 questions, 0 terms")).toBeVisible();
    const file = JSON.parse(await page.getByLabel("Paste JSON").inputValue()) as { questions: Record<string, unknown>[] };
    expect(file.questions[0]).toEqual((JSON.parse(pasted) as { questions: unknown[] }).questions[0]);
    expect(file.questions[1]?.stem).toBe("Kept as the file writes it.");
    expect(file.questions[1]?.takeaway).toBe("Two temples, two temporal pulses.");
    const spots = file.questions[1]?.spots as { areas: { shape: string }[] }[];
    expect(spots.map((spot) => spot.areas.map((area) => area.shape))).toEqual([["ellipse"], ["rect"]]);
    await expect(page.getByRole("article", { name: "Question 2" }).getByRole("button", { name: "Change the places" })).toBeVisible();
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Imported" })).toBeVisible();

    await page.getByRole("link", { name: "Open Unsorted" }).click();
    await page.getByRole("link", { name: "Invented file to mark" }).click();
    await page.getByRole("radio", { name: /Carotid/ }).first().click();
    await page.getByRole("button", { name: "Check answer" }).click();
    await page.getByRole("button", { name: "Next question" }).click();
    const answer = page.locator(".hotspot-stage").first();
    await tapAt(page, answer, [0.3, 0.4], touch);
    await tapAt(page, answer, [0.7, 0.4], touch);
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.getByRole("status")).toContainText("Correct");
    await expect(page.getByRole("status")).toContainText("2 of 2 points");
  });

  test("shrinks a large picture to the sharpest size under 300 KB", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    await signIn(page);
    await page.goto("/import");
    await page.getByRole("tab", { name: "Mark a picture" }).click();
    const photo = await noisyPhoto(page);
    expect(photo.length).toBeGreaterThan(300 * 1024);
    await page.getByLabel("Picture to mark").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: photo });
    const note = page.getByText(/^photo\.png · shrunk to \d+ px, \d+ KB$/);
    await expect(note).toBeVisible({ timeout: 30_000 });
    const [, size, kb] = /shrunk to (\d+) px, (\d+) KB/.exec(await note.innerText()) ?? [];
    expect(Number(kb)).toBeLessThanOrEqual(300);
    expect(Number(size)).toBeLessThanOrEqual(2000);
    expect(Number(size)).toBeGreaterThanOrEqual(320);
    await page.getByLabel("Question", { exact: true }).fill("Tap the brightest corner.");
    await page.getByLabel("Picture description", { exact: true }).fill("Random colored dots");
    await dragOn(page, page.getByRole("application", { name: /Drag to draw an area/ }), [0.1, 0.1], [0.3, 0.3]);
    await page.getByLabel("Name of this place", { exact: true }).fill("Top left");
    await page.getByLabel("Why it is right", { exact: true }).fill("It is the corner asked for.");
    const checked = page.waitForRequest((request) => request.method() === "POST" && request.url().endsWith("/api/imports/check"));
    await page.getByLabel("Course code").fill(courseCode());
    await page.getByLabel("Course name").fill("Invented marking course");
    await page.getByRole("button", { name: "Check file" }).click();
    const sent = JSON.parse(((await checked).postDataJSON() as { source: string }).source) as SentFile;
    const src = sent.questions[0]?.picture.src ?? "";
    expect(src.startsWith("data:image/")).toBe(true);
    const bytes = Buffer.from(src.slice(src.indexOf(",") + 1), "base64").length;
    expect(bytes).toBeLessThanOrEqual(300 * 1024);
    await expect(page.getByText("Ready: 1 question, 0 terms")).toBeVisible();
    expect(await overflows(page)).toBe(false);
    await shot(page, testInfo, "shrunk");
  });
});
