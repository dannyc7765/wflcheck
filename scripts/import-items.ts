/**
 * Command-line import of an item catalog CSV (same validation and DB code as /admin).
 *
 *   npm run db:import -- nflu data/nflu-items.csv --dry-run
 *       Reads the database (SELECT only, in a read-only transaction) and prints what
 *       would change. Writes nothing. Always run this first.
 *   npm run db:import -- nflu data/nflu-items.csv
 *       Adds and updates items. Never deletes.
 *   npm run db:import -- nflu data/nflu-items.csv --remove-missing
 *       Also deletes items missing from the file. Keeps the value history (DECISIONS.md #30).
 *   npm run db:import -- nflu data/nflu-items.csv --replace
 *       Deletes missing items AND resets the whole value history. Only for a change
 *       of value scale (the old sample list; see DECISIONS.md #19).
 *
 * Note: the live site refreshes within a day, or immediately if you import via /admin.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { importItems, loadExistingItems } from "@/db/import-items";
import { games } from "@/db/schema";
import { planImport } from "@/lib/import-plan";
import { parseItemCsv } from "@/lib/item-import";

async function main() {
  const args = process.argv.slice(2);
  const [gameSlug, csvPath] = args.filter((a) => !a.startsWith("--"));
  const dryRun = args.includes("--dry-run");
  const replace = args.includes("--replace");
  const removeMissing = replace || args.includes("--remove-missing");
  if (!gameSlug || !csvPath) throw new Error("Usage: npm run db:import -- <game-slug> <file.csv> [--dry-run] [--replace]");

  const db = getDb();

  const [game] = await db.select().from(games).where(eq(games.slug, gameSlug));
  if (!game) throw new Error(`Unknown game "${gameSlug}". Run npm run db:setup first.`);

  const result = parseItemCsv(readFileSync(csvPath, "utf8"), game.config.categories);
  if (!result.ok) {
    console.error("Nothing imported. Fix these lines:\n" + result.errors.join("\n"));
    process.exit(1);
  }

  // The dry run reads inside a READ ONLY transaction: Postgres itself refuses any write.
  const existing = dryRun
    ? await db.transaction((tx) => loadExistingItems(gameSlug, tx), { accessMode: "read only" })
    : await loadExistingItems(gameSlug);
  const plan = planImport(existing, result.rows);
  const host = new URL(process.env.DATABASE_URL!).hostname;
  console.log(`Database host: ${host}`);
  console.log(`File: ${csvPath} (${result.rows.length} items)\n`);
  console.log(`Added: ${plan.added.length}`);
  console.log(`Updated: ${plan.updated.length}`);
  for (const u of plan.updated) console.log(`  ~ ${u.row.name}: ${u.changes.join("; ")}`);
  console.log(`Unchanged: ${plan.unchanged}`);
  console.log(`Missing from file: ${plan.removed.length}${removeMissing || dryRun ? "" : " (kept: run with --remove-missing to delete)"}`);
  for (const r of plan.removed) {
    console.log(`  - ${r.item.name}${r.mergedInto ? ` -> now an alias of "${r.mergedInto}"` : ""}`);
  }
  if (dryRun) {
    console.log("\nAdded items:");
    for (const a of plan.added) console.log(`  + ${a.name}`);
    console.log("\nDry run: nothing was written.");
    process.exit(0);
  }

  const summary = await importItems(gameSlug, result.rows, { removeMissing, resetValues: replace });
  console.log(
    `\nImported ${result.rows.length} items: ${summary.created} new, ${summary.updated} updated, ` +
      `${summary.valuesChanged} values set, ${summary.removed} removed, ${summary.valueRowsReset} old value rows cleared.`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
