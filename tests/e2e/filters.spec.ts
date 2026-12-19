import type { Page } from "@playwright/test";
import { DJANGO_RELEASE, LINUX_END, MONGODB, NGINX_COUNT, NODE, POSTGRES } from "./data";
import { expect, horizontalOverflow, open, reload, test } from "./fixtures";

/** NGINX and the one announcement in Back office, three alerts in Storefront and one in Reporting API. */
const TOTAL = NGINX_COUNT + 5;

const titles = (page: Page) => page.locator("main li h3");
const status = (page: Page, name: string) =>
  page.getByRole("group", { name: "Status" }).getByRole("button", { name: new RegExp(`^${name} \\d+$`) });
const menu = (page: Page, name: string) =>
  page.getByRole("group", { name: "Filters" }).getByRole("button", { name: new RegExp(`^${name}`) });
const option = (page: Page, name: string) => page.getByRole("checkbox", { name: new RegExp(`^${name} \\d+$`) });

test("shows more alerts when asked", async ({ page }) => {
  await open(page, "/alerts");
  await expect(titles(page)).toHaveCount(25);
  await expect(page.getByText(`Showing 25 of ${TOTAL}`)).toBeVisible();
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(titles(page)).toHaveCount(TOTAL);
  await expect(page.getByRole("button", { name: "Show more" })).toHaveCount(0);
});

test("filters by type", async ({ page }) => {
  await open(page, "/alerts");
  await menu(page, "Type").click();
  await expect(option(page, "Vulnerability")).toHaveAccessibleName(`Vulnerability ${TOTAL - 2}`);
  await option(page, "Announcement").check();
  await expect(titles(page)).toHaveText([DJANGO_RELEASE.title]);
  await option(page, "End of life").check();
  await expect(titles(page)).toHaveText([DJANGO_RELEASE.title, LINUX_END.title]);
  await expect(page).toHaveURL("/alerts?type=announcement,end-of-life");
  await expect(status(page, "Open")).toHaveText("Open 2");
});

test("filters by severity, tool and date together, and clears them all", async ({ page }) => {
  await open(page, "/alerts");
  await menu(page, "Severity").click();
  await option(page, "Critical").check();
  await expect(titles(page)).toHaveText([NODE.title]);
  await option(page, "High").check();
  await expect(titles(page)).toHaveCount(25);

  // Only tools from your stacks are offered, and opening one menu closes the other.
  await menu(page, "Tool").click();
  await expect(option(page, "Critical")).toHaveCount(0);
  await expect(option(page, "Svelte")).toHaveCount(0);
  await option(page, "MongoDB").check();
  await option(page, "PostgreSQL").check();
  await expect(titles(page)).toHaveText([MONGODB.title, POSTGRES.title]);
  await expect(menu(page, "Tool")).toHaveText(/PostgreSQL \+1/);

  // MongoDB's is 10 days old, and PostgreSQL's 20.
  await page.getByLabel("Reported").selectOption("Last month");
  await expect(titles(page)).toHaveCount(2);
  await page.getByLabel("Reported").selectOption("Last 7 days");
  await expect(page.getByText("No alerts match these filters.")).toBeVisible();
  await expect(page).toHaveURL("/alerts?severity=critical,high&tool=mongodb,postgresql&reported=7");

  await page.getByRole("group", { name: "Filters" }).getByRole("button", { name: "Clear filters" }).click();
  await expect(titles(page)).toHaveCount(25);
  await expect(page).toHaveURL("/alerts");
});

test("sorts by date and by severity", async ({ page }) => {
  // Without NGINX, so it all fits on one page.
  await open(page, "/alerts?tool=nodejs,postgresql,linux,mongodb");
  await expect(titles(page)).toHaveText([NODE.title, LINUX_END.title, MONGODB.title, POSTGRES.title]);
  await page.getByLabel("Sort").selectOption("Oldest first");
  await expect(titles(page)).toHaveText([POSTGRES.title, MONGODB.title, LINUX_END.title, NODE.title]);
  await page.getByLabel("Sort").selectOption("Most severe first");
  await expect(titles(page)).toHaveText([NODE.title, POSTGRES.title, MONGODB.title, LINUX_END.title]);
  await expect(page).toHaveURL(/sort=severity/);
});

