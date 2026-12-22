import type { MetadataRoute } from "next";
import { getGameItems, getGames } from "@/db/queries";
import { siteUrl } from "@/lib/site";

/** Lists every game page and item page so search engines find them. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const entries: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/how-values-work`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/safety`, changeFrequency: "monthly", priority: 0.5 },
  ];
  for (const game of await getGames()) {
    entries.push({ url: `${base}/${game.slug}`, changeFrequency: "daily", priority: 0.9 });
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
