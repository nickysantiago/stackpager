import { sampleAlerts } from "../../frontend/src/lib/alerts";
import { expect, open, reload, test, writeSaved } from "./fixtures";

const REACT = "/alerts/cve-2025-55182";

test("a vulnerability shows its CVE data, risk and links", async ({ page }) => {
  await open(page, REACT);
  const main = page.locator("main");
  for (const text of [
    "CVE-2025-55182",
    "Over 99%",
    "CWE-502",
    "Deserialization of Untrusted Data",
    "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H",
    "19.2.1, 19.1.2, 19.0.1",
  ]) {
    await expect(main.getByText(text).first()).toBeVisible();
  }
  await expect(main).toContainText(/Attackers are known to have used this\..*Dec 5, 2025.*ransomware/s);
  await expect(main).toContainText("10.0 out of 10");
  await expect(page).toHaveTitle(/React/);

  const links = await main
    .locator("a[target=_blank]")
    .evaluateAll((all) => all.map((link) => ({ url: (link as HTMLAnchorElement).href, rel: link.getAttribute("rel") })));
  expect(links.length).toBeGreaterThanOrEqual(8);
  for (const { url, rel } of links) {
    expect(url).toMatch(/^https:\/\//);
    expect(rel, url).toContain("noreferrer");
  }
  expect(links.map(({ url }) => url)).toContain("https://nvd.nist.gov/vuln/detail/CVE-2025-55182");
});

test("a vulnerability with no known attacks, scored with CVSS 4", async ({ page }) => {
  await open(page, "/alerts/cve-2025-66412");
  const main = page.locator("main");
  await expect(main).toContainText("0.4%");
  await expect(main).toContainText("CVSS:4.0");
  await expect(main).toContainText(/Attack vector\s*Network/);
  await expect(main).not.toContainText(/known to (be exploited|have used)/i);
});

test("news has no CVE parts", async ({ page }) => {
  await open(page, "/alerts/postgresql-13-eol");
  const main = page.locator("main");
  await expect(main).toContainText(/Support ended\s*Nov 13, 2025/);
  await expect(main).toContainText("Related links");
  await expect(main).not.toContainText(/CVE|CVSS|Exploit probability/);
});

test("every alert has a page that ends with comments", async ({ page }) => {
  test.slow();
  expect(sampleAlerts.length).toBeGreaterThan(0);
  for (const { id, title } of sampleAlerts) {
    const response = await page.goto(`/alerts/${id}`);
    expect(response!.status(), id).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator("main h2").last(), id).toHaveText(/^Comments/);
    expect(await page.locator("main").innerText(), id).not.toMatch(/undefined|NaN|Invalid/);
  }
});

test("a CVE id in capitals works", async ({ page }) => {
  const response = await open(page, "/alerts/CVE-2025-55182");
  expect(response!.status()).toBe(200);
});

test.describe("an alert that doesn't exist", () => {
  // The browser logs the 404 itself.
  test.use({ allowedConsoleError: /404/ });

  test("is a 404", async ({ page, request }) => {
    // The last two exist on every JavaScript object, so a careless lookup would find them.
    for (const id of ["nope", "constructor", "__proto__"]) {
      expect((await request.get(`/alerts/${id}`)).status(), id).toBe(404);
    }
    await page.goto("/alerts/nope");
    await expect(page.getByText("This alert doesn't exist")).toBeVisible();
  });
});

test.describe("affected stacks", () => {
  test("can be marked handled and reopened", async ({ page }) => {
    const markHandled = page.getByRole("button", { name: "Mark handled in Storefront" });
    const reopen = page.getByRole("button", { name: "Reopen in Storefront" });
    await open(page, REACT);
    await markHandled.click();
    await expect(reopen).toBeVisible();
    await reload(page);
    await expect(reopen).toBeVisible();

    await open(page, "/stacks/storefront");
    await expect(page.getByRole("button", { name: /Show \d+ handled/ })).toBeVisible();

    await open(page, REACT);
    await reopen.click();
    await expect(markHandled).toBeVisible();
  });

  test("include paused stacks", async ({ page }) => {
    await open(page, "/alerts/windows-10-eol");
    const stack = page.getByRole("listitem").filter({ hasText: "Legacy intranet" });
    await expect(stack.getByText("Open, monitoring is paused")).toBeVisible();
  });

  test("include stacks whose settings leave the alert out, and say why", async ({ page }) => {
    await open(page, "/alerts");
    await writeSaved(page, "stacks", [
      {
        id: "a",
        name: "Only critical",
        toolIds: ["angular", "postgresql"],
        rules: { emails: ["a@b.co"], minSeverity: "critical", news: [], timing: "instant" },
        paused: false,
        handled: [],
      },
    ]);
    await open(page, "/alerts/postgresql-18");
    await expect(page.getByText("this kind of news is off")).toBeVisible();
    await open(page, "/alerts/cve-2025-66412");
    await expect(page.getByText("severity is below this stack's setting")).toBeVisible();
    await page.getByRole("link", { name: "Change alert settings for Only critical" }).click();
    await expect(page).toHaveURL("/stacks/a/edit?step=alerts");
  });

  test("offer to create a stack when none use the tool", async ({ page }) => {
    await open(page, "/alerts");
    await writeSaved(page, "stacks", []);
    await open(page, REACT);
    await expect(page.getByText("None of your stacks use React.")).toBeVisible();
    await page.getByRole("link", { name: "Create a stack with React" }).click();
    await expect(page).toHaveURL("/stacks/new?tools=react");
    await expect(page.getByRole("checkbox", { name: "React", exact: true })).toBeChecked();
  });
});