test("stay after a reload, and when coming back from an alert", async ({ page }) => {
  const address = "/alerts?severity=high&tool=mongodb&sort=oldest";
  await open(page, address);
  await reload(page);
  await expect(titles(page)).toHaveText([MONGODB.title]);
  await expect(page.getByLabel("Sort")).toHaveValue("oldest");

  for (const goBack of [
    () => page.goBack(),
    () => page.locator("main").getByRole("link", { name: "Alerts", exact: true }).click(),
  ]) {
    await page.getByRole("link", { name: MONGODB.title }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(MONGODB.title);
    await goBack();
    await expect(page).toHaveURL(address);
    await expect(titles(page)).toHaveText([MONGODB.title]);
  }
});

test("a choice shows right away, and the sidebar link starts over", async ({ page }) => {
  await open(page, "/alerts");
  await menu(page, "Severity").click();
  // Looks at the very next frames, where a late update would show as a checkbox that jumps back.
  const states = await option(page, "Critical").evaluate(async (box: HTMLInputElement) => {
    box.click();
    const seen: boolean[] = [];
    for (let frame = 0; frame < 20; frame++) {
      seen.push(box.checked);
      await new Promise(requestAnimationFrame);
    }
    return seen;
  });
  expect(states).not.toContain(false);
  await expect(page).toHaveURL("/alerts?severity=critical");

  await page.getByRole("navigation").getByRole("link", { name: "Alerts" }).first().click();
  await expect(page).toHaveURL("/alerts");
  await expect(titles(page)).toHaveCount(25);
  await expect(menu(page, "Severity")).toHaveText("Severity");
});

test("nonsense in the address is ignored", async ({ page }) => {
  await open(page, "/alerts?status=__proto__&type=gossip&severity=huge,,high&tool=nope&reported=1e9&sort=constructor");
  await expect(status(page, "Open")).toHaveText(`Open ${NGINX_COUNT + 2}`);
  await expect(menu(page, "Severity")).toHaveText(/High$/);
  await expect(page.getByLabel("Sort")).toHaveValue("newest");
});

test("work on a stack's page, and stay when its notice is dismissed", async ({ page }) => {
  await open(page, "/stacks/storefront?saved=1&type=vulnerability");
  await expect(titles(page)).toHaveText([NODE.title, POSTGRES.title]);
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page).toHaveURL("/stacks/storefront?type=vulnerability");

  const row = page.locator("main li").filter({ hasText: NODE.title });
  await row.getByRole("button", { name: "Mark handled" }).click();
  await expect(titles(page)).toHaveText([POSTGRES.title]);
  await expect(status(page, "Handled")).toHaveText("Handled 1");
  await status(page, "All").click();
  await expect(titles(page)).toHaveText([NODE.title, POSTGRES.title]);
  await expect(row.getByRole("button", { name: "Reopen" })).toBeVisible();
  await status(page, "Handled").click();
  await expect(titles(page)).toHaveText([NODE.title]);
  await expect(page).toHaveURL("/stacks/storefront?status=handled&type=vulnerability");
});

test("menus work with the keyboard, and close like menus do", async ({ page }) => {
  await open(page, "/alerts");
  const severity = menu(page, "Severity");
  await severity.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(option(page, "Critical")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(titles(page)).toHaveText([NODE.title]);
  await page.keyboard.press("Escape");
  await expect(severity).toHaveAttribute("aria-expanded", "false");
  await expect(severity).toBeFocused();

  await severity.click();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(severity).toHaveAttribute("aria-expanded", "false");

  // Tabbing past the last choice.
  await severity.click();
  await option(page, "Not rated").focus();
  await page.keyboard.press("Tab");
  await expect(severity).toHaveAttribute("aria-expanded", "false");
});

test("the whole box of a dropdown can be clicked, and is outlined", async ({ page }) => {
  await open(page, "/alerts");
  for (const name of ["Reported", "Sort"]) {
    const select = page.getByLabel(name);
    const box = select.locator("..");
    const [inner, outer] = [await select.boundingBox(), await box.boundingBox()];
    for (const side of ["x", "y", "width", "height"] as const) {
      expect(Math.abs(inner![side] - outer![side]), `${name}: ${side}`).toBeLessThanOrEqual(1);
    }
    // On the far left, which is where the label is.
    await page.mouse.click(outer!.x + 4, outer!.y + outer!.height / 2);
    await expect(select).toBeFocused();
    await expect(box).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Escape");
  }
});

test("menus fit on a phone", async ({ page }) => {
  for (const width of [360, 640]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page, "/alerts?severity=critical,high&tool=nodejs");
    for (const name of ["Type", "Severity", "Tool"]) {
      await menu(page, name).click();
      const box = await page.getByRole("group", { name, exact: true }).boundingBox();
      expect(box!.x, `${name} at ${width}px`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `${name} at ${width}px`).toBeLessThanOrEqual(width);
      expect(await horizontalOverflow(page), `${name} at ${width}px`).toBeLessThanOrEqual(0);
      // It can cover the next button, when that's on the line below.
      await page.keyboard.press("Escape");
    }
  }
});

test.describe("when a filter can't be applied", () => {
  // The browser logs failed requests itself.
  test.use({ allowedConsoleError: /502/ });

  test("the old list doesn't pretend to be the answer", async ({ page }) => {
    await open(page, "/alerts");
    await expect(titles(page)).toHaveCount(25);
    await page.route("**/api/match/**", (route) => route.fulfill({ status: 502, json: {} }));
    await page.getByLabel("Reported").selectOption("Last 7 days");
    const error = page.getByRole("alert").filter({ hasText: "Alerts can't be loaded right now" });
    await expect(error).toBeVisible();
    await expect(titles(page)).toHaveCount(0);

    await page.unroute("**/api/match/**");
    await error.getByRole("button", { name: "Try again" }).click();
    await expect(titles(page)).toHaveText([NODE.title, DJANGO_RELEASE.title]);
  });
});
