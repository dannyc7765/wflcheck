"use client";

import { useState } from "react";
import { formatCoins } from "@/lib/coins";
import { discordText, tradePath, type Trade } from "@/lib/share";
import { track } from "@/lib/track";
import { explainVerdict, formatDiff, VERDICT_WORD, type Verdict } from "@/lib/verdict";

const BADGE: Record<"W" | "F" | "L", string> = {
  W: "bg-green-600 text-white",
  F: "bg-amber-400 text-black",
  L: "bg-red-600 text-white",
};

/**
 * The answer: a big W / F / L, both totals, the difference, one line of explanation,
 * the warnings from verdict.ts, and the share buttons.
 */
export function VerdictPanel({
  gameSlug,
  verdict,
  trade,
  give,
  get,
}: {
  gameSlug: string;
  verdict: Verdict;
  trade: Trade;
  give: { name: string; qty: number }[];
  get: { name: string; qty: number }[];
}) {
  const [copied, setCopied] = useState<"link" | "text" | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const path = tradePath(gameSlug, trade);
  const v = verdict;

  async function copy(kind: "link" | "text") {
    if (!path) return;
    const url = `${window.location.origin}${path}`;
    const text = kind === "link" ? url : discordText(v, give, get, url);
    track(gameSlug, "share");
    try {
      await navigator.clipboard.writeText(text);
      setFallback(null);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard blocked (old browser, in-app webview): show the text to copy by hand.
      setFallback(text);
    }
  }

  const total = (n: number, count: number) => (count > 0 && n === 0 ? "No price data" : formatCoins(n));

  return (
    <section aria-live="polite" className="space-y-4 rounded-2xl border border-black/15 p-4 dark:border-white/20">
      <div className="flex items-center gap-4">
        <div
          className={`flex size-24 shrink-0 items-center justify-center rounded-2xl text-6xl font-black ${v.verdict ? BADGE[v.verdict] : "bg-black/10 dark:bg-white/15"}`}
          aria-hidden
        >
          {v.verdict ?? "?"}
        </div>
        <div className="min-w-0">
          <p className="text-2xl font-bold">
            {v.verdict ? VERDICT_WORD[v.verdict] : "No verdict yet"}
            {v.diff !== null && <span className="ml-2 text-lg font-semibold opacity-80">{formatDiff(v.diff)}</span>}
          </p>
          <p className="text-sm">{explainVerdict(v, formatCoins)}</p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-lg bg-black/5 p-2 dark:bg-white/10">
          <dt className="text-xs uppercase opacity-70">You give</dt>
          <dd className="font-bold tabular-nums">{total(v.giveTotal, give.length)}</dd>
        </div>
        <div className="rounded-lg bg-black/5 p-2 dark:bg-white/10">
          <dt className="text-xs uppercase opacity-70">You get</dt>
          <dd className="font-bold tabular-nums">{total(v.getTotal, get.length)}</dd>
        </div>
      </dl>

      {v.warnings.length > 0 && (
        <ul className="space-y-1 text-sm">
          {v.warnings.map((w) => (
            <li key={w} className="rounded-lg bg-amber-500/15 px-3 py-2 text-amber-900 dark:text-amber-200">
              ⚠ {w}
            </li>
          ))}
        </ul>
      )}

      {path && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => copy("link")}
            className="min-h-12 rounded-lg bg-foreground px-3 font-semibold text-background"
          >
            {copied === "link" ? "Link copied ✓" : "Copy link"}
          </button>
          <button
            type="button"
            onClick={() => copy("text")}
            className="min-h-12 rounded-lg border border-black/25 px-3 font-semibold dark:border-white/30"
          >
            {copied === "text" ? "Text copied ✓" : "Copy text"}
          </button>
        </div>
      )}
      {fallback && (
        <textarea
          readOnly
          value={fallback}
          rows={fallback.split("\n").length}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Copy this text"
          className="w-full rounded-lg border border-black/20 bg-transparent p-2 text-sm dark:border-white/25"
        />
      )}
      <p className="text-xs opacity-70">
        Values are each item&rsquo;s average auction sale (RAP) in coins. Links contain item names only.
      </p>
    </section>
  );
}
