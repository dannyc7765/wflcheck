import { asc, desc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import type { GameConfig } from "@/lib/game-config";
import { compareByValue, type ListItem } from "@/lib/search";
import { getDb } from "./index";
import { games, itemAliases, items, seedValues } from "./schema";

/**
 * All public reads go through these cached functions ("use cache").
 * Results are baked into prerendered pages and served from Vercel's CDN, so a
 * traffic spike hits the cache, not the database.
 *
 * - cacheLife("days"): refresh at most daily on its own.
 * - cacheTag(gameTag): an admin import calls updateTag(gameTag) to refresh at once.
 */

export const gameTag = (gameSlug: string) => `game-${gameSlug}`;

export async function getGames(): Promise<GameConfig[]> {
  "use cache";
  cacheLife("days");
  cacheTag("games");
  const rows = await getDb().select({ config: games.config }).from(games).orderBy(asc(games.id));
  return rows.map((r) => r.config);
}

export async function getGame(gameSlug: string): Promise<GameConfig | null> {
  "use cache";
  cacheLife("days");
  cacheTag("games");
  const [row] = await getDb()
    .select({ config: games.config })
    .from(games)
    .where(eq(games.slug, gameSlug));
  return row?.config ?? null;
}

export type ItemDetail = ListItem & {
  creator: string | null;
  itemType: string | null;
  communitySources: number;
  event: string | null;
  obtainableUntil: string | null;
  observedAt: string | null; // when the current price was seen in-game
};

/**
 * Every active item of a game with its current price (latest seed_values row) and aliases.
 * Items with no recorded sales are included with value null: "no price data yet" is
 * information, and hiding them would make the list look incomplete.
 * Three small queries assembled in JS: a few hundred rows, so clarity beats one clever SQL join.
 */
export async function getGameItems(gameSlug: string): Promise<ItemDetail[]> {
  "use cache";
  cacheLife("days");
  cacheTag(gameTag(gameSlug));

  const db = getDb();
  const [game] = await db.select({ id: games.id }).from(games).where(eq(games.slug, gameSlug));
  if (!game) return [];

  const itemRows = await db.select().from(items).where(eq(items.gameId, game.id));
  const activeItems = itemRows.filter((i) => i.active);

  const aliasRows = await db
    .select({ itemId: itemAliases.itemId, alias: itemAliases.alias })
    .from(itemAliases)
    .where(eq(itemAliases.gameId, game.id));

  // Newest first, so the first row seen per item is its current price.
  const seedRows = await db
    .select({
      itemId: seedValues.itemId,
      value: seedValues.value,
      approx: seedValues.approx,
      observedAt: seedValues.observedAt,
    })
    .from(seedValues)
    .innerJoin(items, eq(items.id, seedValues.itemId))
    .where(eq(items.gameId, game.id))
    .orderBy(desc(seedValues.setAt), desc(seedValues.id));

  const latestSeed = new Map<number, (typeof seedRows)[number]>();
  for (const s of seedRows) if (!latestSeed.has(s.itemId)) latestSeed.set(s.itemId, s);

  const aliasesByItem = new Map<number, string[]>();
  for (const a of aliasRows) {
    aliasesByItem.set(a.itemId, [...(aliasesByItem.get(a.itemId) ?? []), a.alias]);
  }

  return activeItems
    .map((i) => {
      const seed = latestSeed.get(i.id);
      return {
        slug: i.slug,
        name: i.name,
        category: i.category,
        value: seed?.value ?? null,
        approx: seed?.approx ?? false,
        rarity: i.rarity,
        communityRange: i.communityRange,
        demand: i.demand,
        existCount: i.existCount,
        aliases: (aliasesByItem.get(i.id) ?? []).sort(),
        creator: i.creator,
        itemType: i.itemType,
        communitySources: i.communitySources,
        event: i.event,
        obtainableUntil: i.obtainableUntil,
        observedAt: seed?.observedAt ?? null,
      };
    })
    .sort(compareByValue);
}

export async function getItem(gameSlug: string, itemSlug: string): Promise<ItemDetail | null> {
  const all = await getGameItems(gameSlug);
  return all.find((i) => i.slug === itemSlug) ?? null;
}

/**
 * The slim item list sent to the browser (value list, calculator, paste checker).
 * Only what search, pricing and the parser need, so the page payload stays small.
 */
export async function getListItems(gameSlug: string): Promise<ListItem[]> {
  return (await getGameItems(gameSlug)).map((i) => ({
    slug: i.slug,
    name: i.name,
    category: i.category,
    value: i.value,
    approx: i.approx,
    rarity: i.rarity,
    communityRange: i.communityRange,
    demand: i.demand,
    existCount: i.existCount,
    aliases: i.aliases,
  }));
}

/** Newest "seen in-game" date across a game's prices, for "values as of ...". */
export async function getValuesAsOf(gameSlug: string): Promise<string | null> {
  const dates = (await getGameItems(gameSlug)).map((i) => i.observedAt).filter((d): d is string => d !== null);
  return dates.length > 0 ? dates.sort().at(-1)! : null;
}
