import { eq, sql } from "drizzle-orm";
import type { UsageEvent } from "@/lib/usage";
import { getDb } from "./index";
import { games, usageCounts } from "./schema";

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
