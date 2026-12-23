import { fuzzyWordMatch } from "./fuzzy";
import { normalize } from "./normalize";
import { compareByValue, matchScore, startsWord, type ListItem } from "./search";
import { ONE_SIDE_SAMPLE, SAMPLE_TRADE } from "./samples";
import { MAX_QTY } from "./share";

/**
 * Paste-trade parser: turns a messy Discord post into two sides of matched items.
 *   "trading grey evil + void spark for olymp wings"
 *   -> give: Grey Evil, Void Sparkle Trail   get: Olympus Wings
 *
 * Pure function, no DOM or network, so it runs in the browser and in tests.
 * Nothing is ever silently dropped: every word is an item, a quantity, a known
 * trade word (lf, w/l, my, ...), or listed back to the user as unmatched.
 */

export type MatchKind =
  | "exact" // the phrase is an item's name or alias
  | "prefix" // every word starts a word of exactly one item ("olymp wings")
  | "typo" // one item, but only with a small typo ("olympis wings")
  | "ambiguous" // several items fit: the user must pick ("zeus thunder")
  | "none"; // nothing fits; candidates are suggestions only

export type Phrase = {
  text: string; // the words as read, normalized ("void spark")
  side: "give" | "get";
  qty: number;
  kind: MatchKind;
  slug: string | null; // the chosen item; null for ambiguous / none
  candidates: string[]; // ranked slugs for the correction dropdown
};

export type ParsedTrade = { phrases: Phrase[]; notices: string[] };

type ParserItem = Pick<ListItem, "slug" | "name" | "category" | "value" | "aliases">;

// Words that switch side. "for" flips to the other side; the others set it.
const FLIP = new Set(["for", "4"]); // "4" only when used like "for" (see isFourAsFor)
const GET_MARKERS = new Set(["lf", "lfs", "want", "wants", "wanting", "need", "needing", "seeking"]);
const GIVE_MARKERS = new Set(["trading", "ts", "offering", "giving", "selling", "sell", "trade"]);
// Join items on one side. Only when they aren't part of an exact name ("Cookies And Cream").
const SOFT_SEPARATORS = new Set(["and", "with", "plus", "n"]);
// Possessives hint at whose items they are: "my hyperglow for his worm".
const MINE = new Set(["my", "mine"]);
const THEIRS = new Set(["his", "her", "hers", "their", "theirs", "ur", "your", "yours", "u"]);
const MONEY = new Set(["robux", "rbx", "usd", "paypal", "cashapp", "venmo", "dollars"]);
const ADDS = new Set(["adds", "add"]);
/**
 * Trade lingo and filler: skipped quietly. Exact item names still win over this list
 * (it's checked after exact matching), so an item can't be lost to a noise word.
 */
const NOISE = new Set([
  ...MINE, ...THEIRS, ...ADDS,
  "w", "l", "f", "wl", "wfl", "wf", "fl", "or", "is", "it", "its", "this", "that", "a", "an", "the",
  "i", "im", "he", "she", "they", "them", "him", "we", "me", "would", "you", "do", "does", "should",
  "accept", "good", "bad", "deal", "worth", "fair", "win", "lose", "loss", "what", "about", "if",
  "offer", "offers", "pls", "plz", "please", "anyone", "any", "dm", "nfs", "ofs", "dg", "upg",
  "bigs", "t", "s", "so", "to", "of", "on", "now", "rn", "just", "maybe", "also", "too", "some",
  "ok", "okay", "yes", "no", "lol", "bro", "hi", "hey", "how", "much", "value", "values", "op",
  "overpay", "be", "are", "was", "will", "can", "get", "give", "got", "have", "has", "had", "gave",
  "taking", "take", "looking", "lookin", "who", "wins", "rate", "check", "fr", "ngl", "tbh", "idk",
  "all", "both", "other", "one", "thing", "things", "items", "item", "stuff", "here",
  ...MONEY,
]);

/** Shown when "20x moon" can't be counted. The bot refuses such trades: it has no stepper to fix them. */
export const TOO_MANY_NOTICE = `Quantities over ${MAX_QTY} aren't supported, so they're counted as 1. Set the number below.`;

const MAX_WINDOW = 6; // longest name, in words, the matcher tries
const MAX_CANDIDATES = 8;

type Element =
  | { t: "item"; text: string; kind: MatchKind; slug: string | null; candidates: string[] }
  | { t: "word"; text: string }
  | { t: "qty"; n: number; style: "x" | "bare" }
  | { t: "sep" }
  | { t: "flip" }
  | { t: "set"; side: "give" | "get" }
  | { t: "hint"; mine: boolean }
  | { t: "noise" };

