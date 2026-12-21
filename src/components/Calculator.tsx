"use client";

import { useEffect, useMemo, useState } from "react";
import { formatCoins } from "@/lib/coins";
import type { ListItem } from "@/lib/search";
import { MAX_ITEMS_PER_SIDE, MAX_QTY, sideItems, type Trade, type TradeLine } from "@/lib/share";
import { trackOncePerSession } from "@/lib/track";
import { computeVerdict } from "@/lib/verdict";
import { ItemCard } from "./ItemCard";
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
      <section className="space-y-3 rounded-2xl bg-surface/60 p-3">
        <h2 className="flex items-baseline justify-between gap-2">
          <span className="font-display text-2xl font-bold">{title}</span>
          <span className="font-bold tabular-nums">{lines.length === 0 ? "\u2014" : total > 0 ? formatCoins(total) : "No price data"}</span>
        </h2>
        {lines.length > 0 && (
          <ul className="space-y-2">
            {lines.map(({ item, qty }) => (
              <li key={item.slug}>
                <ItemCard
                  item={item}
                  each={qty > 1}
                  action={
                    <button
                      type="button"
                      onClick={() => update(side, (ls) => ls.filter((l) => l.slug !== item.slug))}
                      aria-label={`Remove ${item.name}`}
                      className="-my-2.5 -mr-2.5 ml-auto flex size-11 items-center justify-center rounded-lg text-lg text-muted hover:text-foreground"
                    >
                      ✕
                    </button>
                  }
                  controls={
                    <QtyStepper
                      qty={qty}
                      label={item.name}
                      onChange={(q) => update(side, (ls) => ls.map((l) => (l.slug === item.slug ? { ...l, qty: q } : l)))}
                    />
                  }
                />
              </li>
            ))}
          </ul>
        )}
        {lines.length < MAX_ITEMS_PER_SIDE ? (
          <ItemPicker items={items} onPick={(i) => add(side, i.slug)} />
        ) : (
          <p className="text-sm text-muted">Up to {MAX_ITEMS_PER_SIDE} different items per side.</p>
        )}
      </section>
    );
  };

  const empty = trade.give.length === 0 && trade.get.length === 0;

  return (
    <div className="space-y-3">
      {sideCard("give", "You give")}
      <div className="flex justify-center gap-3">
        <button
          type="button"
          onClick={() => {
            setTouched(true);
            setTrade((t) => ({ give: t.get, get: t.give }));
          }}
          className="btn text-sm"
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
            className="btn text-sm"
          >
            Clear
          </button>
        )}
      </div>
      {sideCard("get", "You get")}
      {!empty && <VerdictPanel gameSlug={gameSlug} verdict={verdict} trade={trade} give={give} get={get} sides="above" />}
    </div>
  );
}
