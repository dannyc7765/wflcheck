import { expect, test, type Page } from "@playwright/test";
import { open } from "./open";

// What a search engine sees: the HTML as sent, before any JavaScript or tap.
const SITE = "http://localhost:3100";

const PAGES = [
  { path: "/", title: "NFL Universe Football trade: win, fair or lose? | WFLCheck", h1: "Is your NFL Universe Football trade a Win, Fair or Lose?" },
  { path: "/nflu", title: /^NFL Universe Football values list: \d+ items \| WFLCheck$/, h1: "NFL Universe Football values" },
  { path: "/nflu/calc", title: "NFL Universe Football trade calculator (Roblox) | WFLCheck", h1: "NFL Universe Football trade calculator" },
  { path: "/nflu/how-to-trade", title: "How to trade in NFL Universe Football (Roblox) | WFLCheck", h1: "How to trade in NFL Universe Football" },
  { path: "/nflu/items/moon", title: "Moon value in NFL Universe Football | WFLCheck", h1: "Moon value" },
  { path: "/how-values-work", title: "How values are set | WFLCheck", h1: "How values are set" },
  { path: "/safety", title: "Trading safety tips | WFLCheck", h1: "Trade safely" },
  { path: "/privacy", title: "Privacy | WFLCheck", h1: "Privacy" },
];

const jsonLd = async (page: Page) =>
  (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t));

for (const { path, title, h1 } of PAGES) {
  test(`title, heading, canonical and indexing: ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
    const canonicals = page.locator('link[rel="canonical"]');
    await expect(canonicals).toHaveCount(1);
    await expect(canonicals).toHaveAttribute("href", path === "/" ? SITE : `${SITE}${path}`);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0); // no noindex
  });
}

test("the sitemap has every main page and item, and each one is its own canonical", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(new Set(urls).size).toBe(urls.length);
  for (const { path } of PAGES) expect(urls).toContain(path === "/" ? SITE : `${SITE}${path}`);
  expect(urls.filter((u) => u.includes("/check") || u.includes("/t/") || u.includes("/admin"))).toEqual([]);

  const wrong: string[] = [];
  const queue = [...urls];
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let url = queue.pop(); url; url = queue.pop()) {
        const response = await request.get(url);
        const html = await response.text();
        const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
        if (response.status() !== 200 || canonical !== url || /name="robots"[^>]*noindex/.test(html)) wrong.push(url);
      }
    }),
  );
  expect(wrong).toEqual([]);
});

test("pages that shouldn't be in Google say so", async ({ request }) => {
  for (const path of ["/nflu/t/moon/neighborly-hang", "/admin", "/admin/stats"]) {
    expect(await (await request.get(path)).text(), path).toMatch(/<meta name="robots" content="noindex/);
  }
  expect((await request.get("/nflu/items/not-a-real-item")).status()).toBe(404);
});

test("every item is a normal link in the value list's HTML", async ({ request }) => {
  const html = await (await request.get("/nflu")).text();
  const linked = new Set([...html.matchAll(/<a [^>]*href="\/nflu\/items\/([^"]+)"/g)].map((m) => m[1]));
  const xml = await (await request.get("/sitemap.xml")).text();
  const slugs = [...xml.matchAll(/\/nflu\/items\/([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(slugs.length).toBeGreaterThan(700);
  expect(slugs.filter((s) => !linked.has(s))).toEqual([]);
});

test("the A–Z index opens on tap and leads to an item", async ({ page }) => {
  await open(page, "/nflu");
  await page.locator("summary").filter({ hasText: /^M/ }).tap();
  await page.getByRole("link", { name: "Moonflower", exact: true }).last().tap();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Moonflower value");
});

test("structured data matches the page and has no ratings", async ({ page }) => {
  await page.goto("/");
  const [site] = await jsonLd(page);
  expect(site["@graph"].map((n: { "@type": string }) => n["@type"])).toEqual(["WebSite", "WebApplication"]);
  expect(JSON.stringify(site)).not.toMatch(/aggregateRating|review/i);

  await page.goto("/nflu/items/moon");
  const [crumbs] = await jsonLd(page);
  expect(crumbs["@type"]).toBe("BreadcrumbList");
  const visible = await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("listitem").allInnerTexts();
  expect(crumbs.itemListElement.map((e: { name: string }) => e.name)).toEqual(visible.map((t) => t.replace("›", "").trim()));
  expect(crumbs.itemListElement.at(-1).item).toBe(`${SITE}/nflu/items/moon`);
});

test("the item page states value and date, and links to related items", async ({ page }) => {
  await open(page, "/nflu/items/moon");
  await expect(page.locator("main")).toContainText(/Moon \(Ruby.*\) sells for about C\$ [\d.,]+[MK]? on average in NFL Universe Football on Roblox, as seen in-game on \w+ \d+, 20\d\d\./);
  await expect(page.getByRole("list", { name: "Worth about the same" }).getByRole("link").first()).toBeVisible();
});

for (const height of [812, 553]) {
  // 553: an iPhone SE with Safari's bars showing.
  test(`the paste box and Check button fit on a 375x${height} screen`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height });
    await open(page, "/");
    await expect(page.locator("textarea")).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Check trade" })).toBeInViewport({ ratio: 1 });
  });
}

test("the guide and the safety page both warn about a middleman the other trader picks", async ({ page }) => {
  // "check the rules": nobody has confirmed that moderators still act as middlemen.
  const advice =
    "Don\u2019t go first with a stranger. Before a big trade, check the rules in the official NFLU Discord to see if moderators can be the middleman. " +
    "Never use a middleman the other trader picks, because they could be working together.";
  for (const path of ["/nflu/how-to-trade", "/safety"]) {
    await page.goto(path);
    await expect(page.locator("main")).toContainText(advice);
  }
});

test("the homepage explains itself below the tool, and the guide links on", async ({ page }) => {
  await open(page, "/");
  for (const name of ["What this site does", "How to check a trade", "What W, F and L mean", "What RAP means"]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  }
  expect((await page.locator("main").innerText()).match(/Football Universe/g)).toHaveLength(1);
  await page.locator("main").getByRole("link", { name: "how to trade in NFL Universe Football" }).tap();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How to trade in NFL Universe Football");
  const main = page.locator("main");
  for (const href of ["/", "/nflu", "/nflu/calc", "/safety"]) await expect(main.locator(`a[href="${href}"]`).first()).toBeVisible();
  await expect(main.locator('a[href^="/nflu/items/"]').first()).toBeVisible();
});
