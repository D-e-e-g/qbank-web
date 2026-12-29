import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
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
      const parts = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
      if (parts === null) throw new Error(`${name} is not a solid color: ${color}`);
      return [name, [Number(parts[1]), Number(parts[2]), Number(parts[3])] as Rgb];
    }),
  );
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
