import { z } from "zod";
import { csvToRecords } from "./csv";
import { normalize, slugify } from "./normalize";

/**
 * Validates an item CSV before anything touches the database.
 * Columns: name, category, value, demand, exist_count, aliases ("|"-separated).
 *
 * Why validate everything up front and reject the whole file on any error:
 * a half-imported list (some values new, some old) is worse than no import.
 */

// Optional columns may be blank or missing entirely from the file.
const optionalInt = (min: number, max: number) =>
  z
    .string()
    .default("")
    .transform((s) => (s === "" ? null : Number(s)))
    .pipe(
      z
        .number({ error: `must be a whole number from ${min} to ${max}` })
        .int(`must be a whole number from ${min} to ${max}`)
        .min(min, `must be a whole number from ${min} to ${max}`)
        .max(max, `must be a whole number from ${min} to ${max}`)
        .nullable(),
    );

const rowSchema = z.object({
  name: z.string({ error: "name is required" }).min(1, "name is required"),
  category: z.string({ error: "category is required" }).min(1, "category is required"),
  value: z
    .string({ error: "value is required" })
    .min(1, "value is required")
    .transform(Number)
    .pipe(
      z
        .number({ error: "must be a number" }) // NaN from Number("abc") fails here
        .refine(Number.isFinite, "must be a number")
        .refine((n) => n >= 0, "must be 0 or more"),
    ),
  demand: optionalInt(1, 5),
  exist_count: optionalInt(0, 10_000_000),
  aliases: z.string().default(""),
});

export type ItemRow = {
  slug: string;
  name: string;
  category: string;
  value: number;
  demand: number | null;
  existCount: number | null;
  aliases: string[]; // normalized, deduplicated, excludes the name itself
};

export type ParseResult =
  | { ok: true; rows: ItemRow[] }
  | { ok: false; errors: string[] };

export function parseItemCsv(text: string, categories: string[]): ParseResult {
  const records = csvToRecords(text);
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

    rows.push({
      slug,
      name,
      category,
      value: r.value,
      demand: r.demand,
      existCount: r.exist_count,
      aliases,
    });
  });

  return errors.length > 0 ? { ok: false, errors } : { ok: true, rows };
}
