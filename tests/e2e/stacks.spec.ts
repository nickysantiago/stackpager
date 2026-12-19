import { daysAgo } from "./data";
import { expect, open, readSaved, reload, test, tile, writeSaved } from "./fixtures";

type SavedStack = { id: string; name: string; toolIds: string[]; rules: object; handled: string[]; paused: boolean };

test("marks alerts handled, reopens them, pauses and deletes", async ({ page }) => {
  await open(page, "/stacks/reporting-api");
  const title = page.getByRole("heading", { level: 1 });
  await page.getByRole("button", { name: "Mark handled" }).first().click();
  await expect(page.getByText("All clear")).toBeVisible();
  await expect(page.getByText("Nothing needs your attention")).toBeVisible();
  await page.getByRole("button", { name: "Handled 1" }).click();
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(page.getByText("You haven't marked any of this stack's alerts as handled.")).toBeVisible();
  await expect(title.getByText("High")).toBeVisible();
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(title.getByText("Paused")).toBeVisible();

  await page.getByRole("button", { name: "Delete stack" }).click();
  await page.getByRole("button", { name: "Keep stack" }).click();
  await page.getByRole("button", { name: "Delete stack" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete stack" }).click();
  await expect(page).toHaveURL("/stacks");
  await expect(page.getByText("Reporting API")).toHaveCount(0);
  await open(page, "/stacks/reporting-api");
  await expect(page.getByText("This stack doesn't exist")).toBeVisible();
});

test("handles having no stacks, and broken saved data", async ({ page }) => {
  await open(page, "/stacks");
  await writeSaved(page, "stacks", []);
  await reload(page);
  await expect(page.getByText("Create your first stack")).toBeVisible();

  await writeSaved(page, "stacks", "{oops");
  await reload(page);
  await expect(page.locator("main").getByText("Storefront")).toBeVisible();
});

test("the chart counts vulnerabilities by month", async ({ page }) => {
  await open(page, "/stacks/storefront");
  const chart = page.getByRole("img", { name: "2 vulnerabilities published in the last 12 months" });
  const months = chart.locator("> div");
  await expect(months).toHaveCount(12);

  // The critical one is 3 days old, so it can be in this month or the one before.
  const isThisMonth = daysAgo(3).slice(0, 7) === daysAgo(0).slice(0, 7);
  await months.nth(isThisMonth ? 11 : 10).hover();
  await expect(chart).toContainText(/1\s*Critical/);
  await months.nth(0).hover();
  await expect(chart).toContainText("Nothing published");
  await page.getByRole("heading", { level: 1 }).hover();
  await expect(chart).not.toContainText("Nothing published");

  // The same with the keyboard, and as a table for screen readers.
  await page.getByRole("button", { name: "Delete stack" }).focus();
  await page.keyboard.press("Tab");
  await expect(chart).toBeFocused();
  await expect(chart).toContainText("so far");
  for (let month = 0; month < 12; month++) await page.keyboard.press("ArrowLeft");
  await expect(chart).toContainText("Nothing published");
  await expect(chart).not.toContainText("so far");
  const rows = page.getByRole("table", { name: "Vulnerabilities by month" }).getByRole("row");
  await expect(rows).toHaveCount(13);

  await open(page, "/stacks");
  await expect(page.getByRole("img", { name: /published in the last 12 months/ })).toHaveCount(4);
});

test.describe("editing", () => {
  const savedStack = async (page: Parameters<typeof readSaved>[0], id: string): Promise<SavedStack> =>
    (await readSaved(page, "stacks")).find((stack: SavedStack) => stack.id === id);

  test("changes alert settings from the stack page", async ({ page }) => {
    await open(page, "/stacks/storefront");
    await page.getByRole("button", { name: "Mark handled" }).first().click();
    const before = await savedStack(page, "storefront");

    await page.getByRole("link", { name: "Edit alert settings" }).click();
    await expect(page).toHaveURL("/stacks/storefront/edit?step=alerts");
    await expect(page.getByRole("radio", { name: /High and above/ })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: /End of life/ })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: /New release/ })).not.toBeChecked();
    await expect(page.getByRole("radio", { name: /As soon as/ })).toBeChecked();

    await page.getByRole("button", { name: "Remove you@example.com" }).click();
    await page.getByLabel("Email addresses").fill("oncall@example.com");
    await page.getByRole("radio", { name: /Medium and above/ }).check();
    await page.getByRole("checkbox", { name: /End of life/ }).uncheck();
    await page.getByRole("checkbox", { name: /New release/ }).check();
    await page.getByRole("radio", { name: /Once a day/ }).check();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL("/stacks/storefront?saved=1");
    await expect(page.locator("main").getByRole("status")).toContainText(
      /Changes saved[\s\S]*8 tools will go to oncall@example\.com\./,
    );

    const after = await savedStack(page, "storefront");
    expect(after.rules).toEqual({
      emails: ["oncall@example.com"],
      minSeverity: "medium",
      news: ["incident", "release"],
      timing: "daily",
    });
    // Everything else stays as it was.
    expect(after.handled).toEqual(before.handled);
    expect(after.name).toBe("Storefront");
    expect([...after.toolIds].sort()).toEqual([...before.toolIds].sort());

    await reload(page);
    for (const text of ["oncall@example.com", "Medium and above", "Incident, New release", "Once a day"]) {
      await expect(page.getByText(text).last()).toBeVisible();
    }
    // Back goes to the stack, not to the form that was just saved.
    await page.goBack();
    await expect(page).toHaveURL("/stacks/storefront");
  });

  test("changes the name and tools, saving from the first section", async ({ page }) => {
    await open(page, "/stacks/legacy-intranet");
    await page.getByRole("link", { name: "Edit", exact: true }).click();
    await expect(page).toHaveURL("/stacks/legacy-intranet/edit");
    await expect(page.getByRole("heading", { level: 1, name: "Edit Legacy intranet" })).toBeVisible();
    await expect(page.getByLabel("Stack name")).toHaveValue("Legacy intranet");
    await expect(page.getByRole("checkbox", { name: /^Windows/ })).toBeChecked();

    await page.getByLabel("Stack name").fill("Intranet");
    await tile(page, "Windows").click();
    await tile(page, "Redis").click();
    await page.getByRole("button", { name: "Save changes" }).first().click();
    await expect(page).toHaveURL("/stacks/legacy-intranet?saved=1");
    await expect(page.getByRole("heading", { level: 1, name: /^Intranet/ })).toBeVisible();
    await expect(page.locator("main").getByRole("status")).toContainText("still paused");

    const saved = await savedStack(page, "legacy-intranet");
    expect([...saved.toolIds].sort()).toEqual(["aspnet", "redis", "sql-server"]);
    expect(saved.paused).toBe(true);
    expect(await readSaved(page, "stacks")).toHaveLength(4);
  });

  test("cancel discards changes", async ({ page }) => {
    await open(page, "/stacks/back-office/edit");
    await page.getByLabel("Stack name").fill("Nope");
    await page.getByRole("link", { name: "Cancel" }).first().click();
    await expect(page).toHaveURL("/stacks/back-office");
    await expect(page.getByRole("heading", { level: 1, name: /Back office/ })).toBeVisible();
  });

  test("a stack still needs a tool and an email", async ({ page }) => {
    await open(page, "/stacks/back-office/edit");
    await page.getByRole("button", { name: "Clear all" }).click();
    await page.getByRole("button", { name: "Save changes" }).first().click();
    await expect(page.getByRole("alert").filter({ hasText: "at least one tool" })).toBeVisible();
    await tile(page, "Django").click();

    await page.getByRole("button", { name: "Alert settings" }).click();
    await page.getByRole("button", { name: "Remove you@example.com" }).click();
    await page.getByRole("button", { name: "Name and tools" }).click();
    await expect(page.getByLabel("Stack name")).toBeVisible();

    // The problem is in the other section, so saving goes there.
    await page.getByRole("button", { name: "Save changes" }).first().click();
    await expect(page).toHaveURL(/step=alerts/);
    await expect(page.getByText("Add at least one email")).toBeVisible();
    await expect(page.getByLabel("Email addresses")).toBeFocused();
    await page.getByLabel("Email addresses").fill("x@y.co");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL("/stacks/back-office?saved=1");
  });

  test("a stack that doesn't exist can't be edited", async ({ page }) => {
    await open(page, "/stacks/ghost/edit");
    await expect(page.getByText("This stack doesn't exist")).toBeVisible();
  });
});
