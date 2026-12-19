import { MONGODB, NGINX_COUNT } from "./data";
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
  const row = page.locator("main li").filter({ hasText: MONGODB.cve });
  const popup = context.waitForEvent("page");
  await row.getByRole("link", { name: MONGODB.cve }).click();
  await (await popup).waitForURL(`https://www.cve.org/CVERecord?id=${MONGODB.cve}`);

  await row.getByRole("link", { name: "Reporting API" }).click();
  await expect(page).toHaveURL("/stacks/reporting-api");
  const markHandled = page.getByRole("button", { name: "Mark handled" });
  await expect(markHandled.first()).toBeVisible();
  const before = await markHandled.count();
  await markHandled.first().click();
  await expect(markHandled).toHaveCount(before - 1);
  await expect(page).toHaveURL("/stacks/reporting-api");
});

for (const [where, path] of [
  ["a stack", "/stacks/storefront"],
  ["the dashboard", "/stacks"],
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

test("filters the list, and shows more when asked", async ({ page }) => {
  await open(page, "/alerts");
  const rows = page.locator("main li h3");
  const filter = (name: string) => page.getByRole("button", { name: new RegExp(`^${name} \\d+$`) });
  await expect(rows).toHaveCount(25);
  await page.getByRole("button", { name: "Show more" }).click();
  // NGINX, plus two vulnerabilities and one end of support in Storefront, and one in Reporting API.
  const total = NGINX_COUNT + 4;
  await expect(rows).toHaveCount(total);
  await expect(page.getByRole("button", { name: "Show more" })).toHaveCount(0);

  await expect(filter("Open")).toHaveText(`Open ${total}`);
  await expect(filter("Vulnerabilities")).toHaveText(`Vulnerabilities ${total - 1}`);
  await filter("News").click();
  await expect(rows).toHaveCount(1);
  await expect(page.locator("main li").getByText("End of life")).toBeVisible();
  await filter("All").click();
  await expect(rows).toHaveCount(25);
});
