import { formatCoins } from "./coins";
import { EXAMPLES } from "./samples";
import { mergeLines, type Trade } from "./share";
import { parseTrade, type ParserIndex, type Phrase } from "./parser";

/**
 * Paste-checker state as pure functions, so the UI's rules are unit-tested:
 * every check starts from scratch (no picks carried over), the textarea always shows
 * the text that was checked, and each check gets fresh row keys.
 */

export { EXAMPLES };

/** A parsed phrase plus what the user did to it. `key` is unique per check. */
export type Row = Phrase & { key: string; dismissed: boolean };

export type CheckerState = {
  text: string;
  rows: Row[] | null; // null = nothing checked yet
  notices: string[];
  checkId: number;
};

export const initialChecker: CheckerState = { text: "", rows: null, notices: [], checkId: 0 };

/**
 * Check `text` (typed or an example). Rows are rebuilt from the parser, so a pick
 * from an earlier check can't survive, and keys include the check number, so React
 * mounts new <select>s instead of reusing old ones (iOS Safari can keep a reused
 * select's old selection).
 */
export function runCheck(state: CheckerState, text: string, index: ParserIndex): CheckerState {
  const checkId = state.checkId + 1;
  const parsed = parseTrade(text, index);
  return {
    text,
    checkId,
    notices: parsed.notices,
    rows: parsed.phrases.map((p, i) => ({ ...p, key: `${checkId}-${i}`, dismissed: false })),
  };
}

export function updateRow(state: CheckerState, i: number, patch: Partial<Row>): CheckerState {
  if (!state.rows) return state;
  return { ...state, rows: state.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) };
}

/** Choose an item for a row (null = "not an item"). Adds it to the dropdown if it came from search. */
export function pickItem(state: CheckerState, i: number, slug: string | null): CheckerState {
  const row = state.rows?.[i];
  if (!row) return state;
  if (slug === null) return updateRow(state, i, { slug: null, dismissed: true });
  const candidates = row.candidates.includes(slug) ? row.candidates : [slug, ...row.candidates];
  return updateRow(state, i, { slug, dismissed: false, candidates });
}

export function rowStatus(r: Row): { tone: "ok" | "pick" | "none"; label: string } {
  if (r.slug) {
    if (r.kind === "typo") return { tone: "ok", label: "Typo fixed" };
    if (r.kind === "exact" || r.kind === "prefix") return { tone: "ok", label: "Matched" };
    return { tone: "ok", label: "Picked" };
  }
  if (r.kind === "ambiguous" && !r.dismissed) return { tone: "pick", label: `${r.candidates.length} items fit: pick one` };
  return { tone: "none", label: "Not matched: not counted" };
}

/** The matched items as a trade. Phrases without an item are left out. */
export function tradeFromPhrases(phrases: Pick<Phrase, "side" | "slug" | "qty">[]): Trade {
  const lines = (side: Phrase["side"]) =>
    mergeLines(phrases.flatMap((p) => (p.side === side && p.slug ? [{ slug: p.slug, qty: p.qty }] : [])));
  return { give: lines("give"), get: lines("get") };
}

/** Name and price as separate strings, so the UI can put the price on its own line. */
export function optionParts(item: { name: string; value: number | null; approx: boolean }) {
  return {
    name: item.name,
    price: item.value === null ? "no price data" : `${formatCoins(item.value)}${item.approx ? " approx." : ""}`,
  };
}

/**
 * Does this check count as a trade checked (DECISIONS.md #45)? Only with an item on both
 * sides, and the same text once per visit (`seen` remembers it).
 */
export function isNewTradeCheck(text: string, trade: Trade, seen: Set<string>): boolean {
  const key = text.trim().toLowerCase();
  if (trade.give.length === 0 || trade.get.length === 0 || seen.has(key)) return false;
  seen.add(key);
  return true;
}

/**
 * Which of a check's items count towards "Most checked today" (DECISIONS.md #41).
 * Not the example trades: they'd always win, because everyone taps them. And each item
 * once per visit (`counted` remembers them), so pressing Check ten times counts once.
 */
export function itemsToCount(text: string, slugs: string[], counted: Set<string>): string[] | undefined {
  if (EXAMPLES.includes(text.trim())) return undefined;
  const fresh = [...new Set(slugs)].filter((s) => !counted.has(s));
  for (const s of fresh) counted.add(s);
  return fresh.length > 0 ? fresh : undefined;
}
