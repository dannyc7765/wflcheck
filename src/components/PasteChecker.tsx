"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { EXAMPLES, initialChecker, itemsToCount, optionParts, pickItem, rowStatus, runCheck, updateRow, type Row } from "@/lib/checker";
import { buildIndex } from "@/lib/parser";
import { PASTE_PLACEHOLDER } from "@/lib/samples";
import type { ListItem } from "@/lib/search";
import { mergeLines, sideItems, tradePath, type Trade } from "@/lib/share";
import { LOGIN_PROMISE } from "@/lib/site";
import { track } from "@/lib/track";
import { computeVerdict } from "@/lib/verdict";
import { ItemCard } from "./ItemCard";
import { ItemPicker } from "./ItemPicker";
import { QtyStepper } from "./QtyStepper";
import { VerdictPanel } from "./VerdictPanel";

const SEARCH = "__search";
const IGNORE = "__ignore";

/**
 * Paste a trade post, see what each phrase matched, fix anything wrong, get the verdict.
 * Parsing runs on the device (src/lib/parser.ts): the pasted text is never sent anywhere.
 */
export function PasteChecker({ gameSlug, shortName, items }: { gameSlug: string; shortName: string; items: ListItem[] }) {
  const [state, setState] = useState(initialChecker);
  const [searching, setSearching] = useState<number | null>(null);
  const { text, rows, notices } = state;
  const textareaId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const counted = useRef(new Set<string>()); // items already counted during this visit

  const index = useMemo(() => buildIndex(items), [items]);
  const bySlug = useMemo(() => new Map(items.map((i) => [i.slug, i])), [items]);

  /**
   * Drop focus from the textarea first. On iOS, if it still has focus, the keyboard can
   * commit its pending input when focus moves and overwrite the text an example button
   * just set. It also closes the keyboard, which would cover the verdict.
   */
  function check(input: string) {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const next = runCheck(state, input, index);
    setState(next);
    setSearching(null);
    const slugs = next.rows!.flatMap((r) => r.slug ?? []);
    if (slugs.length > 0) track(gameSlug, "paste_check", itemsToCount(input, slugs, counted.current));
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

  // The answer sits right under the form, but on a phone that's below the fold. Bring it
  // up after each check, and again once the last unclear item is picked.
  const answered = rows !== null && toPick.length === 0;
  useEffect(() => {
    if (state.checkId === 0) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, [state.checkId, answered]);

  const label = (slug: string) => {
    const item = bySlug.get(slug);
    if (!item) return slug;
    const { name, price } = optionParts(item);
    return `${name} · ${price}`;
  };

  const row = (r: Row, i: number) => {
    const { tone, label: status } = rowStatus(r);
    const needsPick = tone === "pick";
    const value = searching === i ? SEARCH : r.slug ?? (r.dismissed ? IGNORE : "");
    const picked = r.slug ? bySlug.get(r.slug) : undefined;

    const correction = (
      <>
        <label className="block">
          <span className="flex items-baseline justify-between gap-2 pb-1 text-sm">
            <span className="min-w-0 break-words">
              <span className="sr-only">Item for </span>
              {r.qty > 1 && !r.slug && <span className="font-semibold">{r.qty}x </span>}
              <q>{r.text}</q>
            </span>
            <span className={`shrink-0 text-xs font-semibold ${tone === "none" ? "text-danger" : needsPick ? "text-notice" : "text-muted"}`}>
              {status}
            </span>
          </span>
          <select
            value={value}
            onChange={(e) => {
              const v = e.target.value;
              if (v === SEARCH) return setSearching(i);
              setSearching(null);
              setState((st) => pickItem(st, i, v === IGNORE || v === "" ? null : v));
            }}
            className="field"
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
      </>
    );

    return (
      <li key={r.key}>
        {picked ? (
          <ItemCard
            item={picked}
            each={r.qty > 1}
            controls={<QtyStepper qty={r.qty} label={picked.name} onChange={(q) => setState((st) => updateRow(st, i, { qty: q }))} />}
          >
            <div className="mt-1 space-y-1 border-t border-line pt-2">{correction}</div>
          </ItemCard>
        ) : (
          <div className={`space-y-1 rounded-xl border-2 border-dashed p-2.5 ${needsPick ? "border-notice" : "border-danger"}`}>{correction}</div>
        )}
      </li>
    );
  };

  const sideList = (side: "give" | "get", title: string) => {
    const list = (rows ?? []).map((r, i) => [r, i] as const).filter(([r]) => r.side === side);
    return (
      <section className="space-y-2">
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        {list.length > 0 ? (
          <ul className="space-y-2">{list.map(([r, i]) => row(r, i))}</ul>
        ) : (
          <p className="rounded-xl border-2 border-dashed border-line p-3 text-sm text-muted">
            Nothing found for this side.{" "}
            {path === null && trade.give.length + trade.get.length > 0 && "Use \u201Cfor\u201D between the sides, or finish it in the calculator."}
          </p>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) check(text);
          else textareaRef.current?.focus();
        }}
        className="space-y-3"
      >
        <div className="space-y-1.5">
          <label htmlFor={textareaId} className="block font-semibold">
            Paste your {shortName} trade
          </label>
          <textarea
            ref={textareaRef}
            id={textareaId}
            value={text}
            onChange={(e) => {
              const value = e.target.value;
              setState((st) => ({ ...st, text: value }));
            }}
            rows={2}
            placeholder={PASTE_PLACEHOLDER}
            className="field block text-lg"
          />
          <p className="text-sm text-muted">🔒 {LOGIN_PROMISE}</p>
        </div>
        <button type="submit" className="btn btn-action font-display min-h-14 w-full text-2xl font-bold tracking-wide uppercase">
          Check trade
        </button>
        <div className="space-y-2">
          <p className="text-sm text-muted">Or try one of these:</p>
          <div className="flex flex-wrap gap-2 text-sm">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => check(ex)}
                className="min-h-11 max-w-full rounded-xl border-2 border-line px-3 py-1.5 text-left hover:border-muted"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      </form>

      {rows && (
        // scroll-mt: stop below the sticky tabs.
        <div ref={resultRef} className="scroll-mt-16 space-y-5">
          {toPick.length > 0 ? (
            <p className="rounded-2xl border-2 border-notice p-4 text-center font-semibold">
              Pick the right item for {toPick.map((r) => `\u201C${r.text}\u201D`).join(", ")} to see the verdict.
            </p>
          ) : (
            trade.give.length + trade.get.length > 0 && (
              <VerdictPanel gameSlug={gameSlug} verdict={verdict} trade={trade} give={give} get={get} sides="below" />
            )
          )}

          {notices.length > 0 && (
            <ul className="space-y-1 text-sm">
              {notices.map((n) => (
                <li key={n} className="rounded-lg bg-raised px-3 py-2">
                  {n}
                </li>
              ))}
            </ul>
          )}
          {unmatched.length > 0 && (
            <p className="rounded-lg bg-raised px-3 py-2 text-sm text-danger">
              Not counted ({unmatched.length}): {unmatched.map((r) => `\u201C${r.text}\u201D`).join(", ")}
            </p>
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
                  className="btn text-sm"
                >
                  ⇅ Wrong way round? Swap sides
                </button>
              </div>
              {sideList("get", "You get")}
            </>
          )}
          {path && toPick.length === 0 && (
            <p className="text-center">
              <Link href={path} className="inline-block min-h-11 py-2 font-semibold underline">
                Open in calculator to edit
              </Link>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
