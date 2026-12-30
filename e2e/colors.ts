import type { Page } from "@playwright/test";

type Rgb = [number, number, number];

/** Each token as the browser paints it. A token that is not defined paints nothing, and throws. */
export async function resolved(page: Page, tokens: string[]): Promise<Record<string, Rgb>> {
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
export function rgb(color: string | undefined): Rgb | undefined {
  const parts = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color ?? "");
  return parts === null ? undefined : [Number(parts[1]), Number(parts[2]), Number(parts[3])];
}

/** WCAG 2 contrast ratio. */
export function contrast(a: Rgb | undefined, b: Rgb | undefined): number {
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
