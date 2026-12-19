import type { Page } from "@playwright/test";
import { expect, open, reload, test } from "./fixtures";

const DARK = "rgb(10, 12, 16)";
const LIGHT = "rgb(244, 245, 248)";

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const toggle = (page: Page) => page.getByRole("switch", { name: "Light mode" });

test("starts dark even if the system prefers light", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, "/");
  expect(await background(page)).toBe(DARK);
  await expect(toggle(page)).not.toBeChecked();
});

test("the toggle is at the top right and applies to every page", async ({ page }) => {
  await open(page, "/");
  const onLanding = await toggle(page).boundingBox();
  expect(onLanding!.x).toBeGreaterThan(1000);
  expect(onLanding!.y).toBeLessThan(64);
  await toggle(page).click();
  expect(await background(page)).toBe(LIGHT);
  await expect(toggle(page)).toBeChecked();

  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/stacks");
  expect(await background(page)).toBe(LIGHT);
  const inApp = await toggle(page).boundingBox();
  expect(inApp!.x).toBeGreaterThan(1200);
  expect(inApp!.y).toBeLessThan(48);
});

test("other tabs follow, without a flash of the wrong theme", async ({ page, context }) => {
  await open(page, "/stacks");
  await toggle(page).click();

  const other = await context.newPage();
  // Records the color from the moment the page has a body, before anything else runs.
  await other.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.body) return;
      (window as any).firstBackground = getComputedStyle(document.documentElement).backgroundColor;
      observer.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  await open(other, "/alerts");
  expect(await other.evaluate(() => (window as any).firstBackground)).toBe(LIGHT);
  await expect(toggle(other)).toBeChecked();

  await toggle(other).press("Space");
  await expect.poll(() => background(page)).toBe(DARK);
  await reload(page);
  expect(await background(page)).toBe(DARK);
});
