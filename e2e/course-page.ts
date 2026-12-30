import { expect, type Locator, type Page } from "@playwright/test";

// A course's groups and folders, read the same way on both layouts. With room they are in the outline
// beside every course page, and a folder is a page of its own; a phone has them on the course page
// itself, and a folder opens in place.

/** Whether the course's folders are on its own page, as on a phone, instead of in an outline beside it. */
export function onPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) < 720;
}

/** A page of the course, or the folders on no page: its heading and its folders. */
export function group(page: Page, title: string): Locator {
  return page.locator(".outline-group, .phone-group").filter({ has: page.locator(".group-name").getByText(title, { exact: true }) });
}

/** The groups' names, in order. */
export function groupNames(page: Page): Locator {
  return page.locator(".outline-group, .phone-group").locator(".group-name");
}

/** A group's folders, in order: each says its name, then how much of it is answered. */
export function folderRows(page: Page, title: string): Locator {
  return group(page, title).locator(".outline-folder, .fold-head");
}

/** One folder's row, whatever group it is in. */
export function folderRow(page: Page, name: string): Locator {
  return page.locator(".outline-folder, .fold-head").filter({ has: page.locator(".outline-folder-name, .fold-name").getByText(name, { exact: true }) });
}

/** The folder's sets are showing: under its title, or on a phone under its row. */
export async function expectFolderOpen(page: Page, name: string): Promise<void> {
  if (onPhone(page)) await expect(folderRow(page, name)).toHaveAttribute("aria-expanded", "true");
  else await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
}

export async function openFolder(page: Page, name: string): Promise<void> {
  const row = folderRow(page, name);
  // A tap on a phone's open folder closes it.
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
  await expectFolderOpen(page, name);
}

/** A course's row on Home, by its code, or a study topic's by its name. */
export function homeRow(page: Page, name: string): Locator {
  return page.getByRole("main").locator(".course-row-link").filter({ has: page.getByText(name, { exact: true }) });
}

/** Opens the "…" of a course, a group, a folder or a set, and picks one of its rows. */
export async function pickFromMore(page: Page, name: string, row: string): Promise<void> {
  await page.getByRole("button", { name: `More for ${name}`, exact: true }).click();
  await page.getByRole("menu", { name, exact: true }).getByRole("menuitem", { name: row }).click();
}
