import { expect, test } from "@playwright/test";
import { open } from "./open";

test("the footer leads to How values are set, filled in from the catalog", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("contentinfo").getByRole("link", { name: "How values are set" }).tap();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How values are set");
  await expect(page.getByText(/Right now \d+ of \d+ NFLU items have a price, last seen in-game on/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
