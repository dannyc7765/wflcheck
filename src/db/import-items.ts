import { and, desc, eq, inArray } from "drizzle-orm";
import type { ExistingItem } from "@/lib/import-plan";
import type { ItemRow } from "@/lib/item-import";
import { getDb } from "./index";
import { games, itemAliases, items, seedValues } from "./schema";

export type ImportSummary = {
  created: number;
  updated: number;
  valuesChanged: number;
  removed: number;
  valueRowsReset: number;
};

export type ImportOptions = {
  /** Delete items that aren't in the file (cascades to their aliases and values). Default: keep them. */
  removeMissing?: boolean;
  /**
   * Delete the game's whole value history first. Only for a change of scale
   * (the old sample values were community numbers like "12", the new ones are
   * coins), so old and new numbers never sit in one history.
   */
  resetValues?: boolean;
};

type Reader = Pick<ReturnType<typeof getDb>, "select">;

/**
 * Current items of a game, in the shape planImport() needs. SELECTs only;
 * pass a read-only transaction to make that guaranteed by the database.
 */
export async function loadExistingItems(gameSlug: string, db: Reader = getDb()): Promise<ExistingItem[]> {
  const [game] = await db.select({ id: games.id }).from(games).where(eq(games.slug, gameSlug));
  if (!game) throw new Error(`Unknown game "${gameSlug}". Run npm run db:setup first.`);

  const itemRows = await db
    .select({ id: items.id, slug: items.slug, name: items.name })
    .from(items)
    .where(eq(items.gameId, game.id));
  const aliasRows = await db
    .select({ itemId: itemAliases.itemId, alias: itemAliases.alias })
    .from(itemAliases)
    .where(eq(itemAliases.gameId, game.id));
  const seedRows = await db
    .select({ itemId: seedValues.itemId, value: seedValues.value })
    .from(seedValues)
    .innerJoin(items, eq(items.id, seedValues.itemId))
    .where(eq(items.gameId, game.id))
    .orderBy(desc(seedValues.setAt), desc(seedValues.id));

  const latest = new Map<number, number>();
  for (const s of seedRows) if (!latest.has(s.itemId)) latest.set(s.itemId, s.value);

  return itemRows.map((i) => ({
    slug: i.slug,
    name: i.name,
    aliases: aliasRows.filter((a) => a.itemId === i.id).map((a) => a.alias),
    value: latest.get(i.id) ?? null,
  }));
}

/**
 * Writes already-validated rows for one game, all-or-nothing in one transaction.
 * - Items are matched by slug: new slugs are created, existing ones updated.
 * - An item's aliases are replaced by the CSV's list.
 * - A new seed_values row is added only when the price (or its approx flag) changed.
 *   Items with no recorded sales get no row: unknown is not 0.
 * - Items missing from the CSV are left alone unless removeMissing is set.
 */
export async function importItems(
  gameSlug: string,
  rows: ItemRow[],
  options: ImportOptions = {},
): Promise<ImportSummary> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [game] = await tx.select().from(games).where(eq(games.slug, gameSlug));
    if (!game) throw new Error(`Unknown game "${gameSlug}". Run npm run db:setup first.`);

    const summary: ImportSummary = { created: 0, updated: 0, valuesChanged: 0, removed: 0, valueRowsReset: 0 };
    const gameItems = await tx.select({ id: items.id, slug: items.slug }).from(items).where(eq(items.gameId, game.id));

    if (options.resetValues && gameItems.length > 0) {
      const deleted = await tx
        .delete(seedValues)
        .where(inArray(seedValues.itemId, gameItems.map((i) => i.id)))
        .returning({ id: seedValues.id });
      summary.valueRowsReset = deleted.length;
    }

    // Remove first, so a removed item's aliases ("hang") are free for the item absorbing them.
    if (options.removeMissing) {
      const keep = new Set(rows.map((r) => r.slug));
      const gone = gameItems.filter((i) => !keep.has(i.slug)).map((i) => i.id);
      if (gone.length > 0) {
        await tx.delete(items).where(inArray(items.id, gone)); // aliases and values cascade
        summary.removed = gone.length;
      }
    }

    for (const row of rows) {
      const [existing] = await tx
        .select({ id: items.id })
        .from(items)
        .where(and(eq(items.gameId, game.id), eq(items.slug, row.slug)));

      const fields = {
        name: row.name,
        category: row.category,
        demand: row.demand,
        existCount: row.existCount,
        rarity: row.rarity,
        itemType: row.itemType,
        creator: row.creator,
        communityValue: row.communityValue,
        communityRange: row.communityRange,
        communitySources: row.communitySources,
        event: row.event,
        obtainableUntil: row.obtainableUntil,
        flags: row.flags,
        active: true,
        updatedAt: new Date(),
      };

      let itemId: number;
      if (existing) {
        itemId = existing.id;
        await tx.update(items).set(fields).where(eq(items.id, itemId));
        summary.updated++;
      } else {
        const [inserted] = await tx
          .insert(items)
          .values({ gameId: game.id, slug: row.slug, ...fields })
          .returning({ id: items.id });
        itemId = inserted.id;
        summary.created++;
      }

      if (row.rap === null) continue;
      const [latest] = await tx
        .select({ value: seedValues.value, approx: seedValues.approx })
        .from(seedValues)
        .where(eq(seedValues.itemId, itemId))
        .orderBy(desc(seedValues.setAt), desc(seedValues.id))
        .limit(1);
      if (latest?.value !== row.rap || latest?.approx !== row.approx) {
        await tx.insert(seedValues).values({
          itemId,
          value: row.rap,
          approx: row.approx,
          observedAt: row.rapObservedAt,
          note: "catalog import",
        });
        summary.valuesChanged++;
      }
    }

    // Replace aliases after all items exist, so an alias moving from one item to
    // another inside the same file doesn't trip the unique index mid-way.
    const itemIds = (
      await tx
        .select({ id: items.id, slug: items.slug })
        .from(items)
        .where(and(eq(items.gameId, game.id), inArray(items.slug, rows.map((r) => r.slug))))
    ).reduce((map, i) => map.set(i.slug, i.id), new Map<string, number>());

    await tx.delete(itemAliases).where(inArray(itemAliases.itemId, [...itemIds.values()]));
    const aliasRows = rows.flatMap((row) =>
      row.aliases.map((alias) => ({ gameId: game.id, itemId: itemIds.get(row.slug)!, alias })),
    );
    if (aliasRows.length > 0) await tx.insert(itemAliases).values(aliasRows);

    return summary;
  });
}
