// Intent: the approved demo plan - anyone can answer three sample questions at /demo, signed in or
// not, and the page asks the server nothing, saves nothing and leaves an open session as it was.
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { firstLoad, newAccount, signIn } from "./sign-in";

const FIRST_ASK = "Which day had the most visitors in total?";

/** Every request the page makes except for its own files: the page, its script, its styles and its icons. */
function otherRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    const own = url.origin === "http://localhost:4318" && request.method() === "GET" && /^\/(demo|assets\/.*|icons\/.*|manifest\.webmanifest)$/.test(url.pathname);
    if (!own) seen.push(`${request.method()} ${request.url()}`);
  });
  return seen;
}

/** All that the browser keeps for the site, as text. */
async function kept(page: Page): Promise<string> {
  const stored = await page.evaluate(async () => ({
    local: Object.entries(localStorage),
    session: Object.entries(sessionStorage),
    databases: (await indexedDB.databases()).map((database) => database.name),
    caches: await caches.keys(),
  }));
  return JSON.stringify({ stored, cookies: await page.context().cookies() });
}

/** The choice with this text. By its text, not its name: once checked, the name also carries the mark and the reason. */
function choice(page: Page, text: string): Locator {
  return page.locator(".choice").filter({ has: page.locator(".choice-text", { hasText: text }) });
}

const label = (page: Page) => page.locator(".feedback-label");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Answers all three: the first wrong, the second in part, the third right. */
async function answerAll(page: Page): Promise<void> {
  await expect(page.getByText("1 of 3", { exact: true })).toBeVisible();
  await expect(button(page, "Check answer")).toBeDisabled();
  await choice(page, "Tuesday").click();
  await button(page, "Check answer").click();
  await expect(label(page)).toHaveText("Not correct");
  await expect(choice(page, "Tuesday")).toHaveClass(/choice-wrong/);
  await expect(choice(page, "Wednesday")).toHaveClass(/choice-missed/);
  await expect(choice(page, "Wednesday")).toContainText("37 + 44 is 81");
  await expect(page.getByRole("heading", { name: "Rationale" })).toBeVisible();
  await button(page, "Next question").click();

  await expect(page.getByText("2 of 3", { exact: true })).toBeVisible();
  await choice(page, "The week with the most rain").click();
  await choice(page, "The same number of tomatoes").click();
  await button(page, "Check answer").click();
  await expect(label(page)).toHaveText("Partly correct");
  await expect(page.getByText("2 of 3 points", { exact: true })).toBeVisible();
  await button(page, "Next question").click();

  await expect(page.getByText("3 of 3", { exact: true })).toBeVisible();
  await choice(page, "Toasters").click();
  await button(page, "Check answer").click();
  await expect(label(page)).toHaveText("Correct");
  await button(page, "See results").click();
  await expect(page.getByRole("heading", { name: "1 of 3 fully right" })).toBeVisible();
  await expect(page.getByText("3 of 5 points", { exact: true })).toBeVisible();
}

test("with no session, the demo opens on its first question, scores all three on the page, and forgets them", async ({ page }) => {
  const requests = otherRequests(page);
  await firstLoad(page, "/demo");
  await expect(page.getByText("Sample questions", { exact: true })).toBeVisible();
  await expect(page.getByText(FIRST_ASK)).toBeVisible();

  await answerAll(page);
  const summary = page.getByRole("list", { name: "Score summary" });
  await expect(summary.getByRole("listitem")).toHaveText(["1Fully right", "1Partly right", "1Missed"]);

  // Start over is a new run: question 1, open, with nothing picked.
  await button(page, "Start over").click();
  await expect(page.getByText("1 of 3", { exact: true })).toBeVisible();
  await expect(page.locator('.choice[aria-checked="true"]')).toHaveCount(0);
  await expect(label(page)).toHaveCount(0);

  // So is a reload in the middle of a run.
  await choice(page, "Wednesday").click();
  await button(page, "Check answer").click();
  await expect(label(page)).toHaveText("Correct");
  await page.reload();
  await expect(page.getByText(FIRST_ASK)).toBeVisible();
  await expect(page.getByText("1 of 3", { exact: true })).toBeVisible();
  await expect(page.locator('.choice[aria-checked="true"]')).toHaveCount(0);
  await expect(label(page)).toHaveCount(0);

  expect(requests).toEqual([]);
  expect(await kept(page)).toBe(JSON.stringify({ stored: { local: [], session: [], databases: [], caches: [] }, cookies: [] }));
});

test("with a session open, the demo reads and changes nothing of the account, and leaving it returns there", async ({ browser, page }) => {
  const account = await newAccount(browser, "demo");
  await signIn(page, account.email, account.password);
  // The account's own color scheme, which the browser remembers for its next visit.
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("tab", { name: "Slate" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "slate");
  const accountNow = async () => {
    const answers = await Promise.all(["/api/session", "/api/semesters", "/api/me/place"].map(async (path) => (await page.request.get(path)).text()));
    return answers.join("\n");
  };
  const before = await kept(page);
  await page.goto("about:blank");
  const accountBefore = await accountNow();

  const requests = otherRequests(page);
  await page.goto("/demo");
  await expect(page.getByText(FIRST_ASK)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "dusk");
  await expect(page.getByText(account.email)).toHaveCount(0);
  await answerAll(page);
  expect(requests).toEqual([]);
  expect(await kept(page)).toBe(before);
  expect(await accountNow()).toBe(accountBefore);

  await button(page, "Leave the demo").click();
  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "slate");
});

test("the sign-in screen links to the demo, closing it returns there, and private addresses still ask for sign-in", async ({ page }) => {
  await firstLoad(page);
  await page.getByRole("link", { name: "Try 3 sample questions" }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByText(FIRST_ASK)).toBeVisible();
  await button(page, "Close").click();
  await expect(button(page, "Sign in")).toBeVisible();

  for (const address of ["/settings", "/import", "/admin", "/demo/other"]) {
    await page.goto(address);
    await expect(button(page, "Sign in")).toBeVisible();
    await expect(page.getByText(FIRST_ASK)).toHaveCount(0);
  }
});

test("the demo can be answered from the keyboard, and the focus follows the question", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Safari's Tab skips buttons unless a system setting is on");
  await firstLoad(page, "/demo");
  const tabTo = async (target: Locator) => {
    for (let presses = 0; presses < 20; presses += 1) {
      await page.keyboard.press("Tab");
      if (await target.evaluate((element) => element === document.activeElement)) return;
    }
    throw new Error("Tab did not reach it");
  };
  const question = page.locator(".demo-question");
  const answers: [string, string][] = [
    ["Wednesday", "Next question"],
    ["More tomatoes were picked", "Next question"],
    ["Toasters", "See results"],
  ];
  for (const [index, [answer, next]] of answers.entries()) {
    // The next question takes the focus, so Tab goes on from its top and not from the end of the page.
    if (index > 0) await expect(question).toBeFocused();
    await tabTo(choice(page, answer));
    await page.keyboard.press("Space");
    await expect(choice(page, answer)).toHaveAttribute("aria-checked", "true");
    await tabTo(button(page, "Check answer"));
    await page.keyboard.press("Enter");
    await expect(button(page, next)).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(page.getByRole("heading", { name: "2 of 3 fully right" })).toBeFocused();
  await tabTo(button(page, "Start over"));
  await page.keyboard.press("Enter");
  await expect(page.getByText("1 of 3", { exact: true })).toBeVisible();
  await expect(question).toBeFocused();
});
