import { POSTGRES, POSTGRES_OLD } from "./data";
import { expect, open, readSaved, reload, test, tile, writeSaved } from "./fixtures";

test("a version decides which alerts a stack gets", async ({ page }) => {
  const main = page.locator("main");
  await open(page, "/stacks/new?tools=postgresql");
  await page.getByLabel("Stack name").fill("Orders");
  const version = page.getByLabel("PostgreSQL version");
  await expect(version).toHaveAttribute("placeholder", /^Version, such as \d/);
  await version.fill(" 18.3 ");
  await page.getByRole("button", { name: "Continue" }).first().click();
  await page.getByRole("button", { name: "Create stack" }).click();

  await expect(page).toHaveURL("/stacks/orders?created=1");
  await expect(main.getByText("18.3", { exact: true })).toBeVisible();
  // The alerts here are older than a new stack goes back, so this one gets to start earlier.
  const [{ alertsSince, ...orders }] = await readSaved(page, "stacks");
  expect(alertsSince).toMatch(/^\d{4}-\d\d-\d\d$/);
  await writeSaved(page, "stacks", [orders]);
  await reload(page);
  await expect(main.getByText(POSTGRES.title)).toBeVisible();
  await expect(main.getByText(POSTGRES_OLD.title)).toBeVisible();
  await expect(main.getByText("Upgrade to 18.4")).toBeVisible();

  // After upgrading, what's fixed goes away.
  for (const [upgrade, shown, hidden] of [
    ["18.4", [POSTGRES.title], [POSTGRES_OLD.title]],
    ["18.7", ["Nothing needs your attention"], [POSTGRES.title, POSTGRES_OLD.title]],
  ] as const) {
    await main.getByRole("link", { name: "Edit", exact: true }).first().click();
    await version.fill(upgrade);
    await page.getByRole("button", { name: "Save changes" }).first().click();
    await expect(page).toHaveURL("/stacks/orders?saved=1");
    for (const text of shown) await expect(main.getByText(text).first()).toBeVisible();
    for (const text of hidden) await expect(main.getByText(text)).toHaveCount(0);
  }
});

test("versions are optional, and the stack says what that means", async ({ page }) => {
  await open(page, "/stacks/new?tools=postgresql,redis");
  await page.getByRole("button", { name: "Continue" }).first().click();
  await page.getByRole("button", { name: "Create stack" }).click();
  await expect(page.getByText("PostgreSQL and Redis have no version, so only recent alerts are shown")).toBeVisible();
  await page.getByRole("link", { name: "Add versions" }).click();
  await page.getByLabel("PostgreSQL version").fill("18.7");
  await page.getByLabel("Redis version").fill("8.12.2");
  await page.getByRole("button", { name: "Save changes" }).first().click();
  await expect(page.getByText("Nothing needs your attention")).toBeVisible();
  await expect(page.getByText("no version")).toHaveCount(0);
});

test("a version without a number can't be saved", async ({ page }) => {
  await open(page, "/stacks/new?tools=redis");
  const version = page.getByLabel("Redis version");
  await version.fill("latest");
  await expect(version).toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Continue" }).first().click();
  await expect(page.getByRole("alert").filter({ hasText: "Check the version of Redis" })).toBeVisible();
  await expect(version).toBeFocused();

  // Half a version works, with a hint.
  await version.fill("8");
  await expect(page.getByText(/Enter the full version/)).toBeVisible();
  await version.fill("8.12.2");
  await expect(page.getByText(/Enter the full version/)).toHaveCount(0);
  await page.getByRole("button", { name: "Continue" }).first().click();
  await expect(page).toHaveURL(/step=alerts/);
});

test("the version box comes with the tool, and says when nothing is watched", async ({ page }) => {
  await open(page, "/stacks/new");
  await expect(page.getByLabel("Redis version")).toHaveCount(0);
  await tile(page, "Redis").click();
  await page.getByLabel("Redis version").fill("8.12");
  await expect(page.getByRole("checkbox", { name: "Redis", exact: true })).toBeChecked();
  await tile(page, "Redis").click();
  await expect(page.getByLabel("Redis version")).toHaveCount(0);

  // A cloud service has no version to enter.
  await tile(page, "CircleCI").click();
  await expect(page.getByLabel("CircleCI version")).toHaveCount(0);
  await expect(page.getByText("Not watched yet")).toBeVisible();
});

test("stacks saved before versions existed still work", async ({ page }) => {
  await open(page, "/stacks");
  await writeSaved(page, "stacks", [
    {
      id: "old",
      name: "Old stack",
      toolIds: ["postgresql"],
      rules: { emails: ["a@b.co"], minSeverity: "high", news: [], timing: "instant" },
      paused: false,
      handled: [],
    },
  ]);
  await open(page, "/stacks/old");
  await expect(page.getByText(POSTGRES.title)).toBeVisible();
  const [before] = await readSaved(page, "stacks");
  expect(before.versions).toEqual({});
  expect(before.since.postgresql).toMatch(/^\d{4}-\d\d-\d\d$/);

  // Editing keeps the date for a tool that was already there.
  await writeSaved(page, "stacks", [{ ...before, since: { postgresql: "2026-01-02" } }]);
  await open(page, "/stacks/old/edit");
  await tile(page, "Redis").click();
  await page.getByRole("button", { name: "Save changes" }).first().click();
  await expect(page).toHaveURL("/stacks/old?saved=1");
  const [after] = await readSaved(page, "stacks");
  expect(after.since.postgresql).toBe("2026-01-02");
  expect(after.since.redis).toBe(before.since.postgresql);
  await reload(page);
  await expect(page.getByText(POSTGRES.title)).toBeVisible();
});
