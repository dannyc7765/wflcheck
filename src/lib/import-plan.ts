import type { ItemRow } from "./item-import";
import { normalize } from "./normalize";

/**
 * What an import would change, computed before anything is written, so it can
 * be reviewed first (the importer's --dry-run prints this).
 * Pure: takes the current items and the new rows, touches no database.
 */

export type ExistingItem = {
  slug: string;
  name: string;
  aliases: string[]; // normalized
  value: number | null; // current value (latest seed_values row)
};

export type ImportPlan = {
  added: ItemRow[];
  updated: { row: ItemRow; changes: string[] }[];
  unchanged: number;
  /** Existing items not in the file. With removeMissing they are deleted, else left alone. */
  removed: { item: ExistingItem; mergedInto: string | null }[];
};

/**
 * A missing item whose name or alias is now an alias (or the name) of a new row
 * is reported as merged into that row ("Hang" -> "Neighborly Hang"), so the
 * diff shows a rename rather than an unexplained deletion.
 */
export function planImport(existing: ExistingItem[], rows: ItemRow[]): ImportPlan {
  const bySlug = new Map(existing.map((e) => [e.slug, e]));
  const newSlugs = new Set(rows.map((r) => r.slug));

  const termOwner = new Map<string, string>();
  for (const r of rows) for (const t of [normalize(r.name), ...r.aliases]) termOwner.set(t, r.name);

  const plan: ImportPlan = { added: [], updated: [], unchanged: 0, removed: [] };

  for (const row of rows) {
    const old = bySlug.get(row.slug);
    if (!old) {
      plan.added.push(row);
      continue;
    }
    const changes: string[] = [];
    if (old.name !== row.name) changes.push(`name "${old.name}" -> "${row.name}"`);
    if (old.value !== row.rap) changes.push(`value ${old.value ?? "none"} -> ${row.rap ?? "none"}`);
    const oldAliases = [...old.aliases].sort().join("|");
    const newAliases = [...row.aliases].sort().join("|");
    if (oldAliases !== newAliases) changes.push(`aliases [${oldAliases}] -> [${newAliases}]`);
    if (changes.length) plan.updated.push({ row, changes });
    else plan.unchanged++;
  }

  for (const item of existing) {
    if (newSlugs.has(item.slug)) continue;
    const mergedInto =
      [normalize(item.name), ...item.aliases].map((t) => termOwner.get(t)).find(Boolean) ?? null;
    plan.removed.push({ item, mergedInto });
  }

  return plan;
}
