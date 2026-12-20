/**
 * In-game coin amounts (RAP = the game's "average auction sale").
 * Shared by the catalog build, the importer and the UI, so "1.82M" means the
 * same thing everywhere.
 */

/**
 * "C$ 252K" -> 252000, "1.82M" -> 1820000, "94,199" -> 94199.
 * 0 and "--" both mean "no recorded sales" in-game, so they become null (unknown), never 0.
 * Returns undefined for text that isn't an amount, so callers can flag it.
 */
export function parseRap(raw: string): number | null | undefined {
  const s = raw.replace(/C\$/i, "").replace(/,/g, "").trim().toUpperCase();
  if (s === "" || s === "--") return null;
  const m = /^(\d+(?:\.\d+)?)([KM]?)$/.exec(s);
  if (!m) return undefined;
  const mult = m[2] === "M" ? 1_000_000 : m[2] === "K" ? 1_000 : 1;
  const n = Math.round(Number(m[1]) * mult);
  return n === 0 ? null : n;
}

/**
 * Same style as the game's cards, so players recognise the numbers:
 * under 100K in full ("C$ 94,199"), then K ("C$ 252K"), then M with two decimals ("C$ 1.82M").
 */
export function formatCoins(n: number): string {
  if (n >= 1_000_000) return `C$ ${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 100_000) return `C$ ${Math.round(n / 1_000)}K`;
  return `C$ ${Math.round(n).toLocaleString("en-US")}`;
}
