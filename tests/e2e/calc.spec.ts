import { expect, test, type Page } from "@playwright/test";
import { open } from "./open";

const side = (page: Page, title: string) =>
  page.locator("main section").filter({ has: page.getByRole("heading", { name: title }) });

test("calculator: add, swap sides, clear", async ({ page }) => {
  await open(page, "/nflu/calc");
  const give = side(page, "You give");
  const get = side(page, "You get");

  // Add Moon to "You give" through its search box.
  await give.locator("input[type=search]").fill("moon");
  await give.locator("li button").filter({ hasText: /^Moon/ }).first().tap();
  await expect(give.getByRole("button", { name: "Remove Moon" })).toBeVisible();
  // One side is still empty: a small hint, not a verdict panel full of zeros.
  await expect(page.getByRole("status")).toHaveText("Add what you get \u2191 to see W, F or L");
  await expect(page.getByTestId("verdict-tile")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("approximate");
  await expect(page.locator("main")).not.toContainText(/C\$ 0(?!\d)/);
  await expect(get.getByRole("heading")).toHaveText("You get\u2014");

  await page.getByRole("button", { name: /Swap sides/ }).tap();
  await expect(page.getByRole("status")).toHaveText("Add what you give \u2191 to see W, F or L");
  await expect(give.getByRole("button", { name: "Remove Moon" })).toBeHidden();
  await expect(get.getByRole("button", { name: "Remove Moon" })).toBeVisible();

  await page.getByRole("button", { name: "Clear" }).tap();
  await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Clear" })).toBeHidden();
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("both sides filled but one has no price: the full 'No verdict yet' tile", async ({ page }) => {
  await open(page, "/nflu/calc?give=moon");
  const get = side(page, "You get");
  await get.locator("input[type=search]").fill("1st down cook");
  await get.locator("li button").filter({ hasText: /^1st Down Cook/ }).first().tap();
  await expect(page.getByTestId("verdict-tile")).toHaveText("?");
  await expect(page.getByText("No verdict yet")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/C\$ 0(?!\d)/);
});

test("item page button opens the calculator with that item on the give side", async ({ page }) => {
  await open(page, "/nflu/items/moon");
  await page.getByRole("link", { name: "Check a trade with Moon" }).tap();
  await expect(page).toHaveURL(/\/nflu\/calc\?give=moon$/);
  const give = side(page, "You give");
  const get = side(page, "You get");
  await expect(give.getByRole("button", { name: "Remove Moon" })).toBeVisible();
  await expect(get.getByRole("button", { name: /^Remove / })).toHaveCount(0);

  // From there, one pick gives a verdict.
  await get.locator("input[type=search]").fill("neighborly hang");
  await get.locator("li button").filter({ hasText: /^Neighborly Hang/ }).first().tap();
  await expect(page.getByTestId("verdict-tile")).toHaveText("F");
});

test("a calculator link works when opened directly, and ignores an unknown item", async ({ page }) => {
  await open(page, "/nflu/calc?give=moon");
  await expect(side(page, "You give").getByRole("button", { name: "Remove Moon" })).toBeVisible();
  await open(page, "/nflu/calc?give=not-a-real-item");
  await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "You give" })).toBeVisible();
});
