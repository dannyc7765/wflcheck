import type { ListItem } from "@/lib/search";
import { ItemCard } from "./ItemCard";

/** A titled strip of cards: swipe sideways on a phone, a plain grid on wider screens. */
export function ItemRow({ title, gameSlug, items, ranked = false }: { title: string; gameSlug: string; items: ListItem[]; ranked?: boolean }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      {/* -mx-4 px-4: cards scroll to the screen edges, but line up with the page at rest. */}
      <ul
        aria-label={title}
        className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 md:grid-cols-5"
      >
        {items.map((item, i) => (
          <li key={item.slug} className="w-36 shrink-0 snap-start sm:w-auto">
            <ItemCard
              item={item}
              href={`/${gameSlug}/items/${item.slug}`}
              plainApprox
              action={ranked && <span className="font-display ml-auto text-sm font-bold text-muted">#{i + 1}</span>}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
