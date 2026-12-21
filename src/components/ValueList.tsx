"use client";

import { useState } from "react";
import { categoryLabel } from "@/lib/game-config";
import { filterItems, type ListItem } from "@/lib/search";
import { parseRap } from "@/lib/coins";
import { RARITIES } from "@/lib/theme";
import { ItemCard } from "./ItemCard";

/**
 * Cards rendered at first, and per "Show more" tap. Rendering and hydrating all 720
 * items cost ~600 ms of blocking time on a mid-range phone (Lighthouse 85); search and
 * filters still run over every item. See DECISIONS.md #35.
 */
const PAGE_SIZE = 100;

/**
 * Search and filters run in the browser over the full list (several hundred items).
 * Why: each keystroke is instant on a phone and costs zero server requests;
 * the list itself arrives inside the cached page HTML.
 */
export function ValueList({
  gameSlug,
  items,
  categories,
}: {
  gameSlug: string;
  items: ListItem[];
  categories: string[];
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [rarity, setRarity] = useState("");
  const [sort, setSort] = useState<"rap" | "name">("rap");
  const [minValue, setMinValue] = useState("");
  const [maxValue, setMaxValue] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  // Any filter change starts again from the top of the new results.
  const filter = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setLimit(PAGE_SIZE);
  };

  // Accept amounts the way players write them: "500k", "1.5m", "94,199".
  const toCoins = (s: string) => parseRap(s) ?? undefined;
  const results = filterItems(items, {
    query,
    category,
    rarity,
    sort,
    minValue: toCoins(minValue),
    maxValue: toCoins(maxValue),
  });

  const chip = (value: string, label: string) => (
    <button
      key={label}
      type="button"
      data-rarity={value}
      aria-pressed={rarity === value}
      onClick={() => {
        setRarity(value);
        setLimit(PAGE_SIZE);
      }}
      className={`font-display min-h-11 rounded-lg border-2 border-(--rarity) text-sm font-semibold uppercase ${rarity === value ? "bg-(--rarity) text-background" : "text-(--rarity)"}`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label className="block">
          <span className="sr-only">Search items</span>
          <input
            type="search"
            value={query}
            onChange={filter(setQuery)}
            placeholder='Search, e.g. "olymp wings"'
            className="field"
            autoComplete="off"
          />
        </label>
        {/* 8 chips in a 4x2 grid: every rarity is visible at 375px without scrolling sideways. */}
        <div role="group" aria-label="Rarity" className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {chip("", "All")}
          {RARITIES.map((r) => chip(r, r === "Custom" ? "★ Custom" : r))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label>
            <span className="sr-only">Category</span>
            <select value={category} onChange={filter(setCategory)} className="field">
              <option value="">All types</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {categoryLabel(c)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Minimum value</span>
            <input type="text" value={minValue} onChange={filter(setMinValue)} placeholder="Min 500k" className="field" />
          </label>
          <label>
            <span className="sr-only">Maximum value</span>
            <input type="text" value={maxValue} onChange={filter(setMaxValue)} placeholder="Max 2m" className="field" />
          </label>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {results.length} of {items.length} items
        </p>
        <div role="group" aria-label="Sort by" className="flex rounded-xl bg-surface p-1">
          {([["rap", "RAP"], ["name", "A\u2013Z"]] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={sort === value}
              onClick={() => {
                setSort(value);
                setLimit(PAGE_SIZE);
              }}
              className={`font-display min-h-11 min-w-16 rounded-lg px-3 font-semibold ${sort === value ? "bg-foreground text-background" : "text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ul aria-label="Items" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
        {results.slice(0, limit).map((item) => (
          <li key={item.slug}>
            <ItemCard item={item} href={`/${gameSlug}/items/${item.slug}`} />
          </li>
        ))}
      </ul>

      {results.length > limit && (
        <button type="button" onClick={() => setLimit((n) => n + PAGE_SIZE)} className="btn w-full">
          Show {Math.min(PAGE_SIZE, results.length - limit)} more ({results.length - limit} not shown)
        </button>
      )}

      {results.length === 0 && (
        <p className="py-6 text-center text-muted">No items found. Try another rarity or a shorter search.</p>
      )}
    </div>
  );
}
