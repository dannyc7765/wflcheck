import { expect, test } from "@playwright/test";
import { open } from "./open";

for (const path of ["/nflu", "/nflu/calc", "/nflu/check"]) {
  test(`no horizontal scroll at 375px: ${path}`, async ({ page }) => {
    await open(page, path);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(375);
  });
}

test("security headers are sent", async ({ page }) => {
  const response = await open(page, "/nflu");
  const headers = response!.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");
});

test("value list renders 100 rows first, then more on tap; search covers every item", async ({ page }) => {
  await open(page, "/nflu");
  const rows = page.getByRole("list", { name: "Items" }).getByRole("listitem");
  await expect(rows).toHaveCount(100);
  await page.getByRole("button", { name: /^Show 100 more/ }).tap();
  await expect(rows).toHaveCount(200);
  // An item far down the alphabet is still found by search.
  await page.getByRole("searchbox", { name: "Search items" }).fill("zeus handheld");
  await expect(rows.first()).toContainText("Zeus Handheld Thunderbolt");
});
