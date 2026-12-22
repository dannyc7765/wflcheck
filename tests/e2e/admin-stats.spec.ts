import { expect, test } from "@playwright/test";
import { E2E_ADMIN_TOKEN } from "./admin-token";
import { open } from "./open";

test("/admin/stats shows nothing without the token, and the counters with it", async ({ page, request }) => {
  await request.post("/api/nflu/usage", { data: '{"event":"paste_check","items":["moon"]}', headers: { "Content-Type": "text/plain" } });
  await open(page, "/admin/stats");
  await expect(page.getByRole("table")).toHaveCount(0);

  await page.getByLabel("Admin token").fill("wrong token");
  await page.getByRole("button", { name: "Show stats" }).tap();
  await expect(page.getByText("Wrong admin token.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);

  await page.getByLabel("Admin token").fill(E2E_ADMIN_TOKEN);
  await page.getByRole("button", { name: "Show stats" }).tap();
  await expect(page.getByText(/^[\d,]+ trades? checked since \w{3} \d+, \d{4}$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy line" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Uses" }).getByRole("row", { name: /Paste checks/ })).toHaveText(/[1-9]/);
  await expect(page.getByRole("table", { name: "Top items by paste checks" }).getByRole("cell", { name: "Moon", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
