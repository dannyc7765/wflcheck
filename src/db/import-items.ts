import { and, desc, eq, inArray } from "drizzle-orm";
import type { ItemRow } from "@/lib/item-import";
import { getDb } from "./index";
import { games, itemAliases, items, seedValues } from "./schema";

export type ImportSummary = {
  created: number;
  updated: number;
  valuesChanged: number;
};

/**
 * Writes already-validated rows for one game, all-or-nothing in one transaction.
 * - Items are matched by slug: new slugs are created, existing ones updated.
 * - An item's aliases are replaced by the CSV's list.
 * - A new seed_values row is added only when the value actually changed.
 * - Items missing from the CSV are left alone (never deleted by an import).
 */
export async function importItems(gameSlug: string, rows: ItemRow[]): Promise<ImportSummary> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [game] = await tx.select().from(games).where(eq(games.slug, gameSlug));
    if (!game) throw new Error(`Unknown game "${gameSlug}". Run npm run db:setup first.`);

    const summary: ImportSummary = { created: 0, updated: 0, valuesChanged: 0 };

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

      const [latestSeed] = await tx
        .select({ value: seedValues.value })
        .from(seedValues)
        .where(eq(seedValues.itemId, itemId))
        .orderBy(desc(seedValues.setAt), desc(seedValues.id))
        .limit(1);
      if (latestSeed?.value !== row.value) {
        await tx.insert(seedValues).values({ itemId, value: row.value, note: "csv import" });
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