/** Lowercase words, with hard separators (+ , / newline ...) as "+" tokens. */
export function tokenize(text: string): string[] {
  const s = text
    .toLowerCase()
    .replace(/w\s*\/\s*f\s*\/\s*l/g, " wfl ")
    .replace(/\bw\s*\/\s*l\b/g, " wl ")
    .replace(/\bt\s*\/\s*s\b/g, " ts ")
    .replace(/->|=>|→/g, " for ")
    .replace(/&/g, " and ")
    .replace(/\$/g, " usd ")
    .replace(/[+,;\n\r/|]+/g, " + ");

  const tokens: string[] = [];
  for (const raw of s.split(/\s+/)) {
    if (raw === "+") tokens.push("+");
    else tokens.push(...normalize(raw).split(" ").filter(Boolean));
  }
  // "x 2" -> "x2", "looking for" -> "lf" (otherwise "for" would flip the side back).
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === "x" && /^\d+$/.test(tokens[i + 1] ?? "")) out.push(`x${tokens[++i]}`);
    else if ((t === "looking" || t === "lookin") && tokens[i + 1] === "for") {
      out.push("lf");
      i++;
    } else out.push(t);
  }
  return out;
}

function qtyOf(token: string): { n: number; style: "x" | "bare" } | null {
  const m = /^(?:x(\d+)|(\d+)x|(\d+))$/.exec(token);
  if (!m) return null;
  return { n: Number(m[1] ?? m[2] ?? m[3]), style: m[3] !== undefined ? "bare" : "x" };
}

/** Prebuilt lookups, so parsing a post is a few thousand cheap comparisons. */
export function buildIndex(items: ParserItem[]) {
  const exact = new Map<string, string[]>(); // normalized name/alias -> slugs
  const wordItems = new Map<string, Set<ParserItem>>(); // every word in a name or alias -> its items
  for (const item of items) {
    // The tokenizer reads "&" as "and", so "Blue & Red Viper" is also indexed as "blue and red viper".
    for (const term of [normalize(item.name), normalize(item.name.replace(/&/g, " and ")), ...item.aliases]) {
      const slugs = exact.get(term) ?? [];
      if (!slugs.includes(item.slug)) exact.set(term, [...slugs, item.slug]);
      for (const w of term.split(" ")) wordItems.set(w, (wordItems.get(w) ?? new Set()).add(item));
    }
  }
  const categoryWords = new Set<string>(["hair", "accessory", "emote", "trail", "wing", "cape", "cleat", "visor", "goggle", "hat"]);
  for (const item of items) {
    categoryWords.add(item.category);
    categoryWords.add(item.category.replace(/s$/, ""));
  }
  return { exact, categoryWords, wordItems };
}
export type ParserIndex = ReturnType<typeof buildIndex>;

/** The index plus the word lookups already done for this post. */
type Lookup = ParserIndex & { hits: Map<string, Set<ParserItem>> };

/**
 * Items that could match all these words: the only ones worth scoring. Each word is compared
 * with the catalog's distinct words once per post, instead of with every item in every window.
 * Without this, a wordy 500-character post took seconds, and Discord allows the bot three.
 */
function itemsWithWords(index: Lookup, words: string[]): ParserItem[] {
  const sets = words.map((word) => {
    let hit = index.hits.get(word);
    if (!hit) {
      hit = new Set();
      for (const [w, items] of index.wordItems) {
        if (startsWord(word, w) || fuzzyWordMatch(word, w)) for (const i of items) hit.add(i);
      }
      index.hits.set(word, hit);
    }
    return hit;
  });
  return [...sets[0]].filter((i) => sets.every((s) => s.has(i)));
}

/**
 * Items for a window of words that isn't an exact name.
 * Prefix-level matches (every word starts a word of the name) beat typo matches;
 * if several items fit at that level, it's ambiguous and the user picks.
 */
function fuzzyCandidates(
  index: Lookup,
  words: string[],
): { kind: MatchKind; candidates: string[]; level: "prefix" | "typo" } | null {
  const query = words.join(" ");
  const scored: { item: ParserItem; score: number }[] = [];
  for (const item of itemsWithWords(index, words)) {
    const score = matchScore(item as ListItem, query);
    if (score > 0) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score || compareByValue(a.item, b.item));

  const prefix = scored.filter((s) => s.score >= 2).map((s) => s.item.slug);
  if (prefix.length === 1) return { kind: "prefix", candidates: prefix, level: "prefix" };
  if (prefix.length > 1) return { kind: "ambiguous", candidates: prefix.slice(0, MAX_CANDIDATES), level: "prefix" };

  const typo = scored.map((s) => s.item.slug);
  if (typo.length === 1) return { kind: "typo", candidates: typo, level: "typo" };
  // A few typo matches: ask. Many: the word is probably not an item at all ("good" ~ "gold").
  if (typo.length > 1 && typo.length <= 3) return { kind: "ambiguous", candidates: typo, level: "typo" };
  return null;
}

