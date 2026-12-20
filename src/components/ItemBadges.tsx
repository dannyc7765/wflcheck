import { formatCoins } from "@/lib/coins";
import { APPROX_NOTE } from "@/lib/site";

/**
 * Rarity colours match the in-game card colours, so players recognise them.
 * "Custom" is the game's seventh tier: it gets its own look (navy with a star,
 * like its cards) and isn't placed above or below the others.
 */
const RARITY_STYLES: Record<string, string> = {
  Diamond: "bg-sky-500/20 text-sky-800 dark:text-sky-200",
  Amethyst: "bg-purple-500/20 text-purple-800 dark:text-purple-200",
  Ruby: "bg-red-500/20 text-red-800 dark:text-red-200",
  Gold: "bg-yellow-500/25 text-yellow-900 dark:text-yellow-200",
  Silver: "bg-zinc-400/25 text-zinc-800 dark:text-zinc-200",
  Bronze: "bg-orange-800/20 text-orange-900 dark:text-orange-200",
  Custom: "bg-indigo-950 text-white dark:bg-indigo-300 dark:text-indigo-950",
};

export function RarityBadge({ rarity }: { rarity: string | null }) {
  if (!rarity) return null;
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${RARITY_STYLES[rarity] ?? "bg-black/10"}`}
    >
      {rarity === "Custom" ? "★ Custom" : rarity}
    </span>
  );
}

/** Price in coins, or a plain "no price data" note. Approximate prices get a small marker. */
export function Price({ value, approx, size = "md" }: { value: number | null; approx: boolean; size?: "md" | "lg" }) {
  const big = size === "lg" ? "text-4xl" : "text-lg";
  if (value === null) {
    return <span className={`${size === "lg" ? "text-xl" : "text-sm"} opacity-70`}>No price data yet</span>;
  }
  return (
    <span className="inline-flex items-baseline gap-1">
      <span className={`${big} font-bold tabular-nums`}>{formatCoins(value)}</span>
      {approx && <ApproxMark />}
    </span>
  );
}

/** The "approx." marker. Same look and same explanation everywhere it appears. */
export function ApproxMark() {
  return (
    <abbr title={APPROX_NOTE} className="rounded bg-black/10 px-1 text-xs no-underline dark:bg-white/15">
      approx.
    </abbr>
  );
}
