"use client";

import { useEffect, useMemo, useState } from "react";
import { formatCoins } from "@/lib/coins";
import type { ListItem } from "@/lib/search";
import { MAX_ITEMS_PER_SIDE, MAX_QTY, sideItems, type Trade, type TradeLine } from "@/lib/share";
import { trackOncePerSession } from "@/lib/track";
import { computeVerdict } from "@/lib/verdict";
import { ApproxMark } from "./ApproxMark";
import { ItemPicker } from "./ItemPicker";
import { QtyStepper } from "./QtyStepper";
import { VerdictPanel } from "./VerdictPanel";

type SideKey = "give" | "get";

/**
 * Two-sided W/F/L calculator. Everything runs in the browser over the item list the
 * page was rendered with: no request per change, instant on a phone.
 * `initial` prefills it (share links and "Open in calculator" from the paste checker).
 */
export function Calculator({ gameSlug, items, initial }: { gameSlug: string; items: ListItem[]; initial?: Trade }) {
  const [trade, setTrade] = useState<Trade>(initial ?? { give: [], get: [] });
  const [touched, setTouched] = useState(false);
  const bySlug = useMemo(() => new Map(items.map((i) => [i.slug, i])), [items]);

  const give = sideItems(trade.give, bySlug);
  const get = sideItems(trade.get, bySlug);
  const verdict = computeVerdict(give, get);

  // Count "used the calculator" once per session, the first time the user's own input
  // produces a verdict. Opening a shared link alone doesn't count.
  useEffect(() => {
    if (touched && verdict.verdict) trackOncePerSession(gameSlug, "calculator_use");
  }, [touched, verdict.verdict, gameSlug]);

  const update = (side: SideKey, fn: (lines: TradeLine[]) => TradeLine[]) => {
    setTouched(true);
    setTrade((t) => ({ ...t, [side]: fn(t[side]) }));
  };
  const add = (side: SideKey, slug: string) =>
    update(side, (lines) =>
      lines.some((l) => l.slug === slug)
        ? lines.map((l) => (l.slug === slug ? { ...l, qty: Math.min(l.qty + 1, MAX_QTY) } : l))
        : [...lines, { slug, qty: 1 }],
    );

  const sideCard = (side: SideKey, title: string) => {
    const lines = side === "give" ? give : get;
    const total = side === "give" ? verdict.giveTotal : verdict.getTotal;
    return (
      <section className="space-y-3 rounded-2xl border border-black/15 p-4 dark:border-white/20">
        <h2 className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-bold">{title}</span>
          <span className="tabular-nums font-semibold">{lines.length > 0 && total > 0 ? formatCoins(total) : ""}</span>
        </h2>
        {lines.length > 0 && (
          <ul className="divide-y divide-black/10 dark:divide-white/15">
            {lines.map(({ item, qty }) => (
              <li key={item.slug} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block font-medium break-words">{item.name}</span>
                  <span className="block text-xs tabular-nums text-foreground/75">
                    {item.value === null ? (
                      <span className="font-semibold text-amber-700 dark:text-amber-300">No price data: not counted</span>
                    ) : (
                      <>
                        {formatCoins(item.value)}
                        {qty > 1 && ` each`}
                        {item.approx && (
                          <span className="ml-1">
                            <ApproxMark />
                          </span>
                        )}
                      </>
                    )}
                  </span>
                </span>
                <QtyStepper
                  qty={qty}
                  label={item.name}
                  onChange={(q) => update(side, (ls) => ls.map((l) => (l.slug === item.slug ? { ...l, qty: q } : l)))}
                />
                <button
                  type="button"
                  onClick={() => update(side, (ls) => ls.filter((l) => l.slug !== item.slug))}
                  aria-label={`Remove ${item.name}`}
                  className="flex size-11 items-center justify-center rounded-lg text-xl opacity-70 hover:bg-red-500/15 hover:opacity-100"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        {lines.length < MAX_ITEMS_PER_SIDE ? (
          <ItemPicker items={items} onPick={(i) => add(side, i.slug)} />
        ) : (
          <p className="text-sm opacity-70">Up to {MAX_ITEMS_PER_SIDE} different items per side.</p>
        )}
      </section>
    );
  };

  const empty = trade.give.length === 0 && trade.get.length === 0;

  return (
    <div className="space-y-3">
      {sideCard("give", "You give")}
      <div className="flex justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            setTouched(true);
            setTrade((t) => ({ give: t.get, get: t.give }));
          }}
          className="min-h-11 rounded-full border border-black/20 px-4 text-sm font-semibold dark:border-white/25"
        >
          ⇅ Swap sides
        </button>
        {!empty && (
          <button
            type="button"
            onClick={() => {
              setTouched(true);
              setTrade({ give: [], get: [] });
            }}
            className="min-h-11 rounded-full border border-black/20 px-4 text-sm font-semibold dark:border-white/25"
          >
            Clear
          </button>
        )}
      </div>
      {sideCard("get", "You get")}
      {!empty && <VerdictPanel gameSlug={gameSlug} verdict={verdict} trade={trade} give={give} get={get} />}
    </div>
  );
}
