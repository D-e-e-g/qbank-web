// What the hot spot specs share: a face drawn for them, a tap at a point of a picture, and the
// checks and clean-up every runner spec makes.

import type { Locator, Page, TestInfo } from "@playwright/test";

// A face drawn for these tests: 400 by 400, the forehead at the top middle, a temple each side.
export const FACE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">' +
  '<rect width="400" height="400" fill="#fff"/>' +
  '<path d="M112 170 Q112 56 200 56 Q288 56 288 170" fill="#d8d0c4" stroke="#222" stroke-width="4"/>' +
  '<ellipse cx="200" cy="200" rx="92" ry="118" fill="#fff" stroke="#222" stroke-width="4"/>' +
  '<ellipse cx="106" cy="205" rx="11" ry="24" fill="#fff" stroke="#222" stroke-width="4"/>' +
  '<ellipse cx="294" cy="205" rx="11" ry="24" fill="#fff" stroke="#222" stroke-width="4"/>' +
  '<circle cx="164" cy="186" r="7" fill="#222"/><circle cx="236" cy="186" r="7" fill="#222"/>' +
  '<path d="M200 196 L188 242 L204 244" fill="none" stroke="#222" stroke-width="4"/>' +
  '<path d="M168 270 Q200 290 232 270" fill="none" stroke="#222" stroke-width="4"/>' +
  '<path d="M172 316 L168 384 M228 316 L232 384" stroke="#222" stroke-width="4"/></svg>';

/** A tap (a click on the desktop) at a point of the picture given as parts of its width and height. */
export async function tapAt(page: Page, stage: Locator, [x, y]: readonly [number, number], touch: boolean): Promise<void> {
  await stage.scrollIntoViewIfNeeded();
  const box = await stage.boundingBox();
  if (!box) throw new Error("the picture is not on screen");
  const point = { x: box.x + box.width * x, y: box.y + box.height * y };
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
}

export async function overflows(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const root = document.documentElement;
    const scroller = document.querySelector(".runner-scroll");
    return root.scrollWidth > root.clientWidth + 1 || (scroller !== null && scroller.scrollWidth > scroller.clientWidth + 1);
  });
}

export async function shot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-${name}.png`), fullPage: true });
}

export async function archiveCourses(page: Page): Promise<void> {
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
