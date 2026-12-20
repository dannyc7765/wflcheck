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
  /**
   * How much bigger one side is than the other, signed from your point of view:
   * +0.15 = you get 15% more than you give, -0.15 = you give 15% more than you get.
   * Measured against the smaller side, so both traders see the same number (DECISIONS.md #20).
   * Null when a side has nothing priced.
   */
  diff: number | null;
  verdict: "W" | "F" | "L" | null;
  unpriced: string[]; // names of items left out of the totals
  approxCount: number; // priced items whose price is approximate
  warnings: string[];
};

/**
 * THE fair band (DECISIONS.md #20): a trade is Fair when the bigger side is worth at
 * most 10% more than the smaller side. Change it here and only here.
 *
 * Why 10%: RAP is an average of past auction sales read from screenshots, so two
 * sides within a few percent are indistinguishable. 5% would flip verdicts on that
 * noise; 20% would call a clear overpay (1.2x) "Fair", which traders call a W.
 */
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

  // Bigger / smaller, so both traders get the same verdict and the same number. With
  // (get - give) / give, giving 100 for 111 is +11% (W) but giving 111 for 100 is -9.9% (F).
  const overpay = Math.max(giveTotal, getTotal) / Math.min(giveTotal, getTotal) - 1;
  const diff = getTotal >= giveTotal ? overpay : -overpay;
  const verdict = overpay <= fairBand + 1e-9 ? "F" : diff > 0 ? "W" : "L";
  return { giveTotal, getTotal, diff, verdict, unpriced, approxCount, warnings };
}

export const VERDICT_WORD = { W: "Win", F: "Fair", L: "Lose" } as const;

/** "+8%", "-12%", "0%": signed, whole percent. */
export function formatDiff(diff: number): string {
  const pct = Math.round(diff * 100);
  return `${pct > 0 ? "+" : pct < 0 ? "\u2212" : ""}${Math.abs(pct)}%`;
}

/**
 * The one-line explanation under the big badge, e.g.
 * "You give C$ 7.08M, you get C$ 6.49M (−9%): within the 10% fair band."
 */
export function explainVerdict(v: Verdict, format: (n: number) => string): string {
  if (v.verdict === null || v.diff === null) {
    if (v.giveTotal === 0 && v.getTotal === 0) return "Add priced items to both sides to get a verdict.";
    return v.giveTotal === 0
      ? "Nothing on the give side has a price yet, so there's nothing to compare."
      : "Nothing on the get side has a price yet, so there's nothing to compare.";
  }
  const band = `${Math.round(FAIR_BAND * 100)}%`;
  const reason =
    v.verdict === "F"
      ? `within the ${band} fair band`
      : v.verdict === "W"
        ? `you get ${formatDiff(v.diff).slice(1)} more than you give`
        : `you give ${formatDiff(v.diff).slice(1)} more than you get`;
  const pct = v.verdict === "F" ? ` (${formatDiff(v.diff)})` : ""; // W/L already say it in words
  return `You give ${format(v.giveTotal)}, you get ${format(v.getTotal)}${pct}: ${reason}.`;
}
