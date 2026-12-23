import { groupByLetter } from "@/lib/related";

/**
 * Every item as a normal link, by first letter. The card grid above only renders 100 items
 * until someone taps "Show more" (DECISIONS.md #35), which a search engine never does.
 * Plain <a>, not next/link: hundreds of prefetching client links would bring back the
 * slow start that the 100-card limit fixed.
 */
export function ItemIndex({ gameSlug, items }: { gameSlug: string; items: { slug: string; name: string }[] }) {
  return (
    <section aria-labelledby="all-items" className="space-y-2">
      <h2 id="all-items" className="font-display text-2xl font-bold">
        All items A&ndash;Z
      </h2>
      <p className="text-sm text-muted">Tap a letter to see its items.</p>
      {groupByLetter(items).map(({ letter, items: group }) => (
        <details key={letter} className="rounded-xl bg-surface">
          <summary className="font-display min-h-11 cursor-pointer px-4 py-2.5 text-lg leading-6 font-semibold">
            {letter} <span className="text-sm text-muted">({group.length})</span>
          </summary>
          <ul className="grid gap-x-4 px-4 pb-3 sm:grid-cols-2">
            {group.map((item) => (
              <li key={item.slug}>
                <a href={`/${gameSlug}/items/${item.slug}`} className="flex min-h-11 items-center underline">
                  {item.name}
                </a>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  );
}
