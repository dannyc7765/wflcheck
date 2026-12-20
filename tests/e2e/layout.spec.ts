import { expect, test } from "@playwright/test";
import { open } from "./open";

for (const path of ["/nflu", "/nflu/calc", "/nflu/check"]) {
  test(`no horizontal scroll at 375px: ${path}`, async ({ page }) => {
    await open(page, path);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(375);
  });
}
