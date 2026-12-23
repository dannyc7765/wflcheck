import { expect, test, type Page } from "@playwright/test";
import { open } from "./open";

async function check(page: Page, trade: string) {
  await page.getByRole("textbox", { name: /Paste your NFLU trade/ }).fill(trade);
  await page.getByRole("button", { name: "Check trade" }).tap();
}
const tile = (page: Page) => page.getByTestId("verdict-tile");

test("the homepage is the paste checker", async ({ page }) => {
  await open(page, "/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Is your NFL Universe Football trade a Win, Fair or Lose?");
  await expect(page.locator("textarea")).toBeInViewport();
  await expect(page.locator("textarea")).toHaveAttribute("placeholder", "Paste a trade post here\u2026");
  await expect(page.getByText("We never ask for your Roblox login.")).toBeInViewport();
  await expect(page.getByRole("navigation", { name: "NFLU tools" }).getByRole("link", { name: "Checker" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("list", { name: "Top 10 by RAP" }).getByRole("listitem")).toHaveCount(10);
  // A fresh database has no checks, so there is nothing honest to show.
  await expect(page.getByRole("heading", { name: "Most checked today" })).toHaveCount(0);
  await expect(page.getByText(/trades checked/)).toHaveCount(0);

  // An empty check does nothing but point at the box.
  await page.getByRole("button", { name: "Check trade" }).tap();
  await expect(page.locator("textarea")).toBeFocused();
});

test("/nflu/check still works and points search engines at the homepage", async ({ page }) => {
  await open(page, "/");
  const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
  await open(page, "/nflu/check");
  await expect(page.locator("textarea")).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical!);
  expect(new URL(canonical!).pathname).toBe("/");
});

for (const [letter, trade] of [
  ["W", "grey evil for neighborly hang"],
  ["F", "moon for moon"],
  ["L", "neighborly hang for grey evil"],
] as const) {
  test(`verdict reveal: ${letter}`, async ({ page }) => {
    await open(page, "/");
    await check(page, trade);
    await expect(tile(page)).toHaveText(letter);
    await expect(tile(page)).toBeInViewport({ ratio: 1 }); // scrolled up to the answer
    await expect(tile(page).locator(".confetti")).toHaveCount(letter === "W" ? 18 : 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
}

test("reduced motion: the verdict appears with no animation and no confetti", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/");
  await check(page, "grey evil for neighborly hang");
  await expect(tile(page)).toHaveText("W");
  await expect(tile(page).locator(".confetti").first()).toBeHidden();
  const animations = await tile(page).evaluate((el) => el.getAnimations({ subtree: true }).length);
  expect(animations).toBe(0);
});

test("the usage counter takes real item slugs and refuses text", async ({ request }) => {
  const post = (data: object) => request.post("/api/nflu/usage", { data: JSON.stringify(data), headers: { "Content-Type": "text/plain" } });
  expect((await post({ event: "paste_check", items: ["moon", "not-a-real-item"] })).status()).toBe(204);
  expect((await post({ event: "paste_check", items: ["my moon for his hang"] })).status()).toBe(400);
});