/** Can these words be fuzzy-matched as one phrase? Guards against junk like "is" -> "Isle ...". */
function isMatchableWindow(index: ParserIndex, words: string[]): boolean {
  const first = words[0];
  const last = words[words.length - 1];
  if (NOISE.has(first) || NOISE.has(last) || SOFT_SEPARATORS.has(first) || SOFT_SEPARATORS.has(last)) return false;
  if (first.length < 3) return false;
  for (const w of words) {
    if (qtyOf(w) || FLIP.has(w) || GET_MARKERS.has(w) || GIVE_MARKERS.has(w)) return false;
    if (NOISE.has(w)) return false;
  }
  // A category word alone ("wings", "emote") is a description, not an item.
  return words.some((w) => !index.categoryWords.has(w) && !SOFT_SEPARATORS.has(w));
}

/** "4" means "for" in "grey evil 4 olymp", but is a quantity in "4 griddy" or "griddy x 4". */
function isFourAsFor(tokens: string[], i: number): boolean {
  if (tokens[i] !== "4" || i === 0 || i === tokens.length - 1) return false;
  if (tokens.some((t) => t === "for" || GET_MARKERS.has(t))) return false;
  // "moon 12 4 hang": a value quote before it is fine; a number after it means "4 griddy".
  return tokens[i - 1] !== "+" && tokens[i + 1] !== "+" && !qtyOf(tokens[i + 1]);
}

