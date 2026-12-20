import { expect, test } from "@playwright/test";
import { open } from "./open";

const SHARE = "/nflu/t/moon/neighborly-hang";

test("share page and its OG image return 200", async ({ page, request }) => {
  const res = await open(page, SHARE);
  expect(res?.status()).toBe(200);
  await expect(page.locator("section[aria-live]")).toBeVisible();

  // Follow the page's own og:image tag, so a broken link to the image fails too.
  const og = await page.locator('meta[property="og:image"]').first().getAttribute("content");
  expect(og).toBeTruthy();
  const image = await request.get(new URL(og!).pathname + new URL(og!).search);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/png");
});
