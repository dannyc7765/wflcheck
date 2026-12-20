/**
 * Win / Fair / Lose for a trade, using RAP (the game's average auction sale)
 * as the value. See DECISIONS.md #18 for why RAP and not community values.
 *
 * Items with no recorded sales have no price, so they are left out of both
 * totals and reported by name instead of being counted as 0 (which would make
 * a trade look worse than it is) or guessed.
 */

export type TradeItem = {
  name: string;
  rap: number | null; // null = no recorded sales yet
  approx: boolean; // low-confidence price ("approx." in the UI)
  qty?: number; // default 1
};

export type Verdict = {
  giveTotal: number;
  getTotal: number;
  /** (get - give) / give, e.g. 0.15 = you get 15% more. Null when the give side has no priced items. */
  diff: number | null;
  verdict: "W" | "F" | "L" | null;
  unpriced: string[]; // names of items left out of the totals
  approxCount: number; // priced items whose price is approximate
  warnings: string[];
};

/** Default fair band: within ±10% counts as Fair (from the plan; can move to game config later). */
export const FAIR_BAND = 0.1;

export function computeVerdict(give: TradeItem[], get: TradeItem[], fairBand = FAIR_BAND): Verdict {
  const total = (side: TradeItem[]) =>
    side.reduce((sum, i) => (i.rap === null ? sum : sum + i.rap * (i.qty ?? 1)), 0);
  const giveTotal = total(give);
  const getTotal = total(get);

  const all = [...give, ...get];
  const unpriced = [...new Set(all.filter((i) => i.rap === null).map((i) => i.name))];
  const approxCount = all.filter((i) => i.rap !== null && i.approx).length;

  const warnings: string[] = [];
  if (unpriced.length > 0) {
    warnings.push(
      `${unpriced.length} ${unpriced.length === 1 ? "item has" : "items have"} no price data yet and ${unpriced.length === 1 ? "isn't" : "aren't"} counted: ${unpriced.join(", ")}.`,
    );
  }
  if (approxCount > 0) {
    warnings.push(`${approxCount} ${approxCount === 1 ? "price is" : "prices are"} approximate.`);
  }

  // With nothing priced on one side there is nothing to compare against.
  if (giveTotal === 0 || getTotal === 0) {
    return { giveTotal, getTotal, diff: null, verdict: null, unpriced, approxCount, warnings };
  }

  const diff = (getTotal - giveTotal) / giveTotal;
  const verdict = Math.abs(diff) <= fairBand ? "F" : diff > 0 ? "W" : "L";
  return { giveTotal, getTotal, diff, verdict, unpriced, approxCount, warnings };
}
