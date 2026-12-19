"use client";

import Link from "next/link";
import { useState } from "react";
import { categoryLabel } from "@/lib/game-config";
import { filterItems, type ListItem } from "@/lib/search";
import { formatValue } from "@/lib/site";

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

  const results = filterItems(items, {
    query,
    category,
    minValue: minValue === "" ? undefined : Number(minValue),
    maxValue: maxValue === "" ? undefined : Number(maxValue),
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
              type="number"
              inputMode="decimal"
              min={0}
              value={minValue}
              onChange={(e) => setMinValue(e.target.value)}
              placeholder="Min"
              className={inputClass}
            />
          </label>
          <label>
            <span className="sr-only">Maximum value</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              value={maxValue}
              onChange={(e) => setMaxValue(e.target.value)}
              placeholder="Max"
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
          <li key={item.slug}>
            <Link
              href={`/${gameSlug}/items/${item.slug}`}
              className="flex items-center justify-between gap-3 py-3"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{item.name}</span>
                <span className="text-xs opacity-70">
                  {categoryLabel(item.category)}
                  {item.demand !== null && ` · Demand ${item.demand}/5`}
                  {item.existCount !== null && ` · ${item.existCount.toLocaleString()} exist`}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-lg font-bold tabular-nums">{formatValue(item.value)}</span>
                <span className="text-xs opacity-70">Seeded</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {results.length === 0 && (
        <p className="py-6 text-center opacity-70">No items match. Try fewer letters or clear the filters.</p>
      )}
    </div>
  );
}
