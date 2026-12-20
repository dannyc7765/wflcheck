import { formatCoins } from "./coins";
import { parseTrade, type ParserIndex, type Phrase } from "./parser";

/**
 * Paste-checker state as pure functions, so the UI's rules are unit-tested:
 * every check starts from scratch (no picks carried over), the textarea always shows
 * the text that was checked, and each check gets fresh row keys.
 */

/**
 * The "Try:" buttons. Discord-style posts that use only priced items, so each one
 * ends in a real verdict (checker.test.ts fails otherwise). One shows a typo fix and
 * the last one (kept last: the e2e test relies on it) makes the user pick.
 */
export const EXAMPLES = [
  "W/L my lava and dont care skate for his moon",
  "grey evil 4 neighbourly hang",
  "ts zeus thunder + muscles lf moon",
];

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

/** Name and price as separate strings, so the UI can put the price on its own line. */
export function optionParts(item: { name: string; value: number | null; approx: boolean }) {
  return {
    name: item.name,
    price: item.value === null ? "no price data" : `${formatCoins(item.value)}${item.approx ? " approx." : ""}`,
  };
}
