"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { EXAMPLES, initialChecker, optionParts, pickItem, rowStatus, runCheck, updateRow, type Row } from "@/lib/checker";
import { buildIndex } from "@/lib/parser";
import { formatCoins } from "@/lib/coins";
import { SAMPLE_TRADE } from "@/lib/samples";
import type { ListItem } from "@/lib/search";
import { mergeLines, sideItems, tradePath, type Trade } from "@/lib/share";
import { track } from "@/lib/track";
import { computeVerdict } from "@/lib/verdict";
import { ApproxMark } from "./ApproxMark";
import { ItemPicker } from "./ItemPicker";
import { QtyStepper } from "./QtyStepper";
import { VerdictPanel } from "./VerdictPanel";

const SEARCH = "__search";
const IGNORE = "__ignore";

/**
 * Paste a trade post, see what each phrase matched, fix anything wrong, get the verdict.
 * Parsing runs on the device (src/lib/parser.ts): the pasted text is never sent anywhere.
 */
export function PasteChecker({ gameSlug, items }: { gameSlug: string; items: ListItem[] }) {
  const [state, setState] = useState(initialChecker);
  const [searching, setSearching] = useState<number | null>(null);
  const { text, rows, notices } = state;
  const textareaId = useId();

  const index = useMemo(() => buildIndex(items), [items]);
  const bySlug = useMemo(() => new Map(items.map((i) => [i.slug, i])), [items]);

  function check(input: string) {
    const next = runCheck(state, input, index);
    setState(next);
    setSearching(null);
    if (next.rows!.some((r) => r.slug)) track(gameSlug, "paste_check");
  }

  /**
   * Example buttons: drop focus from the textarea first. On iOS, if the textarea still
   * has focus, the keyboard can commit its pending input when focus moves and overwrite
   * the text we just set, leaving the box empty while results show.
   */
  function checkExample(ex: string) {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    check(ex);
  }

  const trade: Trade = {
    give: mergeLines((rows ?? []).filter((r) => r.side === "give" && r.slug).map((r) => ({ slug: r.slug!, qty: r.qty }))),
    get: mergeLines((rows ?? []).filter((r) => r.side === "get" && r.slug).map((r) => ({ slug: r.slug!, qty: r.qty }))),
  };
  const give = sideItems(trade.give, bySlug);
  const get = sideItems(trade.get, bySlug);
  const verdict = computeVerdict(give, get);
  const toPick = (rows ?? []).filter((r) => r.kind === "ambiguous" && !r.slug && !r.dismissed);
  const unmatched = (rows ?? []).filter((r) => !r.slug && (r.kind === "none" || r.dismissed));
  const path = tradePath(gameSlug, trade);

  const label = (slug: string) => {
    const item = bySlug.get(slug);
    if (!item) return slug;
    const { name, price } = optionParts(item);
    return `${name} · ${price}`;
  };

  const row = (r: Row, i: number) => {
    const { tone, label: status } = rowStatus(r);
    const needsPick = tone === "pick";
    const toneClass =
      tone === "ok" ? "border-black/15 dark:border-white/20" : needsPick ? "border-amber-500 bg-amber-500/10" : "border-red-500/70 bg-red-500/10";
    const statusClass =
      tone === "none" ? "text-red-700 dark:text-red-300" : needsPick ? "text-amber-800 dark:text-amber-200" : "opacity-70";
    const value = searching === i ? SEARCH : r.slug ?? (r.dismissed ? IGNORE : "");
    const picked = r.slug ? bySlug.get(r.slug) : undefined;

    return (
      <li key={r.key} className={`space-y-2 rounded-xl border p-3 ${toneClass}`}>
        <p className="flex items-baseline justify-between gap-2 text-sm">
          <span className="min-w-0 break-words">
            {r.qty > 1 && !r.slug && <span className="font-semibold">{r.qty}x </span>}
            <q className="font-semibold">{r.text}</q>
          </span>
          <span className={`shrink-0 text-xs font-semibold ${statusClass}`}>{status}</span>
        </p>
        {/* Full width: at 375px a select next to the stepper cut the price off. */}
        <label className="block">
          <span className="sr-only">Item for &ldquo;{r.text}&rdquo;</span>
          <select
            value={value}
            onChange={(e) => {
              const v = e.target.value;
              if (v === SEARCH) return setSearching(i);
              setSearching(null);
              setState((st) => pickItem(st, i, v === IGNORE || v === "" ? null : v));
            }}
            className="min-h-11 w-full rounded-lg border border-black/20 bg-background px-2 text-base dark:border-white/25"
          >
            {!r.slug && (
              <option value="" disabled={needsPick}>
                {needsPick ? "Pick the right item…" : r.candidates.length > 0 ? "Not counted (did you mean…?)" : "Not counted"}
              </option>
            )}
            {r.candidates.map((slug) => (
              <option key={slug} value={slug}>
                {label(slug)}
              </option>
            ))}
            <option value={SEARCH}>Search all items…</option>
            {(r.slug || needsPick) && <option value={IGNORE}>Not an item: don&rsquo;t count it</option>}
          </select>
        </label>
        {picked && (
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 text-sm">
              <span className="block break-words font-medium">{picked.name}</span>
              <span className={`block tabular-nums ${picked.value === null ? "font-semibold text-amber-700 dark:text-amber-300" : "text-foreground/80"}`}>
                {picked.value === null ? "No price data: not counted" : formatCoins(picked.value)}
                {r.qty > 1 && picked.value !== null && " each"}
                {picked.approx && picked.value !== null && (
                  <span className="ml-1">
                    <ApproxMark />
                  </span>
                )}
              </span>
            </span>
            <QtyStepper qty={r.qty} label={picked.name} onChange={(q) => setState((st) => updateRow(st, i, { qty: q }))} />
          </div>
        )}
        {searching === i && (
          <ItemPicker
            items={items}
            autoFocus
            placeholder={`Search for "${r.text}"`}
            onPick={(item) => {
              setState((st) => pickItem(st, i, item.slug));
              setSearching(null);
            }}
          />
        )}
      </li>
    );
  };

  const sideList = (side: "give" | "get", title: string) => {
    const list = (rows ?? []).map((r, i) => [r, i] as const).filter(([r]) => r.side === side);
    return (
      <section className="space-y-2">
        <h2 className="text-lg font-bold">{title}</h2>
        {list.length > 0 ? (
          <ul className="space-y-2">{list.map(([r, i]) => row(r, i))}</ul>
        ) : (
          <p className="rounded-xl border border-dashed border-black/20 p-3 text-sm opacity-80 dark:border-white/25">
            Nothing found for this side.{" "}
            {path === null && trade.give.length + trade.get.length > 0 && "Use \u201Cfor\u201D between the sides, or finish it in the calculator."}
          </p>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          check(text);
        }}
        className="space-y-2"
      >
        <label htmlFor={textareaId} className="block font-semibold">
          Paste a trade post
        </label>
        <textarea
          id={textareaId}
          value={text}
          onChange={(e) => {
            const value = e.target.value;
            setState((st) => ({ ...st, text: value }));
          }}
          rows={3}
          placeholder={`e.g. ${SAMPLE_TRADE}`}
          className="w-full rounded-xl border border-black/20 bg-transparent p-3 text-base dark:border-white/25"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="min-h-12 w-full rounded-xl bg-foreground text-lg font-bold text-background disabled:opacity-40"
        >
          Check trade
        </button>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="self-center opacity-70">Try:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => checkExample(ex)}
              className="min-h-11 max-w-full truncate rounded-full border border-black/20 px-3 dark:border-white/25"
            >
              {ex}
            </button>
          ))}
        </div>
      </form>

      {rows && (
        <>
          {notices.length > 0 && (
            <ul className="space-y-1 text-sm">
              {notices.map((n) => (
                <li key={n} className="rounded-lg bg-black/5 px-3 py-2 dark:bg-white/10">
                  ℹ {n}
                </li>
              ))}
            </ul>
          )}

          {rows.length > 0 && (
            <>
              {sideList("give", "You give")}
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() =>
                    setState((st) => ({ ...st, rows: st.rows && st.rows.map((r) => ({ ...r, side: r.side === "give" ? "get" : "give" })) }))
                  }
                  className="min-h-11 rounded-full border border-black/20 px-4 text-sm font-semibold dark:border-white/25"
                >
                  ⇅ Wrong way round? Swap sides
                </button>
              </div>
              {sideList("get", "You get")}
            </>
          )}

          {unmatched.length > 0 && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-800 dark:text-red-200">
              Not counted ({unmatched.length}): {unmatched.map((r) => `\u201C${r.text}\u201D`).join(", ")}
            </p>
          )}

          {toPick.length > 0 ? (
            <p className="rounded-xl border-2 border-amber-500 p-4 text-center font-semibold">
              Pick the right item for {toPick.map((r) => `\u201C${r.text}\u201D`).join(", ")} to see the verdict.
            </p>
          ) : (
            trade.give.length + trade.get.length > 0 && (
              <>
                <VerdictPanel gameSlug={gameSlug} verdict={verdict} trade={trade} give={give} get={get} />
                {path && (
                  <p className="text-center">
                    <Link href={path} className="inline-block min-h-11 py-2 font-semibold underline">
                      Open in calculator to edit →
                    </Link>
                  </p>
                )}
              </>
            )
          )}
        </>
      )}
    </div>
  );
}
