import { expect, test } from "@playwright/test";
import { open } from "./open";
import { APPROX_NOTE } from "../../src/lib/site";

// The marker is a button because a `title` tooltip never shows on phones.
test("approx. marker opens and closes its note", async ({ page }) => {
  await open(page, "/nflu/items/moon");
  const marker = page.getByRole("button", { name: /approx/ }).first();
  // Only the approx note: the trust banner is also role="note".
  const note = page.getByRole("note").filter({ hasText: APPROX_NOTE });
  const url = page.url();

  await marker.tap();
  await expect(note).toBeVisible();
  await expect(marker).toHaveAttribute("aria-expanded", "true");
  expect(page.url()).toBe(url); // the tap did not follow a link
  const box = await note.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(375); // fits on a 375px screen

  await marker.tap();
  await expect(note).toBeHidden(); // second tap

  await marker.tap();
  await page.locator("h1").tap();
  await expect(note).toBeHidden(); // tap outside

  await marker.focus();
  await page.keyboard.press("Enter");
  await expect(note).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(note).toBeHidden();
  await expect(marker).toHaveAttribute("aria-expanded", "false");
});
