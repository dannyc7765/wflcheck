import { z } from "./zod";
import { RARITIES } from "./catalog";
import { csvToRecords } from "./csv";
import { normalize, slugify } from "./normalize";

/**
 * Validates an item catalog CSV (the format scripts/build-catalog.ts writes)
 * before anything touches the database.
 *
 * Required columns: name, category. Everything else is optional and may be blank;
 * unknown columns (rap_values_seen, sources, ...) are ignored.
 *
 * Why validate everything up front and reject the whole file on any error:
 * a half-imported list (some values new, some old) is worse than no import.
 */

/** Flags that make a price low-confidence: shown with an "approx." marker (DECISIONS.md #19). */
export const APPROX_FLAGS = ["rap_lowres", "rap_floor", "rap_tiny", "rap_low_for_rarity"];

/** Exist counts with this flag weren't legible enough to show (shown only when confirmed). */
const UNCONFIRMED_EXIST_COUNT = "exist_count_unsure";

const text = z.string().default("");

const optionalNumber = (label: string, opts: { int?: boolean; min: number; max?: number }) =>
  text
    .transform((s) => (s === "" ? null : Number(s)))
    .pipe(
      z
        .number({ error: `must be ${label}` })
        .refine(Number.isFinite, `must be ${label}`)
        .refine((n) => !opts.int || Number.isInteger(n), `must be ${label}`)
        .refine((n) => n >= opts.min && (opts.max === undefined || n <= opts.max), `must be ${label}`)
        .nullable(),
    );

const optionalDate = text.refine((s) => s === "" || /^\d{4}-\d{2}-\d{2}$/.test(s), "must be a date like 2026-12-31");

const rowSchema = z.object({
  name: z.string({ error: "name is required" }).min(1, "name is required"),
  category: z.string({ error: "category is required" }).min(1, "category is required"),
  aliases: text,
  type: text,
  rarity: text.refine(
    (s) => s === "" || (RARITIES as readonly string[]).includes(s),
    `must be one of ${RARITIES.join(", ")}, or blank`,
  ),
  creator: text,
  rap_coins: optionalNumber("a whole number of coins, 1 or more", { int: true, min: 1 }),
  rap_observed_at: optionalDate,
  community_value: optionalNumber("a number, 0 or more", { min: 0 }),
  community_range: text,
  community_sources: optionalNumber("a whole number, 0 or more", { int: true, min: 0 }),
  demand: optionalNumber("a whole number from 1 to 5", { int: true, min: 1, max: 5 }),
  exist_count: optionalNumber("a whole number from 0 to 10000000", { int: true, min: 0, max: 10_000_000 }),
  event: text,
  obtainable_until: optionalDate,
  flags: text,
});

export type ItemRow = {
  slug: string;
  name: string;
  category: string;
  itemType: string | null;
  rarity: string | null;
  creator: string | null;
  rap: number | null; // null = no recorded sales
  rapObservedAt: string | null;
  approx: boolean;
  communityValue: number | null;
  communityRange: string | null;
  communitySources: number;
  demand: number | null;
  existCount: number | null; // confirmed counts only
  event: string | null;
  obtainableUntil: string | null;
  flags: string[];
  aliases: string[]; // normalized, deduplicated, excludes the name itself
};

export type ParseResult =
  | { ok: true; rows: ItemRow[] }
  | { ok: false; errors: string[] };

const orNull = (s: string) => (s === "" ? null : s);

export function parseItemCsv(csvText: string, categories: string[]): ParseResult {
  const records = csvToRecords(csvText);
  const errors: string[] = [];
  const rows: ItemRow[] = [];

  if (records.length === 0) return { ok: false, errors: ["The file has no data rows."] };

  // Which item owns each lookup term; catches "two items share an alias".
  const termOwner = new Map<string, string>();
  const claim = (term: string, owner: string, line: number) => {
    const existing = termOwner.get(term);
    if (existing && existing !== owner) {
      errors.push(`Line ${line}: "${term}" is already used by "${existing}".`);
    } else {
      termOwner.set(term, owner);
    }
  };

  records.forEach((record, index) => {
    const line = index + 2; // +1 for the header, +1 for 1-based lines
    const parsed = rowSchema.safeParse(record);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`Line ${line}, ${issue.path.join(".") || "row"}: ${issue.message}`);
      }
      return;
    }
    const r = parsed.data;
    const category = r.category.toLowerCase();
    if (!categories.includes(category)) {
      errors.push(
        `Line ${line}: unknown category "${r.category}". Use one of: ${categories.join(", ")}.`,
      );
      return;
    }

    const name = r.name.trim();
    const normalizedName = normalize(name);
    if (!normalizedName) {
      errors.push(`Line ${line}: name "${name}" has no letters or digits.`);
      return;
    }
    const aliases = [
      ...new Set(
        r.aliases
          .split("|")
          .map(normalize)
          .filter((a) => a && a !== normalizedName),
      ),
    ];

    const slug = slugify(name);
    if (rows.some((row) => row.slug === slug)) {
      errors.push(`Line ${line}: "${name}" appears more than once.`);
      return;
    }
    claim(normalizedName, name, line);
    for (const alias of aliases) claim(alias, name, line);

    const flags = r.flags.split("|").map((f) => f.trim()).filter(Boolean);
    rows.push({
      slug,
      name,
      category,
      itemType: orNull(r.type),
      rarity: orNull(r.rarity),
      creator: orNull(r.creator),
      rap: r.rap_coins,
      rapObservedAt: r.rap_coins === null ? null : orNull(r.rap_observed_at),
      approx: r.rap_coins !== null && flags.some((f) => APPROX_FLAGS.includes(f)),
      communityValue: r.community_value,
      communityRange: r.community_value === null ? null : orNull(r.community_range),
      communitySources: r.community_sources ?? 0,
      demand: r.demand,
      existCount: flags.includes(UNCONFIRMED_EXIST_COUNT) ? null : r.exist_count,
      event: orNull(r.event),
      obtainableUntil: orNull(r.obtainable_until),
      flags,
      aliases,
    });
  });

  return errors.length > 0 ? { ok: false, errors } : { ok: true, rows };
}
