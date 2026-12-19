import type { Page } from "@playwright/test";
import { NODE, POSTGRES } from "./data";
import { expect, horizontalOverflow, open, readSaved, reload, test, writeSaved } from "./fixtures";

const ALERT = `/alerts/${NODE.id}`;

const box = (page: Page) => page.getByLabel("Add a comment");
const postButton = (page: Page) => page.getByRole("button", { name: "Post comment" });
/** Each comment has one timestamp. */
const comments = (page: Page) => page.locator("main time");

async function post(page: Page, text: string) {
  await box(page).fill(text);
  await postButton(page).click();
  await expect(box(page)).toHaveValue("");
}

test("stay after a reload, oldest first, on their own alert", async ({ page }) => {
  await open(page, ALERT);
  await expect(page.getByText("Only you can see your comments.")).toBeVisible();
  await post(page, "First");
  await post(page, "Second");
  await reload(page);
  await expect(comments(page)).toHaveCount(2);
  await expect(page.locator("main")).toContainText(/First.*Second/s);

  await open(page, `/alerts/${POSTGRES.id}`);
  // Saved data has loaded once the stacks are there.
  await expect(page.getByRole("button", { name: /(Mark handled|Reopen) in/ }).first()).toBeVisible();
  await expect(comments(page)).toHaveCount(0);
});

test("can't be empty", async ({ page }) => {
  await open(page, ALERT);
  await expect(postButton(page)).toBeDisabled();
  await box(page).fill("   \n ");
  await expect(postButton(page)).toBeDisabled();
});

test("show HTML as plain text", async ({ page }) => {
  await open(page, ALERT);
  await post(page, "Checked <img src=x onerror=alert(1)>\nsecond line");
  const comment = page.getByRole("listitem").filter({ hasText: "second line" });
  await expect(comment.getByText("Checked <img src=x onerror=alert(1)>")).toBeVisible();
  await expect(comment.locator("img")).toHaveCount(0);
});

test("are deleted only after confirming", async ({ page }) => {
  await open(page, ALERT);
  await post(page, "Delete me");
  await post(page, "Leave me");
  const comment = page.getByRole("listitem").filter({ hasText: "Delete me" });
  await comment.getByRole("button", { name: "Delete" }).click();
  await comment.getByRole("button", { name: "Keep" }).click();
  await expect(comments(page)).toHaveCount(2);

  await comment.getByRole("button", { name: "Delete" }).click();
  await comment.getByRole("button", { name: "Delete for good" }).click();
  await expect(comment).toHaveCount(0);
  await reload(page);
  await expect(page.getByText("Leave me")).toBeVisible();
  await expect(comments(page)).toHaveCount(1);
});

test("by someone else are never shown, and never lost", async ({ page }) => {
  await open(page, ALERT);
  await writeSaved(page, "comments", [
    {
      id: "x",
      alertId: NODE.id,
      authorId: "someone-else",
      text: "SECRET NOTE",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ]);
  await reload(page);
  await post(page, "mine");
  await expect(comments(page)).toHaveCount(1);
  expect(await page.content()).not.toContain("SECRET NOTE");
  expect(await readSaved(page, "comments")).toHaveLength(2);
});

test("stop at 2,000 characters, and long words wrap", async ({ page }) => {
  await open(page, ALERT);
  await box(page).fill("x".repeat(1900));
  await expect(page.getByText("100 characters left")).toBeVisible();
  await box(page).press("Control+End");
  await page.keyboard.insertText("y".repeat(300));
  expect(await box(page).inputValue()).toHaveLength(2000);
  await postButton(page).click();
  await expect(comments(page)).toHaveCount(1);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test("survive broken saved data", async ({ page }) => {
  await open(page, ALERT);
  await writeSaved(page, "comments", "{oops");
  await reload(page);
  await post(page, "Still works");
  await expect(comments(page)).toHaveCount(1);
});

test("work over plain http from another machine", async ({ page, baseURL }) => {
  test.skip(new URL(baseURL!).hostname === "localhost", "browsers treat localhost as secure");
  await open(page, ALERT);
  // Browsers turn some APIs off here, such as crypto.randomUUID().
  expect(await page.evaluate(() => isSecureContext)).toBe(false);
  await post(page, "From another machine");
  await reload(page);
  await expect(page.getByText("From another machine")).toBeVisible();
});
