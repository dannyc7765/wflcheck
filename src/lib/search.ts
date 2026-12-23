import { allowedTypos, editDistance, fuzzyWordMatch } from "./fuzzy";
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
 * Words players use for each other. Only for words that appear in many items: a nickname
 * of one item is an alias in the catalog instead (DECISIONS.md #49).
 */
const SAME_WORD = [
  ["grey", "gray"],
  ["christmas", "xmas"],
  ["valkyrie", "valk"],
];

/** Does the typed word start this word of an item's name, in any of its spellings? */
export function startsWord(typed: string, word: string): boolean {
  if (word.startsWith(typed)) return true;
  const spellings = SAME_WORD.find((group) => group.includes(typed));
  return spellings !== undefined && spellings.some((s) => word.startsWith(s));
}

/**
 * Spaces in the wrong place: "olympuswings", "sun glasses", "pb&j". Compares without spaces,
 * from the start of any word. 2 = fits, 1 = the whole name fits with a typo, 0 = no.
 * The typo case needs a different number of words: with the same number, the spaces are
 * right and the stricter per-word rule decides.
 */
function spacingScore(queryWords: string[], termWords: string[]): number {
  const typed = queryWords.join("");
  if (typed.length < 3) return 0;
  for (let i = 0; i < termWords.length; i++) {
    if (termWords.slice(i).join("").startsWith(typed)) return 2;
  }
  if (queryWords.length === termWords.length) return 0;
  const whole = termWords.join("");
  const typos = allowedTypos(typed);
  return Math.abs(whole.length - typed.length) <= typos && editDistance(typed, whole) <= typos ? 1 : 0;
}

/**
 * How well one item matches a normalized query. 0 = no match.
 *   4: query equals the name or an alias exactly ("pbnj")
 *   3: name or alias starts with the query ("olymp" -> "olympus wings")
 *   2: every query word is the start of some word in one term ("stur", "wings olymp"),
 *      or it fits once spaces are ignored ("olympuswings")
 *   1: same, but some words only match with a small typo ("olympis", "invsible")
 *
 * Why word-prefix matching: traders abbreviate by chopping words ("olymp", "invis"),
 * so no alias is needed for those. Typo matches rank last, so a correctly spelled
 * match always wins over a "close enough" one.
 */
export function matchScore(item: ListItem, normalizedQuery: string): number {
  if (!normalizedQuery) return 1;
  // "and" is optional: names are stored with "&" removed ("Black & Silver" -> "black silver").
  const words = normalizedQuery.split(" ");
  const queryWords = words.length > 1 ? words.filter((w) => w !== "and") : words;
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
      if (termWords.some((t) => startsWord(q, t))) return true;
      if (termWords.some((t) => fuzzyWordMatch(q, t))) {
        usedTypo = true;
        return true;
      }
      return false;
    });
    if (allWordsMatch) best = Math.max(best, usedTypo ? 1 : 2);
    if (best < 2) best = Math.max(best, spacingScore(queryWords, termWords));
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
