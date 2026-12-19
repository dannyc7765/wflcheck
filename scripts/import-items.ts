/**
 * Command-line version of the /admin CSV import (same validation, same DB code).
 * Usage: npm run db:import -- nflu data/nflu-items.csv
 * Note: the live site refreshes within a day, or immediately if you import via /admin.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { importItems } from "@/db/import-items";
import { games } from "@/db/schema";
import { parseItemCsv } from "@/lib/item-import";

async function main() {
  const [gameSlug, csvPath] = process.argv.slice(2);
  if (!gameSlug || !csvPath) throw new Error("Usage: npm run db:import -- <game-slug> <file.csv>");

  const [game] = await getDb().select().from(games).where(eq(games.slug, gameSlug));
  if (!game) throw new Error(`Unknown game "${gameSlug}". Run npm run db:setup first.`);

  const result = parseItemCsv(readFileSync(csvPath, "utf8"), game.config.categories);
  if (!result.ok) {
    console.error("Nothing imported. Fix these lines:\n" + result.errors.join("\n"));
    process.exit(1);
  }
  const summary = await importItems(gameSlug, result.rows);
  console.log(
    `Imported ${result.rows.length} items: ${summary.created} new, ${summary.updated} updated, ${summary.valuesChanged} values changed.`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
