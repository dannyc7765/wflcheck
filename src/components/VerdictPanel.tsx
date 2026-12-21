"use client";

import { useState } from "react";
import { formatCoins } from "@/lib/coins";
import { discordText, tradePath, type Trade } from "@/lib/share";
import { track } from "@/lib/track";
import { explainVerdict, formatDiff, VERDICT_WORD, type Verdict } from "@/lib/verdict";
import { VerdictTile } from "./VerdictTile";

/**
 * The answer: a big W / F / L, both totals, the difference, one line of explanation,
 * the warnings from verdict.ts, and the share buttons. While one side is still empty
 * there is nothing to answer yet, so it's only a small hint.
 */
export function VerdictPanel({
  gameSlug,
  verdict,
  trade,
  give,
  get,
  sides,
}: {
  gameSlug: string;
  verdict: Verdict;
  trade: Trade;
  give: { name: string; qty: number }[];
  get: { name: string; qty: number }[];
  sides: "above" | "below"; // where the item lists are, for the hint's arrow
}) {
  const [copied, setCopied] = useState<"link" | "text" | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const path = tradePath(gameSlug, trade);
  const v = verdict;
  const missing = give.length === 0 ? "give" : get.length === 0 ? "get" : null;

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

  if (missing) {
    return (
      <p role="status" className="rounded-2xl border-2 border-dashed border-line p-4 text-center font-semibold text-muted">
        Add what you {missing} <span aria-hidden>{sides === "above" ? "\u2191" : "\u2193"}</span> to see W, F or L
      </p>
    );
  }

  // Both sides have items here, so a total of 0 means none of them has a price.
  const total = (n: number) => (n === 0 ? "No price data" : formatCoins(n));

  return (
    // overflow-hidden keeps the confetti inside the panel (no sideways scroll at 375px).
    <section aria-live="polite" className="space-y-4 overflow-hidden rounded-2xl bg-surface p-4 pt-6">
      <VerdictTile verdict={v.verdict} />
      <div className="text-center">
        <p className="font-display text-4xl font-bold uppercase">
          {v.verdict ? VERDICT_WORD[v.verdict] : "No verdict yet"}
          {v.diff !== null && <span className="ml-3 text-muted">{formatDiff(v.diff)}</span>}
        </p>
        <p className="mt-1 text-sm text-balance text-muted">{explainVerdict(v, formatCoins)}</p>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-raised p-2">
          <dt className="text-sm text-muted">You give</dt>
          <dd className="text-lg font-bold tabular-nums">{total(v.giveTotal)}</dd>
        </div>
        <div className="rounded-xl bg-raised p-2">
          <dt className="text-sm text-muted">You get</dt>
          <dd className="text-lg font-bold tabular-nums">{total(v.getTotal)}</dd>
        </div>
      </dl>

      {v.warnings.length > 0 && (
        <ul className="space-y-1 text-sm">
          {v.warnings.map((w) => (
            <li key={w} className="rounded-lg bg-raised px-3 py-2 text-notice">
              ⚠ {w}
            </li>
          ))}
        </ul>
      )}

      {path && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => copy("link")}
            className="btn btn-action min-h-12"
          >
            {copied === "link" ? "Link copied ✓" : "Copy link"}
          </button>
          <button
            type="button"
            onClick={() => copy("text")}
            className="btn min-h-12"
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
          className="field"
        />
      )}
      <p className="text-xs text-muted">
        Values are each item&rsquo;s average auction sale (RAP) in coins. Links contain item names only.
      </p>
    </section>
  );
}
