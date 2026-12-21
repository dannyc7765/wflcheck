import { fuzzyWordMatch } from "./fuzzy";
import { normalize } from "./normalize";

/** The shape the value list needs. Kept minimal so it is cheap to send to the browser. */
export type ListItem = {
  slug: string;
  name: string;
  category: string;
  value: number | null; // RAP in coins; null = no recorded sales yet
  approx: boolean; // low-confidence price, shown with an "approx." marker
  rarity: string | null;
  aliases: string[]; // already normalized
};

export type ItemFilter = {
  query?: string;
  category?: string; // "" or undefined = all
  rarity?: string; // "" or undefined = all
  minValue?: number;
  maxValue?: number;
  sort?: "rap" | "name"; // default "rap": best matches first, then highest price
};

/**
 * How well one item matches a normalized query. 0 = no match.
 *   4: query equals the name or an alias exactly ("pbnj")
 *   3: name or alias starts with the query ("olymp" -> "olympus wings")
 *   2: every query word is the start of some word in one term ("stur", "wings olymp")
 *   1: same, but some words only match with a small typo ("olympis", "invsible")
 *
 * Why word-prefix matching: traders abbreviate by chopping words ("olymp", "invis"),
 * so no alias is needed for those. Typo matches rank last, so a correctly spelled
 * match always wins over a "close enough" one.
 */
export function matchScore(item: ListItem, normalizedQuery: string): number {
  if (!normalizedQuery) return 1;
  const queryWords = normalizedQuery.split(" ");
  const terms = [normalize(item.name), ...item.aliases];

  let best = 0;
  for (const term of terms) {
    if (term === normalizedQuery) return 4;
    if (term.startsWith(normalizedQuery)) {
      best = Math.max(best, 3);
      continue;
    }
    const termWords = term.split(" ");
    let usedTypo = false;
    const allWordsMatch = queryWords.every((q) => {
      if (termWords.some((t) => t.startsWith(q))) return true;
      if (termWords.some((t) => fuzzyWordMatch(q, t))) {
        usedTypo = true;
        return true;
      }
      return false;
    });
    if (allWordsMatch) best = Math.max(best, usedTypo ? 1 : 2);
  }
  return best;
}

/** Highest price first; items with no price data go last, then by name. */
export function compareByValue(a: Pick<ListItem, "value" | "name">, b: Pick<ListItem, "value" | "name">): number {
  if (a.value !== b.value) {
    if (a.value === null) return 1;
    if (b.value === null) return -1;
    return b.value - a.value;
  }
  return a.name.localeCompare(b.name);
}

/**
 * Filter by query, category, rarity and value range; best matches first, then highest value.
 * A value range only keeps items that have a price. Typo-only matches are dropped when
 * any item matches exactly or by word prefix (DECISIONS.md #26).
 */
export function filterItems(items: ListItem[], filter: ItemFilter): ListItem[] {
  const query = normalize(filter.query ?? "");
  const scored: { item: ListItem; score: number }[] = [];

  for (const item of items) {
    if (filter.category && item.category !== filter.category) continue;
    if (filter.rarity && item.rarity !== filter.rarity) continue;
    if (filter.minValue !== undefined && (item.value === null || item.value < filter.minValue)) continue;
    if (filter.maxValue !== undefined && (item.value === null || item.value > filter.maxValue)) continue;
    const score = matchScore(item, query);
    if (score > 0) scored.push({ item, score });
  }

  // Typo matches only fill in when nothing matches properly: "hang" finds Neighborly Hang
  // (alias) and Ice Cube Hanging Mouthguard (prefix), not Zeus Handheld ("hand") or
  // Vanguard ("vang"), which are one edit away. "invsible" still finds Invisible Sturdy.
  const strong = scored.some((s) => s.score >= 2);
  const shown = strong ? scored.filter((s) => s.score >= 2) : scored;
  shown.sort((a, b) =>
    filter.sort === "name"
      ? a.item.name.localeCompare(b.item.name)
      : b.score - a.score || compareByValue(a.item, b.item),
  );
  return shown.map((s) => s.item);
}
