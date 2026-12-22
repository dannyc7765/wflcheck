import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { UsageEvent } from "@/lib/usage-events";
import { getDb } from "./index";
import { games, items, itemUsageCounts, usageCounts } from "./schema";

/**
 * Adds 1 to today's counter in a single atomic upsert
 * (INSERT ... ON CONFLICT DO UPDATE SET count = count + 1), so two requests at
 * the same moment can't lose an increment. Returns false for an unknown game.
 */
export async function incrementUsage(gameSlug: string, event: UsageEvent, day: string) {
  const db = getDb();
  const [game] = await db.select({ id: games.id }).from(games).where(eq(games.slug, gameSlug));
  if (!game) return false;
  await db
    .insert(usageCounts)
    .values({ gameId: game.id, event, day, count: 1 })
    .onConflictDoUpdate({
      target: [usageCounts.gameId, usageCounts.event, usageCounts.day],
      set: { count: sql`${usageCounts.count} + 1` },
    });
  return true;
}

/**
 * Adds 1 to this hour's counter of each item. Slugs that aren't items of the game are
 * dropped, so a hand-made request can't create rows for anything but real items.
 * Rows are written in id order: two requests upserting the same items in opposite
 * orders would otherwise be able to deadlock each other.
 */
export async function incrementItemChecks(gameSlug: string, slugs: string[], hour: string) {
  if (slugs.length === 0) return;
  const db = getDb();
  const rows = await db
    .select({ id: items.id })
    .from(items)
    .innerJoin(games, eq(games.id, items.gameId))
    .where(and(eq(games.slug, gameSlug), inArray(items.slug, slugs)))
    .orderBy(asc(items.id));
  if (rows.length === 0) return;
  await db
    .insert(itemUsageCounts)
    .values(rows.map((r) => ({ itemId: r.id, hour, count: 1 })))
    .onConflictDoUpdate({
      target: [itemUsageCounts.itemId, itemUsageCounts.hour],
      set: { count: sql`${itemUsageCounts.count} + 1` },
    });
}
