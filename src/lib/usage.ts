import { z } from "./zod";

/**
 * The only actions we count. An allowlist means a request can't create arbitrary
 * event names (or smuggle text) into the database.
 */
export const USAGE_EVENTS = ["calculator_use", "paste_check", "share"] as const;
export type UsageEvent = (typeof USAGE_EVENTS)[number];

/** Different items counted per paste check: more than any real trade post names. */
export const MAX_COUNTED_ITEMS = 16;

const usageBodySchema = z
  .object({
    event: z.enum(USAGE_EVENTS),
    // Item slugs only, so pasted text (which has spaces, capitals, usernames...) can't get in.
    // The database query then drops any slug that isn't a real item (src/db/usage.ts).
    items: z.array(z.string().regex(/^[a-z0-9-]{1,80}$/)).max(MAX_COUNTED_ITEMS).optional(),
  })
  .strict()
  .refine((b) => b.event === "paste_check" || b.items === undefined);

export type UsageBody = z.infer<typeof usageBodySchema>;

/**
 * Accepts the raw request body text. The browser sends it with navigator.sendBeacon,
 * which posts text/plain, so we parse the JSON ourselves instead of trusting the content type.
 * Returns null for anything that isn't exactly { "event": <allowed name> }, plus a list
 * of item slugs for a paste check.
 */
export function parseUsageBody(text: string): UsageBody | null {
  if (text.length > 1500) return null;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const result = usageBodySchema.safeParse(json);
  return result.success ? result.data : null;
}

/** Counters are bucketed by UTC day: "2026-12-19". */
export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Counters behind "Most checked today" are bucketed by UTC hour: "2026-12-19T14:00:00.000Z". */
export function utcHour(date: Date): string {
  return `${date.toISOString().slice(0, 13)}:00:00.000Z`;
}

export const MOST_CHECKED = {
  show: 8,
  /** An item needs this many checks in the last 24 hours to be listed. */
  minChecks: 5,
  /** Fewer items than this looks broken, so the whole section stays hidden. */
  minItems: 4,
};

/**
 * "Most checked today": the top items by check count, or an empty list (section hidden)
 * when there isn't enough real data to make a list worth showing.
 */
export function pickMostChecked<T extends { slug: string; name: string }>(
  counts: { slug: string; count: number }[],
  items: T[],
): T[] {
  const bySlug = new Map(items.map((i) => [i.slug, i]));
  const popular = counts
    .filter((c) => c.count >= MOST_CHECKED.minChecks)
    .flatMap((c) => {
      const item = bySlug.get(c.slug);
      return item ? [{ item, count: c.count }] : [];
    })
    .sort((a, b) => b.count - a.count || a.item.name.localeCompare(b.item.name))
    .slice(0, MOST_CHECKED.show);
  return popular.length >= MOST_CHECKED.minItems ? popular.map((p) => p.item) : [];
}
