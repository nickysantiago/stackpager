import { MONGODB, NODE, POSTGRES } from "./data";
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
  await expect(page.locator("main").getByRole("status")).toContainText(
    /Checkout <b>API<\/b> is ready.*the most recent vulnerabilities for your stack, from the last 7 days/s,
  );
  await expect(page.getByText("Critical only")).toBeVisible();
  // The MongoDB alert is high, so a stack set to critical only leaves it out.
  await expect(page.getByText("Nothing needs your attention")).toBeVisible();
  await expect(page.getByText(MONGODB.title)).toHaveCount(0);

  await reload(page);
  await expect(page.getByRole("heading", { level: 1, name: /Checkout/ })).toBeVisible();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page).toHaveURL("/stacks/checkout-b-api-b");
  await expect(page.getByText("is ready")).toHaveCount(0);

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

test("a new stack starts with the last 7 days, and stays that way", async ({ page }) => {
  const titles = page.locator("main li h3");
  const heading = page.getByRole("heading", { level: 1 });
  const create = async (name: string, versions: Record<string, string>) => {
    await page.getByLabel("Stack name").fill(name);
    for (const [tool, version] of Object.entries(versions)) await page.getByLabel(`${tool} version`).fill(version);
    await page.getByRole("button", { name: "Continue" }).first().click();
    await page.getByRole("button", { name: "Create stack" }).click();
    await expect(page.getByText(`${name} is ready`)).toBeVisible();
  };

  // Both tools are affected, but PostgreSQL's alert is 20 days old.
  await open(page, "/stacks/new?tools=nodejs,postgresql");
  await create("Orders", { "Node.js": "24.22.3", PostgreSQL: "18.6" });
  await expect(titles).toHaveText([NODE.title]);
  await expect(page.getByRole("button", { name: "Open 1" })).toBeVisible();
  await expect(heading).toContainText("Critical");
  await open(page, "/stacks/new?tools=postgresql");
  await create("Ledger", { PostgreSQL: "18.6" });
  await expect(page.getByText("Nothing needs your attention")).toBeVisible();
  await expect(heading).toContainText("All clear");
  // The graph still has the whole year, and says why the list doesn't.
  await expect(page.getByRole("img", { name: "1 vulnerability published in the last 12 months" })).toBeVisible();
  await expect(page.getByText("Alerts for this stack start on")).toBeVisible();

  // The same on a later visit, and after an edit.
  await open(page, "/stacks/ledger/edit");
  await page.getByLabel("Stack name").fill("Ledger 2");
  await page.getByRole("button", { name: "Save changes" }).first().click();
  await expect(heading).toContainText("Ledger 2");
  await open(page, "/stacks/ledger");
  await expect(page.getByText("Nothing needs your attention")).toBeVisible();
  await expect(heading).toContainText("All clear");

  // Stacks from before keep all of theirs.
  await open(page, "/alerts?tool=nodejs,postgresql&type=vulnerability");
  await expect(titles).toHaveText([NODE.title, POSTGRES.title]);
  await expect(page.locator("main li").filter({ hasText: NODE.title })).toContainText(/Orders.*Storefront/);
  await expect(page.locator("main li").filter({ hasText: POSTGRES.title })).not.toContainText(/Orders|Ledger/);

  // The alert's own page tells the whole story.
  await open(page, `/alerts/${POSTGRES.id}`);
  const ledger = page.locator("main li").filter({ hasText: "Ledger 2" });
  await expect(ledger).toContainText("Not alerted, because it's from before this stack's alerts start");
  await expect(ledger).toContainText("Runs PostgreSQL 18.6, which is affected");
  await expect(ledger.getByRole("button")).toHaveCount(0);
  await expect(ledger.getByRole("link", { name: /Change|Edit/ })).toHaveCount(0);
});
