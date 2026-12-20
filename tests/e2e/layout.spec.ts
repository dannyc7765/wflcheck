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
