import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { archiveCourses } from "./hotspot-helpers";
import { firstLoad, signIn } from "./sign-in";

// The approved color rule: text reads at 4.5 to 1 or better on everything it sits on, and marks,
// bars and the edges of controls at 3 to 1, in light and in dark. Read from the page as the browser
// resolves it, so a token that is missing or overridden fails here too.

const PAPER = ["--bg", "--bg-sidebar", "--surface", "--surface-sunken"];
const UNDER_MARKS = ["--bg", "--surface", "--surface-sunken", "--track"];

type Pair = [front: string, behind: string];

const TEXT: Pair[] = [
  ...["--text-1", "--text-2", "--text-3", "--tint"].flatMap((ink) => PAPER.map((paper): Pair => [ink, paper])),
  ["--text-on-tint", "--tint"],
  ["--text-1", "--tint-soft"],
  ["--tint", "--tint-soft"],
  ...(
    [
      ["--correct-text", "--correct-soft"],
      ["--partial", "--partial-soft"],
      ["--wrong", "--wrong-soft"],
    ] as Pair[]
  ).flatMap(([ink, soft]): Pair[] => [
    [ink, soft],
    [ink, "--surface"],
    [ink, "--bg"],
    ["--text-1", soft],
    ["--text-2", soft],
  ]),
  ["--text-1", "--highlight"],
  ["--text-1", "--highlight-blue"],
  ["--text-1", "--highlight-pink"],
  ["--on-hero", "--hero"],
  ["--on-hero-button", "--hero-button"],
];

const MARKS: Pair[] = [
  ...["--correct-mark", "--partial-mark", "--wrong-mark", "--answered"].flatMap((mark) => UNDER_MARKS.map((under): Pair => [mark, under])),
  ["--on-correct", "--correct-mark"],
  ["--on-partial", "--partial-mark"],
  ["--on-wrong", "--wrong-mark"],
  ["--tint", "--surface"],
  ["--edge", "--surface"],
  ["--edge", "--bg"],
  ["--edge", "--surface-sunken"],
  ["--hero-button", "--hero"],
];

for (const scheme of ["light", "dark"] as const) {
  test(`every color the screens put together holds its contrast in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await firstLoad(page);
    const short: string[] = [];
    for (const [pairs, least] of [
      [TEXT, 4.5],
      [MARKS, 3],
    ] as const) {
      const colors = await resolved(page, [...new Set(pairs.flat())]);
      for (const [front, behind] of pairs) {
        const ratio = contrast(colors[front], colors[behind]);
        if (ratio < least) short.push(`${front} on ${behind}: ${ratio.toFixed(2)}, needs ${String(least)}`);
      }
    }
    expect(short).toEqual([]);
  });
}

// A picked choice that keeps its letter once checked shows it on its result's fill, where it is text and not a mark.
for (const scheme of ["light", "dark"] as const) {
  test(`the letter kept on a checked answer reads as text in ${scheme}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chrome", "a narrow screen puts the check or cross in its place");
    await page.emulateMedia({ colorScheme: scheme });
    await signIn(page);
    const question = {
      type: "single",
      topic: "Breathing",
      cj: "Take action",
      stem: "Breathing is harder when lying flat.",
      ask: "What comes first?",
      options: [
        { t: "Sit the client up", ok: true, why: "Sitting up eases the breathing." },
        { t: "Dim the lights", why: "Dim lights do not help." },
        { t: "Offer a drink", why: "A drink does not help." },
      ],
      rationale: "Fluid spreads when flat.",
      takeaway: "Sit up first.",
      terms: [],
    };
    const response = await page.request.post("/api/imports", {
      data: {
        source: JSON.stringify({ title: "Letters", desc: "Invented practice set.", terms: {}, questions: [{ id: "Q1", ...question }, { id: "Q2", ...question }] }),
        folderName: "Week 1",
        newCourse: { code: `C${Math.random().toString(36).slice(2, 8)}`.toUpperCase(), title: "Invented letters course", semesterNumber: 1 },
      },
    });
    expect(response.status()).toBe(201);
    const { courseId, setId } = (await response.json()) as { courseId: string; setId: string };
    try {
      await page.goto(`/course/${courseId}/practice/${setId}`);
      for (const [pick, result] of [
        ["Sit the client up", "Correct"],
        ["Dim the lights", "Not correct"],
      ] as const) {
        await page.getByRole("radio", { name: pick }).click();
        await page.getByRole("button", { name: "Check answer" }).click();
        await expect(page.locator(".feedback-label")).toHaveText(result);
        const letter = page.getByRole("radio", { name: pick }).locator(".choice-letter");
        await expect(letter).toHaveText(/^[A-C]$/);
        const [ink, fill] = await letter.evaluate((badge) => [getComputedStyle(badge).color, getComputedStyle(badge).backgroundColor]);
        expect(contrast(rgb(ink), rgb(fill)), result).toBeGreaterThanOrEqual(4.5);
        await page.getByRole("button", { name: /^(Next question|See results)$/ }).click();
      }
    } finally {
      await archiveCourses(page);
    }
  });
}

// The scheme is one for everyone: an account that once picked the other one sees the same colors.
test("Settings offers Appearance and no color choice, and a color saved earlier changes nothing", async ({ page }) => {
  await signIn(page);
  await page.goto("/settings");
  const tint = async () => (await resolved(page, ["--tint"]))["--tint"];
  const before = await tint();
  expect((await page.request.put("/api/me/palette", { data: { palette: "slate" } })).status()).toBe(200);
  try {
    await page.reload();
    await expect(page.getByRole("tablist", { name: "Appearance" })).toBeVisible();
    await expect(page.getByRole("tablist", { name: "Color" })).toHaveCount(0);
    expect(await tint()).toEqual(before);
  } finally {
    await page.request.put("/api/me/palette", { data: { palette: "dusk" } });
  }
});

type Rgb = [number, number, number];

/** Each token as the browser paints it. A token that is not defined paints nothing, and throws. */
async function resolved(page: Page, tokens: string[]): Promise<Record<string, Rgb>> {
  const painted = await page.evaluate((names) => {
    const probe = document.createElement("i");
    document.body.append(probe);
    const read = names.map((name) => {
      probe.style.backgroundColor = "";
      probe.style.backgroundColor = `var(${name})`;
      return [name, getComputedStyle(probe).backgroundColor] as const;
    });
    probe.remove();
    return read;
  }, tokens);
  return Object.fromEntries(
    painted.map(([name, color]) => {
      const solid = rgb(color);
      if (solid === undefined) throw new Error(`${name} is not a solid color: ${color}`);
      return [name, solid];
    }),
  );
}

/** A solid color as the browser reports it, or nothing for one that lets what is behind it through. */
function rgb(color: string | undefined): Rgb | undefined {
  const parts = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color ?? "");
  return parts === null ? undefined : [Number(parts[1]), Number(parts[2]), Number(parts[3])];
}

/** WCAG 2 contrast ratio. */
function contrast(a: Rgb | undefined, b: Rgb | undefined): number {
  if (a === undefined || b === undefined) throw new Error("a color was not read");
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

function luminance(color: Rgb): number {
  const [red, green, blue] = color.map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
