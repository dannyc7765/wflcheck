import { formatCoins } from "./coins";
import type { GameConfig } from "./game-config";
import type { ListItem } from "./search";
import { LOGIN_PROMISE, SITE_NAME } from "./site";

/**
 * Titles, descriptions and main headings of the pages people find through search, in one
 * file so a test can check that they use the game's full name and don't compete
 * (DECISIONS.md #48). Each page answers one question:
 *   /              is my trade a win, fair or lose?
 *   /nflu          what is everything worth?
 *   /nflu/calc     let me add up both sides myself
 *   how-to-trade   how does trading work?
 *   items/<slug>   what is this one item worth?
 */
export type PageCopy = { title: string; heading: string; description: string };

export function homeCopy(game: GameConfig): PageCopy {
  return {
    title: `${game.name} trade: win, fair or lose?`,
    heading: `Is your ${game.name} trade a Win, Fair or Lose?`,
    description: `Is your ${game.name} trade good? Paste it and see if it's a win, fair or lose (W, F or L). Free ${game.shortName} trade checker for Roblox. No login.`,
  };
}

export function valuesCopy(game: GameConfig, itemCount: number): PageCopy {
  return {
    title: `${game.name} values list: ${itemCount} items`,
    heading: `${game.name} values`,
    description: `See what your ${game.name} items on Roblox are worth. Search ${itemCount} ${game.shortName} items by name, rarity or price. Free values list, no login.`,
  };
}

export function calcCopy(game: GameConfig): PageCopy {
  return {
    title: `${game.name} trade calculator (Roblox)`,
    heading: `${game.name} trade calculator`,
    description: `Pick the items you give and the items you get. The ${game.name} trade calculator adds up both sides for you. Free for Roblox players, no login.`,
  };
}

export function guideCopy(game: GameConfig): PageCopy {
  return {
    title: `How to trade in ${game.name} (Roblox)`,
    heading: `How to trade in ${game.name}`,
    description: `A short guide to trading in ${game.name} on Roblox: find out what your items are worth, check the trade, learn the trade words and stay safe.`,
  };
}

export type ItemFacts = Pick<ListItem, "name" | "value" | "rarity"> & { itemType: string | null; observedAt: string | null };

export function itemCopy(game: GameConfig, item: ItemFacts): PageCopy {
  return {
    title: `${item.name} value in ${game.name}`,
    heading: `${item.name} value`,
    description: `${itemSummary(game, item)} Free ${game.shortName} values, no login.`,
  };
}

/** Item names, dates and prices are only stated when we have them: nothing here is a guess. */
export function itemSummary(game: GameConfig, item: ItemFacts): string {
  const about = [item.rarity, item.itemType && `type: ${item.itemType}`].filter(Boolean).join(", ");
  const subject = about ? `${item.name} (${about})` : item.name;
  if (item.value === null) {
    return `${subject} has no recorded sales in ${game.name} on Roblox yet, so it has no price.`;
  }
  const seen = item.observedAt ? `, as seen in-game on ${formatDay(item.observedAt)}` : "";
  return `${subject} sells for about ${formatCoins(item.value)} on average in ${game.name} on Roblox${seen}.`;
}

/** "2026-12-20" -> "Dec 20, 2026" */
export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

// --- Structured data (schema.org). Only facts that are also visible on the page. ---

export type Crumb = { name: string; path: string };

export function breadcrumbData(base: string, crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: c.path === "/" ? base : `${base}${c.path}`,
    })),
  };
}

/** The site and its tool. No ratings or reviews: we have none, and inventing them is spam. */
export function siteData(base: string, game: GameConfig) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": `${base}/#website`, name: SITE_NAME, url: base, inLanguage: "en" },
      {
        "@type": "WebApplication",
        "@id": `${base}/#app`,
        name: SITE_NAME,
        url: base,
        description: `A free, fan-made trade checker for ${game.name} on Roblox. ${LOGIN_PROMISE}`,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        isPartOf: { "@id": `${base}/#website` },
      },
    ],
  };
}
