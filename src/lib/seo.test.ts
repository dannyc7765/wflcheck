import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatCoins } from "./coins";
import type { GameConfig } from "./game-config";
import { parseItemCsv } from "./item-import";
import { groupByLetter, sameTypeItems, similarValueItems } from "./related";
import { breadcrumbData, calcCopy, guideCopy, homeCopy, itemCopy, itemSummary, siteData, valuesCopy, type PageCopy } from "./seo";
import { SITE_NAME } from "./site";
import { FAIR_BAND } from "./verdict";

const game: GameConfig = JSON.parse(readFileSync("data/games/nflu.json", "utf8"));
const catalog = parseItemCsv(readFileSync("data/nflu-items.csv", "utf8"), game.categories);
if (!catalog.ok) throw new Error("catalog CSV failed to parse");
const items = catalog.rows.map((r) => ({ ...r, value: r.rap, observedAt: r.rapObservedAt }));
const find = (slug: string) => items.find((i) => i.slug === slug)!;

const pages: Record<string, PageCopy> = {
  home: homeCopy(game),
  values: valuesCopy(game, items.length),
  calc: calcCopy(game),
  guide: guideCopy(game),
};

describe("page titles and headings", () => {
  it.each(Object.entries(pages))("%s: full game name, Roblox, and short enough for a search result", (_, copy) => {
    expect(copy.title).toContain("NFL Universe Football");
    expect(copy.heading).toContain("NFL Universe Football");
    expect(copy.description).toContain("NFL Universe Football");
    expect(copy.description).toContain("Roblox");
    expect(`${copy.title} | ${SITE_NAME}`.length).toBeLessThanOrEqual(65);
    expect(copy.description.length).toBeLessThanOrEqual(160);
  });

  it("each page has its own focus", () => {
    expect(pages.home.title).toMatch(/trade.*win, fair or lose/);
    expect(pages.values.title).toMatch(/values/);
    expect(pages.calc.title).toMatch(/calculator/);
    expect(pages.guide.title).toMatch(/^How to trade/);
    for (const [name, copy] of Object.entries(pages)) {
      if (name !== "values") expect(copy.title).not.toMatch(/values/);
      if (name !== "calc") expect(copy.title).not.toMatch(/calculator/);
    }
    for (const field of ["title", "heading", "description"] as const) {
      expect(new Set(Object.values(pages).map((c) => c[field])).size).toBe(4);
    }
  });

  it("never sounds official", () => {
    expect(JSON.stringify([pages, siteData("https://x.test", game)])).not.toMatch(/official/i);
  });
});

describe("item pages", () => {
  it("every title is unique and has the full game name", () => {
    const titles = items.map((i) => itemCopy(game, i).title);
    expect(new Set(titles).size).toBe(items.length);
    expect(itemCopy(game, find("moon")).title).toBe("Moon value in NFL Universe Football");
  });

  it("the summary states the real value, type and date", () => {
    const moon = find("moon");
    const text = itemSummary(game, moon);
    expect(text).toContain(formatCoins(moon.value!));
    expect(text).toContain("Dec 20, 2026");
    const hat = items.find((i) => i.itemType === "hat" && i.value !== null)!;
    expect(itemSummary(game, hat)).toContain("type: hat");
  });

  it("an item with no sales gets no price and no date", () => {
    const text = itemSummary(game, find("griddy"));
    expect(text).toMatch(/no recorded sales/);
    expect(text).not.toMatch(/C\$|20\d\d/);
  });
});

describe("links between items", () => {
  it("every item is linked from another item's page", () => {
    const linked = new Set(items.flatMap((i) => sameTypeItems(i, items).map((r) => r.slug)));
    expect(items.filter((i) => !linked.has(i.slug)).map((i) => i.slug)).toEqual([]);
  });

  it("related items never include the item itself", () => {
    for (const i of items) {
      const related = [...sameTypeItems(i, items), ...similarValueItems(i, items)];
      expect(related.length).toBeGreaterThan(0);
      expect(related.map((r) => r.slug)).not.toContain(i.slug);
    }
  });

  it('"worth about the same" is always inside the fair band', () => {
    const moon = find("moon");
    const similar = similarValueItems(moon, items);
    expect(similar.length).toBeGreaterThan(0);
    for (const i of similar) {
      expect(Math.max(i.value!, moon.value!) / Math.min(i.value!, moon.value!) - 1).toBeLessThanOrEqual(FAIR_BAND);
    }
    expect(similarValueItems(find("griddy"), items)).toEqual([]);
  });

  it("the A-Z index holds every item once", () => {
    const groups = groupByLetter(items);
    expect(groups[0].letter).toBe("0\u20139");
    expect(groups.flatMap((g) => g.items.map((i) => i.slug)).sort()).toEqual(items.map((i) => i.slug).sort());
  });
});

describe("structured data", () => {
  it("describes the site and a free tool, with no ratings or reviews", () => {
    const data = siteData("https://x.test", game);
    expect(data["@graph"].map((n) => n["@type"])).toEqual(["WebSite", "WebApplication"]);
    expect(JSON.stringify(data)).not.toMatch(/aggregateRating|ratingValue|review/i);
  });

  it("numbers the breadcrumbs and uses full URLs", () => {
    const data = breadcrumbData("https://x.test", [{ name: "Home", path: "/" }, { name: "Safety", path: "/safety" }]);
    expect(data.itemListElement.map((e) => [e.position, e.item])).toEqual([[1, "https://x.test"], [2, "https://x.test/safety"]]);
  });
});
