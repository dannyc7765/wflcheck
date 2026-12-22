import { formatCoins } from "./coins";
import { formatDiff, VERDICT_WORD, type Verdict } from "./verdict";

/**
 * Shareable verdict links (DECISIONS.md #12): /nflu/t/<give>/<get>, where each side
 * is item slugs joined by "+" and a repeated slug means quantity:
 *   /nflu/t/griddy+griddy+moon/neighborly-hang
 * Only known slugs go in, so nothing personal (usernames, pasted text) can leak via a link.
 */

export type TradeLine = { slug: string; qty: number };
export type Trade = { give: TradeLine[]; get: TradeLine[] };

/** Different items per side. Keeps links short enough to paste and the OG card readable. */
export const MAX_ITEMS_PER_SIDE = 8;
/** Copies of one item. Also the parser's quantity cap. */
export const MAX_QTY = 10;

/** Merge repeats of the same slug and drop empty lines. Keeps first-seen order. */
export function mergeLines(lines: TradeLine[]): TradeLine[] {
  const qty = new Map<string, number>();
  for (const l of lines) if (l.qty > 0) qty.set(l.slug, (qty.get(l.slug) ?? 0) + l.qty);
  return [...qty].map(([slug, q]) => ({ slug, qty: Math.min(q, MAX_QTY) }));
}

/** Sorted by slug, so one trade always has one URL (better CDN cache hits). */
export function encodeSide(lines: TradeLine[]): string {
  return mergeLines(lines)
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .flatMap((l) => Array<string>(l.qty).fill(l.slug))
    .join("+");
}

/** The share path, or null when a side is empty or over the limits (no link for those). */
export function tradePath(gameSlug: string, trade: Trade): string | null {
  const give = mergeLines(trade.give);
  const get = mergeLines(trade.get);
  if (give.length === 0 || get.length === 0) return null;
  if (give.length > MAX_ITEMS_PER_SIDE || get.length > MAX_ITEMS_PER_SIDE) return null;
  return `/${gameSlug}/t/${encodeSide(give)}/${encodeSide(get)}`;
}

/**
 * One path segment back into lines. Returns null (-> 404) for an unknown slug, an empty
 * side, too many items or too many copies, so junk URLs never render as real pages.
 * Accepts "%2B" and spaces too: some apps re-encode "+" when a link is copied around.
 */
export function decodeSide(segment: string, knownSlugs: ReadonlySet<string>): TradeLine[] | null {
  let text: string;
  try {
    text = decodeURIComponent(segment);
  } catch {
    return null;
  }
  if (text.length > 2000) return null;
  const slugs = text.split(/[+ ]/).filter(Boolean);
  if (slugs.length === 0 || !slugs.every((s) => knownSlugs.has(s))) return null;

  const qty = new Map<string, number>();
  for (const s of slugs) qty.set(s, (qty.get(s) ?? 0) + 1);
  if (qty.size > MAX_ITEMS_PER_SIDE || [...qty.values()].some((q) => q > MAX_QTY)) return null;
  return [...qty].map(([slug, q]) => ({ slug, qty: q }));
}

export type DecodedTrade = { trade: Trade; canonicalPath: string; isCanonical: boolean };

/** Both segments. isCanonical is false when the page should redirect to canonicalPath. */
export function decodeTrade(
  gameSlug: string,
  giveSegment: string,
  getSegment: string,
  knownSlugs: ReadonlySet<string>,
): DecodedTrade | null {
  const give = decodeSide(giveSegment, knownSlugs);
  const get = decodeSide(getSegment, knownSlugs);
  if (!give || !get) return null;
  const trade = { give, get };
  const canonicalPath = tradePath(gameSlug, trade)!;
  const isCanonical = canonicalPath === `/${gameSlug}/t/${decodeSafe(giveSegment)}/${decodeSafe(getSegment)}`;
  return { trade, canonicalPath, isCanonical };
}

function decodeSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** "2x Griddy + Moon": how a side reads in titles, the OG card and Discord text. */
export function sideLabel(lines: { name: string; qty: number }[]): string {
  return lines.map((l) => (l.qty > 1 ? `${l.qty}x ${l.name}` : l.name)).join(" + ");
}

/** Page and card title: "Win: Grey Evil for Olympus Wings" (from the giver's side). */
export function tradeTitle(
  verdict: Verdict["verdict"],
  give: { name: string; qty: number }[],
  get: { name: string; qty: number }[],
): string {
  const head = verdict ? VERDICT_WORD[verdict] : "W/F/L check";
  return `${head}: ${sideLabel(give)} for ${sideLabel(get)}`;
}

/**
 * The "Copy text" summary for Discord. Short, plain text, no markdown tricks, ends with
 * the link (Discord unfurls it into the preview card). The bot adds its own link.
 */
export function discordText(
  v: Verdict,
  give: { name: string; qty: number }[],
  get: { name: string; qty: number }[],
  url?: string,
): string {
  const total = (n: number, side: { name: string }[]) =>
    side.length > 0 && n === 0 ? "no price data" : formatCoins(n);
  const head =
    v.verdict && v.diff !== null
      ? `${VERDICT_WORD[v.verdict].toUpperCase()} (${formatDiff(v.diff)})`
      : "No verdict yet";
  const lines = [
    `W/F/L check: ${head}`,
    `Give: ${sideLabel(give)} (${total(v.giveTotal, give)})`,
    `Get: ${sideLabel(get)} (${total(v.getTotal, get)})`,
  ];
  if (v.unpriced.length > 0) lines.push(`Not counted (no price yet): ${v.unpriced.join(", ")}`);
  if (url) lines.push(url);
  return lines.join("\n");
}

/** Lines -> verdict inputs, using the item list. Unknown slugs are skipped. */
export function sideItems<T extends { slug: string; name: string; value: number | null; approx: boolean }>(
  lines: TradeLine[],
  bySlug: ReadonlyMap<string, T>,
): { item: T; qty: number; name: string; rap: number | null; approx: boolean }[] {
  return lines.flatMap((l) => {
    const item = bySlug.get(l.slug);
    return item ? [{ item, qty: l.qty, name: item.name, rap: item.value, approx: item.approx }] : [];
  });
}

/** The calculator with one item already on the give side (item pages link to it, DECISIONS.md #43). */
export function calculatorPath(gameSlug: string, giveSlug: string): string {
  return `/${gameSlug}/calc?give=${encodeURIComponent(giveSlug)}`;
}

/** The trade a calculator link starts with, or undefined for a missing or unknown item. */
export function tradeFromGive(give: string | null, items: { slug: string }[]): Trade | undefined {
  return items.some((i) => i.slug === give) ? { give: [{ slug: give!, qty: 1 }], get: [] } : undefined;
}
