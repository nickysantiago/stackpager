import { expect, test, tile } from "./fixtures";

// Next's dev server turns away addresses it doesn't know, which leaves a page
// that looks fine but ignores clicks. See allowedDevOrigins in next.config.ts.
test("the dev server works from another machine, with hot reload", async ({ page }) => {
  test.slow();
  let hotReloadMessages = 0;
  page.on("websocket", (socket) => socket.on("framereceived", () => hotReloadMessages++));

  await page.goto("/stacks/new", { timeout: 60_000 });
  await expect(async () => {
    await tile(page, "React").click();
    await expect(page.getByRole("button", { name: "Remove React" })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await expect.poll(() => hotReloadMessages).toBeGreaterThan(0);
});
