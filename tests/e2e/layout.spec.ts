import { expect, horizontalOverflow, open, test } from "./fixtures";

/** Each page, with text that shows once its saved data has loaded. */
const pages = [
  ["/", "MSG 1/4"],
  ["/stacks", "Legacy intranet"],
  ["/stacks/new?tools=react", "Operating system"],
  ["/stacks/new?tools=react&step=alerts", "Critical only"],
  ["/stacks/storefront", "Mark handled"],
  ["/stacks/storefront/edit", "Operating system"],
  ["/stacks/storefront/edit?step=alerts", "Critical only"],
  ["/alerts", "Memory disclosure through zlib compression"],
  ["/alerts/cve-2025-55182", "Mark handled"],
  ["/alerts/cve-2025-30066", "Reopen"],
  ["/alerts/postgresql-13-eol", "Mark handled"],
];

for (const [path, loaded] of pages) {
  test(`${path} never scrolls sideways`, async ({ page }) => {
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await open(page, path);
      await expect(page.locator("main").getByText(loaded).first()).toBeVisible();
      expect(await horizontalOverflow(page), `${width}px wide`).toBeLessThanOrEqual(0);
    }
  });
}
