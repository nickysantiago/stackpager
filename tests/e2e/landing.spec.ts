import { expect, open, test } from "./fixtures";

test("the pager's buttons step through messages", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: "Next message" }).click();
  await expect(page.getByText("MSG 2/4")).toBeVisible();

  await page.getByRole("button", { name: "Previous message" }).click();
  await page.getByRole("button", { name: "Previous message" }).click();
  await expect(page.getByText("MSG 4/4")).toBeVisible();
});

test("a tool link starts a stack with that tool picked", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("link", { name: "Keycloak" }).click();
  await expect(page).toHaveURL("/stacks/new?tools=keycloak");
  await expect(page.getByRole("checkbox", { name: "Keycloak", exact: true })).toBeChecked();
});

test("pager messages fit the screen on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/");
  for (let message = 1; message <= 4; message++) {
    await expect(page.getByText(`MSG ${message}/4`)).toBeVisible();
    const overflow = await page.locator(".font-lcd").evaluate((lcd) => lcd.scrollHeight - lcd.clientHeight);
    expect(overflow, `message ${message}`).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Next message" }).click();
  }
});
