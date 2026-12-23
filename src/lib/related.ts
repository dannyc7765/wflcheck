import type { ListItem } from "./search";
import { FAIR_BAND } from "./verdict";

type Item = ListItem & { itemType: string | null };

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en");

/**
 * The next few items of the same type in A-Z order, wrapping round at the end.
 * A ring rather than "the best 4": every item is then linked from the items before it, so
 * none is left without links, and sets sit together (Evil Santa Hat -> Evil Santa Head).
 */
export function sameTypeItems<T extends Item>(item: T, all: T[], count = 4): T[] {
  // An item that is the only one of its type (Olympus Wings) joins the items with no known type.
  const perType = new Map<string | null, number>();
  for (const i of all) perType.set(i.itemType, (perType.get(i.itemType) ?? 0) + 1);
  const group = (i: Item) => (perType.get(i.itemType)! > 1 ? i.itemType : null);
  const pool = all.filter((i) => group(i) === group(item)).sort(byName);
  const start = pool.findIndex((i) => i.slug === item.slug);
  return [...pool.slice(start + 1), ...pool.slice(0, start)].slice(0, count);
}

/** Closest prices, but only within the fair band: "worth about the same" has to be true. */
export function similarValueItems<T extends Item>(item: T, all: T[], count = 4): T[] {
  const value = item.value;
  if (value === null) return [];
  const ratio = (i: T) => Math.max(i.value!, value) / Math.min(i.value!, value);
  return all
    .filter((i) => i.slug !== item.slug && i.value !== null && ratio(i) - 1 <= FAIR_BAND)
    .sort((a, b) => ratio(a) - ratio(b) || byName(a, b))
    .slice(0, count);
}

/** Items under their first letter, for the A-Z index. Names starting with a number share one group. */
export function groupByLetter<T extends { name: string }>(items: T[]): { letter: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of [...items].sort(byName)) {
    const first = item.name.charAt(0).toUpperCase();
    const letter = /[A-Z]/.test(first) ? first : "0\u20139";
    groups.set(letter, [...(groups.get(letter) ?? []), item]);
  }
  return [...groups].map(([letter, list]) => ({ letter, items: list }));
}
