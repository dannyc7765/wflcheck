"use client";

import { useId, useState } from "react";
import { formatCoins } from "@/lib/coins";
import { filterItems, type ListItem } from "@/lib/search";
import { ApproxMark } from "./ApproxMark";

/**
 * Search box with tap-to-add results. Same alias- and typo-aware search as the value
 * list (src/lib/search.ts), so "olymp" or "invsible" work here too.
 * Results are a plain list of big buttons, not a custom combobox: simplest thing that
 * works with a phone keyboard open and with screen readers.
 */
export function ItemPicker({
  items,
  onPick,
  placeholder = 'Add an item, e.g. "olymp wings"',
  autoFocus = false,
}: {
  items: ListItem[];
  onPick: (item: ListItem) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [query, setQuery] = useState("");
  const id = useId();
  const results = query.trim() ? filterItems(items, { query }).slice(0, 6) : [];

  return (
    <div>
      <label htmlFor={id} className="sr-only">
        Search items
      </label>
      <input
        id={id}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) {
            e.preventDefault();
            onPick(results[0]);
            setQuery("");
          }
        }}
        placeholder={placeholder}
        autoComplete="off"
        autoFocus={autoFocus}
        className="field"
      />
      {query.trim() !== "" && (
        <ul className="mt-1 divide-y divide-line rounded-xl border-2 border-line bg-surface">
          {results.map((item) => (
            // Stretched button (::after overlay) so the "approx." button isn't nested inside it.
            <li
              key={item.slug}
              data-rarity={item.rarity ?? ""}
              className="relative flex min-h-12 items-center gap-2 border-l-4 border-l-(--rarity) px-3 py-2 hover:bg-raised"
            >
              <button
                type="button"
                onClick={() => {
                  onPick(item);
                  setQuery("");
                }}
                className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left after:absolute after:inset-0"
              >
                <span className="min-w-0 truncate font-medium">{item.name}</span>
                <span className="shrink-0 text-sm text-muted tabular-nums">
                  {item.value === null ? "no price" : formatCoins(item.value)}
                </span>
              </button>
              {item.approx && <ApproxMark />}
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-3 text-sm text-muted">No items found.</li>}
        </ul>
      )}
    </div>
  );
}
