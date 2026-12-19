import { expect, test as base, type Page } from "@playwright/test";

export { expect };

/** Playwright's test, which also fails if the page logs an error. */
export const test = base.extend<{ allowedConsoleError: RegExp | undefined }>({
  allowedConsoleError: [undefined, { option: true }],
  page: async ({ page, allowedConsoleError }, use) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    await use(page);
    expect(errors.filter((error) => !allowedConsoleError?.test(error))).toEqual([]);
  },
});

/** The page is drawn before its buttons work. React marks an element once it has taken it over. */
async function waitUntilInteractive(page: Page) {
  await page.waitForFunction(() => {
    const toggle = document.querySelector("[role=switch]");
    return toggle !== null && Object.keys(toggle).some((key) => key.startsWith("__reactProps"));
  });
}

/** Goes to a page and waits until it responds to clicks. */
export async function open(page: Page, path: string) {
  const response = await page.goto(path);
  await waitUntilInteractive(page);
  return response;
}

export async function reload(page: Page) {
  await page.reload();
  await waitUntilInteractive(page);
}

/** A tool in the stack picker. */
export function tile(page: Page, name: string) {
  return page.locator("label").filter({ hasText: name }).first();
}

const keys = { stacks: "stackpager.stacks.v1", comments: "stackpager.comments.v1" };

/** Reads what the app has saved in the browser. */
export function readSaved(page: Page, what: keyof typeof keys) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), keys[what]);
}

/** Replaces what the app has saved. Strings are written as they are, to test broken data. */
export async function writeSaved(page: Page, what: keyof typeof keys, value: unknown) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  await page.evaluate(([key, saved]) => localStorage.setItem(key, saved), [keys[what], text]);
}

export function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}
