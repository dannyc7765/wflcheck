import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "./index";
import { games, items, itemUsageCounts, usageCounts } from "./schema";

export type TopItem = { name: string; week: number; total: number };

/**
 * Raw numbers for /admin/stats. Not cached: one person opens it, and it should be live.
 * All usage rows are read (a handful per day), so the date maths stays in tested code (src/lib/stats.ts).
 */
export async function loadStats(gameSlug: string) {
  const db = getDb();
  const rows = await db
    .select({ event: usageCounts.event, day: usageCounts.day, count: usageCounts.count })
    .from(usageCounts)
    .innerJoin(games, eq(games.id, usageCounts.gameId))
    .where(eq(games.slug, gameSlug));
  const total = sql<number>`sum(${itemUsageCounts.count})::int`;
  const topItems: TopItem[] = await db
    .select({
      name: items.name,
      week: sql<number>`coalesce(sum(${itemUsageCounts.count}) filter (where ${itemUsageCounts.hour} > now() - interval '7 days'), 0)::int`,
      total,
    })
    .from(itemUsageCounts)
    .innerJoin(items, eq(items.id, itemUsageCounts.itemId))
    .innerJoin(games, eq(games.id, items.gameId))
    .where(eq(games.slug, gameSlug))
    .groupBy(items.id)
    .orderBy(desc(total), items.name)
    .limit(20);
  return { rows, topItems };
}
