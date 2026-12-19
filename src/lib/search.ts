import { fuzzyWordMatch } from "./fuzzy";
import { normalize } from "./normalize";

/** The shape the value list needs. Kept minimal so it is cheap to send to the browser. */
export type ListItem = {
  slug: string;
  name: string;
  category: string;
  value: number;
  demand: number | null;
  existCount: number | null;
  aliases: string[]; // already normalized
};

export type ItemFilter = {
  query?: string;
  category?: string; // "" or undefined = all
  minValue?: number;
  maxValue?: number;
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

/** Filter by query, category and value range; best matches first, then highest value. */
export function filterItems(items: ListItem[], filter: ItemFilter): ListItem[] {
  const query = normalize(filter.query ?? "");
  const scored: { item: ListItem; score: number }[] = [];

  for (const item of items) {
    if (filter.category && item.category !== filter.category) continue;
    if (filter.minValue !== undefined && item.value < filter.minValue) continue;
    if (filter.maxValue !== undefined && item.value > filter.maxValue) continue;
    const score = matchScore(item, query);
    if (score > 0) scored.push({ item, score });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.item.value - a.item.value ||
      a.item.name.localeCompare(b.item.name),
  );
  return scored.map((s) => s.item);
}