function scan(tokens: string[], index: Lookup): Element[] {
  const out: Element[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (t === "+") {
      out.push({ t: "sep" });
      i++;
      continue;
    }
    // Window ends at a hard separator.
    let end = i;
    while (end < tokens.length && tokens[end] !== "+" && end - i < MAX_WINDOW) end++;

    // 1. Exact names first, longest first: protects "Half And Half Football" from the "and" split.
    //    Exception: a short exact name inside a longer phrase that prefix-matches other
    //    items. There's an item called just "Black", but "black messy" means Black Messy
    //    Wavy / Black Messy Locs (pick one), not "Black" plus a stray "messy".
    let matched = false;
    for (let j = end; j > i; j--) {
      const slugs = index.exact.get(tokens.slice(i, j).join(" "));
      if (slugs) {
        const longer = longerPrefixMatch(index, tokens, i, j, end);
        if (longer) {
          out.push(longer.el);
          i = longer.end;
          matched = true;
          break;
        }
        const text = tokens.slice(i, j).join(" ");
        out.push(
          slugs.length === 1
            ? { t: "item", text, kind: "exact", slug: slugs[0], candidates: slugs }
            : { t: "item", text, kind: "ambiguous", slug: null, candidates: slugs },
        );
        i = j;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    // 2. Trade words, quantities and filler.
    const q = qtyOf(t);
    if (FLIP.has(t) && (t === "for" || isFourAsFor(tokens, i))) out.push({ t: "flip" });
    else if (GET_MARKERS.has(t)) out.push({ t: "set", side: "get" });
    else if (GIVE_MARKERS.has(t)) out.push({ t: "set", side: "give" });
    else if (SOFT_SEPARATORS.has(t)) out.push({ t: "sep" });
    else if (q) out.push({ t: "qty", ...q });
    else if (MINE.has(t) || THEIRS.has(t)) out.push({ t: "hint", mine: MINE.has(t) });
    else if (NOISE.has(t)) out.push({ t: "noise" });
    else {
      // 3. Fuzzy, longest window first.
      for (let j = end; j > i; j--) {
        const words = tokens.slice(i, j);
        if (!isMatchableWindow(index, words)) continue;
        const found = fuzzyCandidates(index, words);
        if (found) {
          const one = found.kind !== "ambiguous";
          out.push({ t: "item", text: words.join(" "), kind: found.kind, slug: one ? found.candidates[0] : null, candidates: found.candidates });
          i = j;
          matched = true;
          break;
        }
      }
      if (matched) continue;
      out.push({ t: "word", text: t });
    }
    i++;
  }
  return out;
}

/**
 * A prefix-level fuzzy match on a window longer than the exact match at [i, exactEnd),
 * longest first. Typo-level matches never beat an exact name.
 */
function longerPrefixMatch(
  index: Lookup,
  tokens: string[],
  i: number,
  exactEnd: number,
  end: number,
): { el: Element; end: number } | null {
  for (let k = end; k > exactEnd; k--) {
    const words = tokens.slice(i, k);
    if (!isMatchableWindow(index, words)) continue;
    const found = fuzzyCandidates(index, words);
    if (found?.level !== "prefix") continue;
    const one = found.kind !== "ambiguous";
    const text = words.join(" ");
    return { el: { t: "item", text, kind: found.kind, slug: one ? found.candidates[0] : null, candidates: found.candidates }, end: k };
  }
  return null;
}

/** Ranked suggestions for an unmatched phrase: the best fuzzy hits for any of its words. */
function suggest(index: Lookup, text: string): string[] {
  const seen = new Set<string>();
  for (const w of [text, ...text.split(" ")]) {
    if (w.length < 3) continue;
    const scored = itemsWithWords(index, w.split(" "))
      .map((item) => ({ item, score: matchScore(item as ListItem, w) }))
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score || compareByValue(a.item, b.item));
    for (const s of scored.slice(0, 3)) seen.add(s.item.slug);
    if (seen.size >= 3) break;
  }
  return [...seen].slice(0, 3);
}

export function parseTrade(text: string, index: ParserIndex): ParsedTrade {
  const tokens = tokenize(text);
  const lookup: Lookup = { ...index, hits: new Map() };
  const elements = scan(tokens, lookup);
  const notices: string[] = [];
  if (tokens.some((t) => MONEY.has(t)) || text.includes("$")) {
    notices.push("Real-money and Robux trades aren't supported. Only the items are compared.");
  }
  if (tokens.some((t) => ADDS.has(t))) {
    notices.push("\u201CAdds\u201D means extra unnamed items, so they can't be counted.");
  }

  const phrases: Phrase[] = [];
  const hints = { give: { mine: 0, theirs: 0 }, get: { mine: 0, theirs: 0 } };
  let side: "give" | "get" = "give";
  let pendingQty: number | null = null;
  let lastItem: Phrase | null = null; // last item in the current chunk, for "griddy x2"
  let lastItemHadQty = false;
  let words: string[] = [];

  const flushWords = () => {
    if (words.length === 0) return;
    const t = words.join(" ");
    phrases.push({ text: t, side, qty: 1, kind: "none", slug: null, candidates: suggest(lookup, t) });
    words = [];
  };
  const endChunk = () => {
    flushWords();
    pendingQty = null; // a bare number with no item after it is a value quote ("Moon 12"), not a quantity
    lastItem = null;
  };

  for (const el of elements) {
    switch (el.t) {
      case "item": {
        flushWords();
        const qty = Math.min(pendingQty ?? 1, MAX_QTY);
        const phrase: Phrase = { text: el.text, side, qty, kind: el.kind, slug: el.slug, candidates: el.candidates };
        phrases.push(phrase);
        lastItem = phrase;
        lastItemHadQty = pendingQty !== null;
        pendingQty = null;
        break;
      }
      case "qty":
        if (el.style === "x" && el.n > MAX_QTY && !notices.includes(TOO_MANY_NOTICE)) notices.push(TOO_MANY_NOTICE);
        if (el.n < 1 || el.n > MAX_QTY) break; // "12" after an item is a value quote
        if (el.style === "x" && lastItem && !lastItemHadQty && words.length === 0) {
          lastItem.qty = el.n;
          lastItemHadQty = true;
        } else pendingQty = el.n;
        break;
      case "word":
        words.push(el.text);
        break;
      case "sep":
        endChunk();
        break;
      case "flip":
        endChunk();
        side = side === "give" ? "get" : "give";
        break;
      case "set":
        endChunk();
        side = el.side;
        break;
      case "hint":
        hints[side][el.mine ? "mine" : "theirs"]++;
        break;
      case "noise":
        break;
    }
  }
  endChunk();

  // "his worm for my hyperglow": the first side is theirs, so swap.
  const swapScore = hints.give.theirs - hints.give.mine + (hints.get.mine - hints.get.theirs);
  if (swapScore > 0) for (const p of phrases) p.side = p.side === "give" ? "get" : "give";

  // Unmatched phrases don't count as a side: they're listed, but there's nothing to compare.
  const has = (s: "give" | "get") => phrases.some((p) => p.side === s && p.kind !== "none");
  if (!has("give") && !has("get")) notices.push(`No items found. Try item names like \u201C${SAMPLE_TRADE}\u201D.`);
  else if (!has("give")) notices.push("Only found what they're looking for. Add what you're giving in the calculator.");
  else if (!has("get")) notices.push(`Only found one side. Use \u201Cfor\u201D between the two sides, e.g. \u201C${ONE_SIDE_SAMPLE}\u201D.`);

  return { phrases, notices };
}
