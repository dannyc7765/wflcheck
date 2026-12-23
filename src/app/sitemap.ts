import type { MetadataRoute } from "next";
import { getGameItems, getGames } from "@/db/queries";
import { siteUrl } from "@/lib/site";

/**
 * Every public page. Left out on purpose: /<game>/check (same page as the homepage), shared
 * trades (noindex) and /admin. sitemap.test.ts fails when a new page is missing here.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const entries: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/how-values-work`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/safety`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];
  for (const game of await getGames()) {
    entries.push(
      { url: `${base}/${game.slug}`, changeFrequency: "daily", priority: 0.9 },
      { url: `${base}/${game.slug}/calc`, changeFrequency: "monthly", priority: 0.8 },
      { url: `${base}/${game.slug}/how-to-trade`, changeFrequency: "monthly", priority: 0.7 },
    );
    for (const item of await getGameItems(game.slug)) {
      entries.push({
        url: `${base}/${game.slug}/items/${item.slug}`,
        ...(item.observedAt ? { lastModified: item.observedAt } : {}),
        changeFrequency: "daily",
        priority: 0.7,
      });
    }
  }
  return entries;
}
