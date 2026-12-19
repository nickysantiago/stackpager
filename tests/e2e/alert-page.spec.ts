import {
  cveRecords,
  daysAgo,
  DJANGO_RELEASE,
  FASTAPI,
  githubAdvisories,
  LINUX_END,
  MONGODB,
  NEXTJS,
  NGINX_COUNT,
  NODE,
  POSTGRES,
  POSTGRES_OLD,
  POSTGRES_RELEASE,
  REACT,
  shown,
  WINDOWS,
} from "./data";
import { expect, open, reload, test, writeSaved } from "./fixtures";

const pathOf = ({ id }: { id: string }) => `/alerts/${id}`;

test("a vulnerability shows its CVE data, risk and links", async ({ page }) => {
  await open(page, pathOf(NODE));
  const main = page.locator("main");
  for (const text of [
    NODE.cve,
    "Over 99%",
    "CWE-444",
    "Inconsistent Interpretation of HTTP Requests",
    "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    "Upgrade to 24.24.0 or 22.25.0",
    "24.0.0 and later, before 24.24.0",
    "24.24.0, 22.25.0",
    "Red Hat",
  ]) {
    await expect(main.getByText(text).first()).toBeVisible();
  }
  await expect(main).toContainText(`CISA added it to its list of exploited vulnerabilities on ${shown(daysAgo(1))}`);
  await expect(main).toContainText(/ransomware/);
  await expect(main).toContainText("9.8 out of 10");
  await expect(main).toContainText(`EPSS score from ${shown(daysAgo(0))}`);
  // Text from the source is never treated as HTML.
  await expect(main).toContainText("See <script>alert(1)</script> for an example.");
  await expect(page).toHaveTitle(/Request smuggling/);

  const links = await main
    .locator("a[target=_blank]")
    .evaluateAll((all) =>
      all.map((link) => ({ url: (link as HTMLAnchorElement).href, rel: link.getAttribute("rel") })),
    );
  for (const { url, rel } of links) {
    expect(url).toMatch(/^https:\/\//);
    expect(rel, url).toContain("noreferrer");
  }
  // Once, although the record links to it as well.
  expect(links.filter(({ url }) => url === `https://nvd.nist.gov/vuln/detail/${NODE.cve}`)).toHaveLength(1);

  // Long lists are folded.
  await expect(main.getByText("Commit abcdef0 GitHub")).toBeVisible();
  await expect(main.getByText("Commit abcdef7 GitHub")).toBeHidden();
  await main.getByText("Show 3 more").click();
  await expect(main.getByText("Commit abcdef7 GitHub")).toBeVisible();
});

test("a vulnerability with no known attacks, scored with CVSS 4", async ({ page }) => {
  await open(page, pathOf(POSTGRES));
  const main = page.locator("main");
  await expect(main).toContainText("0.4%");
  await expect(main).toContainText("CVSS:4.0");
  await expect(main).toContainText(/Attack vector\s*Network/);
  await expect(main).not.toContainText(/known to (be exploited|have used)/i);
});

test("a vulnerability without any scores says so", async ({ page }) => {
  await open(page, pathOf(REACT));
  const main = page.locator("main");
  await expect(main.getByText("Not rated").first()).toBeVisible();
  await expect(main).toContainText("Not estimated yet.");
  await expect(main).toContainText("Nobody has rated it yet");
  await expect(main).not.toContainText(/CVSS:|out of 10|Attack details/);
});

test("news has no CVE parts", async ({ page }) => {
  await open(page, pathOf(LINUX_END));
  const main = page.locator("main");
  await expect(main).toContainText(/Support ended on \w+ \d+, \d{4}/);
  await expect(main).toContainText("Move to a supported version");
  await expect(main).toContainText("Related links");
  await expect(main).not.toContainText(/CVE|CVSS|Exploit probability|Affected versions/);
});

test("Markdown from GitHub is shown as plain text", async ({ page }) => {
  await open(page, pathOf(NEXTJS));
  await expect(page.locator("main")).toContainText("A page for one visitor can be shown to another.");
  await expect(page.locator("main")).not.toContainText(/[#`]|\*\*/);
});

test("a record with many products shows a few, and the rest on request", async ({ page }) => {
  await open(page, pathOf(WINDOWS));
  await expect(page.getByText("Windows Server 2016")).toBeVisible();
  await expect(page.getByText("Windows 11 Version 25H2")).toBeHidden();
  await page.getByText("Show 2 more").click();
  await expect(page.getByText("Windows 11 Version 25H2")).toBeVisible();
});

test("every alert has a page that ends with comments", async ({ page }) => {
  test.slow();
  const alerts = [
    // The NGINX ones at the end are all alike, so one is enough.
    ...cveRecords.slice(0, 1 - NGINX_COUNT).map((record) => ({
      id: record.cveMetadata.cveId.toLowerCase(),
      title: record.containers.cna.title,
    })),
    ...githubAdvisories.map(({ ghsa_id, summary }) => ({ id: ghsa_id.toLowerCase(), title: summary })),
    LINUX_END,
    POSTGRES_RELEASE,
    DJANGO_RELEASE,
  ];
  for (const { id, title } of alerts) {
    const response = await page.goto(`/alerts/${id}`);
    expect(response!.status(), id).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator("main h2").last(), id).toHaveText(/^Comments/);
    expect(await page.locator("main").innerText(), id).not.toMatch(/undefined|null|NaN|Invalid/);
  }
});

test("a CVE id in capitals works", async ({ page }) => {
  const response = await open(page, `/alerts/${NODE.cve}`);
  expect(response!.status()).toBe(200);
  await page.getByRole("button", { name: "Mark handled in Storefront" }).click();
  await open(page, pathOf(NODE));
  await expect(page.getByRole("button", { name: "Reopen in Storefront" })).toBeVisible();
});

test.describe("an alert that doesn't exist", () => {
  // The browser logs the 404 itself.
  test.use({ allowedConsoleError: /404/ });

  test("is a 404", async ({ page, request }) => {
    // The middle two exist on every JavaScript object, so a careless lookup would find them.
    for (const id of ["nope", "constructor", "__proto__", "..%2Fstatus", "%25"]) {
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
    await open(page, pathOf(NODE));
    await markHandled.click();
    await expect(reopen).toBeVisible();
    await reload(page);
    await expect(reopen).toBeVisible();

    await open(page, "/stacks/storefront");
    await expect(page.getByRole("button", { name: "Handled 1" })).toBeVisible();
    await expect(page.locator("main").getByText(NODE.title)).toHaveCount(0);

    await open(page, pathOf(NODE));
    await reopen.click();
    await expect(markHandled).toBeVisible();
  });

  test("say whether their version is affected", async ({ page }) => {
    await open(page, pathOf(NODE));
    const storefront = page.locator("main li").filter({ hasText: "Storefront" });
    await expect(storefront).toContainText("Runs Node.js 24.22.3, which is affected");
    // Only the fix for its own release line.
    await expect(storefront).toContainText(/Upgrade to 24\.24\.0(?! or)/);

    await open(page, pathOf(POSTGRES_OLD));
    await expect(storefront).toContainText("Runs PostgreSQL 18.6, which isn't affected");
    await expect(storefront.getByRole("button")).toHaveCount(0);
  });

  test("include paused stacks", async ({ page }) => {
    await open(page, pathOf(WINDOWS));
    const stack = page.getByRole("listitem").filter({ hasText: "Legacy intranet" });
    await expect(stack.getByText("Open, monitoring is paused")).toBeVisible();
    await expect(stack.getByText("Enter the full version to find out if that's affected")).toBeVisible();
  });

  test("include stacks that aren't alerted, and say why", async ({ page }) => {
    await open(page, pathOf(NEXTJS));
    await expect(page.getByText("severity is below this stack's setting")).toBeVisible();
    await open(page, pathOf(REACT));
    await expect(page.getByText("nobody has rated its severity yet")).toBeVisible();
    await open(page, pathOf(FASTAPI));
    await expect(page.getByText("from before you added this tool")).toBeVisible();
    await expect(page.getByText("No FastAPI version entered")).toBeVisible();
    await page.getByRole("link", { name: "Edit versions in Reporting API" }).click();
    await expect(page).toHaveURL("/stacks/reporting-api/edit");

    await open(page, pathOf(POSTGRES_RELEASE));
    await expect(page.getByText("this kind of news is off")).toBeVisible();
    await page.getByRole("link", { name: "Change alert settings for Storefront" }).click();
    await expect(page).toHaveURL("/stacks/storefront/edit?step=alerts");
  });

  test("offer to create a stack when none use the tool", async ({ page }) => {
    await open(page, "/alerts");
    await writeSaved(page, "stacks", []);
    await open(page, pathOf(MONGODB));
    await expect(page.getByText("None of your stacks use MongoDB.")).toBeVisible();
    await page.getByRole("link", { name: "Create a stack with MongoDB" }).click();
    await expect(page).toHaveURL("/stacks/new?tools=mongodb");
    await expect(page.getByRole("checkbox", { name: "MongoDB", exact: true })).toBeChecked();
  });
});
