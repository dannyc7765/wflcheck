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
  await expect(page.locator("section[aria-live]")).toBeVisible();

  await page.getByRole("button", { name: /Swap sides/ }).tap();
  await expect(give.getByRole("button", { name: "Remove Moon" })).toBeHidden();
  await expect(get.getByRole("button", { name: "Remove Moon" })).toBeVisible();

  await page.getByRole("button", { name: "Clear" }).tap();
  await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Clear" })).toBeHidden();
  await expect(page.locator("section[aria-live]")).toBeHidden();
});
