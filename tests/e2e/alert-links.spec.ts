import { expect, open, test } from "./fixtures";

const ALERT_PAGE = /\/alerts\/.+/;

test("clicking anywhere on a row opens the alert", async ({ page }) => {
  await open(page, "/alerts");
  const row = page
    .locator("main li")
    .filter({ has: page.getByRole("heading", { level: 3 }) })
    .first();
  const title = await row.getByRole("heading").innerText();
  const box = await row.boundingBox();
  await page.mouse.click(box!.x + box!.width - 30, box!.y + 12);
  await expect(page).toHaveURL(ALERT_PAGE);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);

  await page.locator("main").getByRole("link", { name: "Alerts", exact: true }).click();
  await expect(page).toHaveURL("/alerts");
});

test("links and buttons inside a row still work", async ({ page, context }) => {
  // Answered here, so the test doesn't need the internet.
  await context.route("https://www.cve.org/**", (route) => route.fulfill({ body: "CVE record" }));
  await open(page, "/alerts");
  const row = page.locator("main li").filter({ hasText: "CVE-2025-55182" }).first();
  const popup = context.waitForEvent("page");
  await row.getByRole("link", { name: /CVE-2025-55182/ }).click();
  await (await popup).waitForURL("https://www.cve.org/CVERecord?id=CVE-2025-55182");

  await row.getByRole("link", { name: "Storefront" }).click();
  await expect(page).toHaveURL("/stacks/storefront");
  const markHandled = page.getByRole("button", { name: "Mark handled" });
  await expect(markHandled.first()).toBeVisible();
  const before = await markHandled.count();
  await markHandled.first().click();
  await expect(markHandled).toHaveCount(before - 1);
  await expect(page).toHaveURL("/stacks/storefront");
});

for (const [where, path] of [
  ["a stack", "/stacks/storefront"],
  ["the dashboard", "/stacks"],
  ["the landing page", "/"],
]) {
  test(`opens from ${where}`, async ({ page }) => {
    await open(page, path);
    const link = page.locator("main a[href^='/alerts/']").first();
    const title = await link.innerText();
    await link.click();
    await expect(page).toHaveURL(ALERT_PAGE);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  });
}

test("opens with the keyboard", async ({ page }) => {
  await open(page, "/alerts");
  await page.locator("main a[href^='/alerts/']").first().focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(ALERT_PAGE);
});
