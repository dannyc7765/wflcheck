import { expect, test } from "@playwright/test";
import { open } from "./open";
import { EXAMPLES } from "../../src/lib/checker";

// Each "Try:" button fills the textarea and runs a fresh check. Tapping the textarea
// first copies a real user who typed before trying an example (keyboard open).
test.describe("paste checker examples", () => {
  for (const example of EXAMPLES) {
    test(example, async ({ page }) => {
      await open(page, "/nflu/check");
      await page.locator("textarea").tap();
      await page.getByRole("button", { name: example }).tap();

      await expect(page.locator("textarea")).toHaveValue(example);
      await expect(page.getByRole("heading", { name: "You give" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "You get" })).toBeVisible();
      // Either a verdict, or a prompt to pick between similar items: never nothing.
      await expect(page.locator("section[aria-live]").or(page.getByText(/^Pick the right item for/))).toBeVisible();
    });
  }

  test("an example replaces the previous check", async ({ page }) => {
    await open(page, "/nflu/check");
    await page.getByRole("button", { name: EXAMPLES[2] }).tap();
    await expect(page.getByText(/^Pick the right item for/)).toBeVisible();
    await page.getByRole("button", { name: EXAMPLES[0] }).tap();
    await expect(page.locator("textarea")).toHaveValue(EXAMPLES[0]);
    await expect(page.getByText(/^Pick the right item for/)).toBeHidden();
  });
});
