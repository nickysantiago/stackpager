import { MONGODB } from "./data";
import { expect, open, reload, test, tile } from "./fixtures";

test("creates a stack that is still there after a reload", async ({ page }) => {
  await open(page, "/stacks");
  await page.getByRole("link", { name: "Create stack" }).click();
  await expect(page).toHaveURL("/stacks/new");
  for (const category of ["Frontend", "Backend", "Operating system", "Database", "Auth", "CI/CD"]) {
    await expect(page.getByRole("group", { name: category, exact: true })).toBeVisible();
  }

  // The name comes before the tools.
  const name = page.getByLabel("Stack name");
  const nameBox = await name.boundingBox();
  const searchBox = await page.getByLabel("Search tools").boundingBox();
  expect(nameBox!.y).toBeLessThan(searchBox!.y);

  await name.fill("Checkout <b>API</b>");
  for (const tool of ["React", "Django", "MongoDB", "Redis"]) await tile(page, tool).click();
  await page.getByRole("button", { name: "Continue" }).first().click();
  await expect(page).toHaveURL(/step=alerts/);
  await expect(name).toHaveCount(0);
  const preview = page.getByRole("region", { name: "Email preview" });
  await expect(preview.getByText("Checkout <b>API</b>", { exact: true })).toBeVisible();

  const emails = page.getByLabel("Email addresses");
  await emails.fill("nope");
  await emails.press("Enter");
  await expect(page.getByText("Enter a full address")).toBeVisible();
  await emails.fill("ops@example.com");
  await emails.press("Enter");
  // Left in the box without pressing Enter, it should still be saved.
  await emails.fill("sec@example.com");
  // The last email these settings would have sent.
  await expect(preview.getByText(`High: ${MONGODB.title}`)).toBeVisible();
  await page.getByRole("radio", { name: /Once a day/ }).check();
  await expect(preview.getByText("1 new alert today")).toBeVisible();
  await page.getByRole("radio", { name: /Critical only/ }).check();
  await expect(preview.getByText("there's nothing to preview")).toBeVisible();

  await page.getByRole("button", { name: "Create stack" }).click();
  await expect(page).toHaveURL("/stacks/checkout-b-api-b?created=1");
  await expect(page.locator("main").getByRole("status")).toContainText(
    /4 tools.*you@example\.com, ops@example\.com, and sec@example\.com/s,
  );
  await expect(page.getByText("Critical only")).toBeVisible();
  // The MongoDB alert is high, so a stack set to critical only leaves it out.
  await expect(page.getByText("Nothing needs your attention")).toBeVisible();
  await expect(page.getByText(MONGODB.title)).toHaveCount(0);

  await reload(page);
  await expect(page.getByRole("heading", { level: 1, name: /Checkout/ })).toBeVisible();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page).toHaveURL("/stacks/checkout-b-api-b");
  await expect(page.getByText("Stack created")).toHaveCount(0);

  await open(page, "/stacks");
  await expect(page.locator("main ul > li h2").first()).toHaveText("Checkout <b>API</b>");
});

test("can't continue with nothing picked", async ({ page }) => {
  await open(page, "/stacks/new");
  const error = page.getByRole("alert").filter({ hasText: "at least one tool" });
  await page.getByRole("button", { name: "Continue" }).first().click();
  await expect(error).toBeVisible();
  await tile(page, "Vue").click();
  await expect(error).toHaveCount(0);

  await open(page, "/stacks/new?step=alerts");
  await expect(page.getByLabel("Search tools")).toBeVisible();
});

test("going back and forward keeps tools and settings", async ({ page }) => {
  await open(page, "/stacks/new?tools=react,redis,bogus");
  await page.getByLabel("Stack name").fill("Mine");
  await page.getByRole("button", { name: "Continue" }).first().click();
  await page.getByRole("radio", { name: /Once a day/ }).check();

  await page.goBack();
  await expect(page.getByLabel("Stack name")).toHaveValue("Mine");
  await expect(page.getByRole("checkbox", { name: "React", exact: true })).toBeChecked();
  await tile(page, "Vue").click();

  await page.goForward();
  await expect(page.getByRole("radio", { name: /Once a day/ })).toBeChecked();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Vue", exact: true })).toBeChecked();
});

test("an empty name uses the tool names, and an email is required", async ({ page }) => {
  await open(page, "/stacks/new");
  const name = page.getByLabel("Stack name");
  await expect(name).toHaveAttribute("placeholder", "Storefront");
  await name.fill("   ");
  await tile(page, "React").click();
  await tile(page, "Redis").click();
  await expect(name).toHaveAttribute("placeholder", "React + Redis");
  await page.getByRole("button", { name: "Continue" }).first().click();

  await page.getByRole("button", { name: "Remove you@example.com" }).click();
  await page.getByRole("button", { name: "Create stack" }).click();
  await expect(page.getByText("Add at least one email")).toBeVisible();
  await page.getByLabel("Email addresses").fill("a@b.co");
  await page.getByRole("button", { name: "Create stack" }).click();
  await expect(page).toHaveURL("/stacks/react-redis?created=1");
  await expect(page.getByRole("heading", { level: 1, name: /React \+ Redis/ })).toBeVisible();
});

test("searches tools by language and clears the search", async ({ page }) => {
  await open(page, "/stacks/new");
  const search = page.getByLabel("Search tools");
  const tools = page.getByRole("checkbox");
  await search.fill("python");
  await expect(tools).toHaveCount(3);

  await search.fill("cobol");
  await expect(page.getByText("No tools match")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect.poll(() => tools.count()).toBeGreaterThan(50);

  // Category links also leave the search.
  await search.fill("cobol");
  await page.getByRole("link", { name: "Auth", exact: true }).click();
  await expect(page.getByRole("group", { name: "Auth", exact: true })).toBeVisible();
});

test("picks a tool with the keyboard", async ({ page }) => {
  await open(page, "/stacks/new");
  await page.getByRole("checkbox", { name: "React", exact: true }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Remove React" })).toBeVisible();
});

test("a stack named New doesn't clash with the create page", async ({ page }) => {
  await open(page, "/stacks/new?tools=react");
  await page.getByLabel("Stack name").fill("New");
  await page.getByRole("button", { name: "Continue" }).first().click();
  await page.getByRole("button", { name: "Create stack" }).click();
  await expect(page).toHaveURL("/stacks/new-2?created=1");
  await expect(page.getByRole("heading", { level: 1, name: /^New/ })).toBeVisible();
});
