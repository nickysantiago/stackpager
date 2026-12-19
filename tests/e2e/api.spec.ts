import type { Page } from "@playwright/test";
import { NODE } from "./data";
import { expect, open, readSaved, test } from "./fixtures";

// What people see when the API can't be reached, or when its sources are behind.

const changeStatus = (page: Page, source: object) =>
  page.route("**/api/match/summary", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    Object.assign(body.status.sources[0], source);
    await route.fulfill({ response, json: body });
  });

test.describe("when alerts can't be loaded", () => {
  // The browser logs failed requests itself.
  test.use({ allowedConsoleError: /502/ });

  for (const path of ["/stacks", "/alerts", "/stacks/storefront"]) {
    test(`${path} says so, and tries again`, async ({ page }) => {
      await page.route("**/api/match/**", (route) => route.fulfill({ status: 502, json: {} }));
      await open(page, path);
      const error = page.getByRole("alert").filter({ hasText: "Alerts can't be loaded right now" });
      await expect(error).toBeVisible();
      await expect(page.getByText("Can't reach the alert service.")).toBeVisible();
      // "All clear" would be a lie.
      await expect(page.getByText(/All clear|Nothing needs your attention/)).toHaveCount(0);

      await page.unroute("**/api/match/**");
      await error.getByRole("button", { name: "Try again" }).click();
      await expect(error).toHaveCount(0);
      await expect(page.locator("main a[href^='/alerts/']").first()).toBeVisible();
    });
  }

  test("stacks can still be created", async ({ page }) => {
    await page.route("**/api/match/**", (route) => route.fulfill({ status: 502, json: {} }));
    await open(page, "/stacks/new?tools=react");
    await page.getByRole("button", { name: "Continue" }).first().click();
    await page.getByRole("button", { name: "Create stack" }).click();
    await expect(page).toHaveURL("/stacks/react?created=1");
    expect(await readSaved(page, "stacks")).toHaveLength(5);
  });
});

test("warns when a source is behind", async ({ page }) => {
  await changeStatus(page, { late: true, succeeded: "2026-12-01T10:00:00Z" });
  await open(page, "/stacks");
  await expect(page.getByText("No updates from endoflife.date since Dec 1, 2026.")).toBeVisible();
});

test("says when the first collection is still running", async ({ page }) => {
  await changeStatus(page, { late: true, succeeded: null, error: null });
  await open(page, "/stacks");
  await expect(page.getByText("Still collecting the past year of alerts.")).toBeVisible();
});

test("only passes on questions about stacks, without names or addresses", async ({ page, request }) => {
  const sent: string[] = [];
  page.on("request", (one) => one.url().includes("/api/match/") && sent.push(one.postData() ?? ""));
  await open(page, "/stacks/storefront");
  await expect(page.getByText(NODE.title)).toBeVisible();
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.join()).not.toMatch(/Storefront|you@example\.com/);

  expect((await request.post("/api/match/other", { data: {} })).status()).toBe(404);
  expect((await request.post("/api/match/alerts", { data: { stacks: "no" } })).status()).toBe(400);
  expect((await request.get("/api/match/alerts")).status()).toBe(405);
});
