import { FASTAPI, LINUX_END, NODE, WINDOWS } from "./data";
import { expect, horizontalOverflow, open, test } from "./fixtures";

/** Each page, with text that shows once its saved data has loaded. */
const pages = [
  ["/", "MSG 1/4"],
  ["/stacks", "Legacy intranet"],
  ["/stacks/new?tools=react,windows,circleci", "Operating system"],
  ["/stacks/new?tools=react&step=alerts", "Critical only"],
  ["/stacks/storefront", "Mark handled"],
  ["/stacks/storefront/edit", "Operating system"],
  ["/stacks/storefront/edit?step=alerts", "Critical only"],
  ["/alerts", NODE.title],
  [`/alerts/${NODE.id}`, "Mark handled"],
  [`/alerts/${WINDOWS.id}`, "Mark handled"],
  [`/alerts/${FASTAPI.id}`, "Edit versions"],
  [`/alerts/${LINUX_END.id}`, "Mark handled"],
];

for (const [path, loaded] of pages) {
  test(`${path} never scrolls sideways`, async ({ page }) => {
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await open(page, path);
      await expect(page.locator("main").getByText(loaded).first()).toBeVisible();
      expect(await horizontalOverflow(page), `${width}px wide`).toBeLessThanOrEqual(0);
      // A panel that's a little too wide eats the margin before anything scrolls.
      const margins = await page
        .locator("main section")
        .evaluateAll((panels) => panels.map((panel) => innerWidth - panel.getBoundingClientRect().right));
      if (path !== "/") expect(Math.min(...margins, 16), `${width}px wide`).toBeGreaterThanOrEqual(16);
    }
  });
}
