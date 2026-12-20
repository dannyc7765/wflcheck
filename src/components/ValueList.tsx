"use client";

import Link from "next/link";
import { useState } from "react";
import { categoryLabel } from "@/lib/game-config";
import { filterItems, type ListItem } from "@/lib/search";
import { parseRap } from "@/lib/coins";
import { Price, RarityBadge } from "./ItemBadges";

/**
 * Search and filters run in the browser over the full list (a few hundred items).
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
  const [minValue, setMinValue] = useState("");
  const [maxValue, setMaxValue] = useState("");

  // Accept amounts the way players write them: "500k", "1.5m", "94,199".
  const toCoins = (s: string) => parseRap(s) ?? undefined;
  const results = filterItems(items, {
    query,
    category,
    minValue: toCoins(minValue),
    maxValue: toCoins(maxValue),
  });

  const inputClass =
    "w-full rounded-lg border border-black/20 bg-transparent px-3 py-2 text-base dark:border-white/25";

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label className="block">
          <span className="sr-only">Search items</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Search, e.g. "olymp wings"'
            className={inputClass}
            autoComplete="off"
          />
        </label>
        <div className="grid grid-cols-3 gap-2">
          <label>
            <span className="sr-only">Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
              <option value="">All</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {categoryLabel(c)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Minimum value</span>
            <input
              type="text"
              value={minValue}
              onChange={(e) => setMinValue(e.target.value)}
              placeholder="Min (500k)"
              className={inputClass}
            />
          </label>
          <label>
            <span className="sr-only">Maximum value</span>
            <input
              type="text"
              value={maxValue}
              onChange={(e) => setMaxValue(e.target.value)}
              placeholder="Max (2m)"
              className={inputClass}
            />
          </label>
        </div>
      </div>

      <p className="text-sm opacity-70" aria-live="polite">
        {results.length} of {items.length} items
      </p>

      <ul className="divide-y divide-black/10 dark:divide-white/15">
        {results.map((item) => (
          // The whole row is clickable through the link's ::after overlay, but the
          // "approx." button sits above it and isn't nested inside the <a>.
          <li key={item.slug} className="relative flex items-center justify-between gap-3 py-3">
              <span className="min-w-0">
                <Link
                  href={`/${gameSlug}/items/${item.slug}`}
                  className="block truncate font-medium after:absolute after:inset-0"
                >
                  {item.name}
                </Link>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs opacity-80">
                  <RarityBadge rarity={item.rarity} />
                  <span>
                    {categoryLabel(item.category)}
                    {item.demand !== null && ` · Demand ${item.demand}/5`}
                    {item.existCount !== null && ` · ${item.existCount.toLocaleString()} exist`}
                  </span>
                </span>
                {item.communityRange && (
                  <span className="block text-xs opacity-70">
                    Community asking price: {item.communityRange} (limited data)
                  </span>
                )}
              </span>
              <span className="shrink-0 text-right">
                <Price value={item.value} approx={item.approx} />
              </span>
          </li>
        ))}
      </ul>

      {results.length === 0 && (
        <p className="py-6 text-center opacity-70">No items found. It may not be in the list yet.</p>
      )}
    </div>
  );
}
