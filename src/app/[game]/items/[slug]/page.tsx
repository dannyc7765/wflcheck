import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getGame, getGameItems, getGames, getItem } from "@/db/queries";
import { categoryLabel } from "@/lib/game-config";
import { formatValue } from "@/lib/site";

/**
 * One server-rendered page per item, so "<item> value nflu" searches land here.
 * Every item is prerendered at build time; items added later render on first
 * visit and are then cached.
 */
export async function generateStaticParams() {
  const params: { game: string; slug: string }[] = [];
  for (const game of await getGames()) {
    for (const item of await getGameItems(game.slug)) params.push({ game: game.slug, slug: item.slug });
  }
  // Cache Components requires at least one entry; the placeholder renders a 404.
  return params.length > 0 ? params : [{ game: "__placeholder__", slug: "__placeholder__" }];
}

export async function generateMetadata({ params }: PageProps<"/[game]/items/[slug]">): Promise<Metadata> {
  const { game: gameSlug, slug } = await params;
  const [game, item] = await Promise.all([getGame(gameSlug), getItem(gameSlug, slug)]);
  if (!game || !item) return {};
  return {
    title: `${item.name} value (${game.shortName})`,
    description: `${item.name} is worth ${formatValue(item.value)} in ${game.name} (${game.shortName}) trading. ${categoryLabel(item.category)}. Free value list, no login needed.`,
    alternates: { canonical: `/${game.slug}/items/${item.slug}` },
  };
}

export default async function ItemPage({ params }: PageProps<"/[game]/items/[slug]">) {
  const { game: gameSlug, slug } = await params;
  const [game, item] = await Promise.all([getGame(gameSlug), getItem(gameSlug, slug)]);
  if (!game || !item) notFound();

  const updated = new Date(item.seededAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

  return (
    <article className="space-y-5">
      <Link href={`/${game.slug}`} className="text-sm underline">
        &larr; All {game.shortName} values
      </Link>

      <header>
        <p className="text-sm opacity-70">
          {game.shortName} · {categoryLabel(item.category)}
        </p>
        <h1 className="text-2xl font-bold">{item.name} value</h1>
      </header>

      <div className="rounded-xl border border-black/15 p-5 dark:border-white/20">
        <p className="text-sm opacity-70">Value</p>
        <p className="text-4xl font-bold tabular-nums">{formatValue(item.value)}</p>
        <p className="mt-2 inline-block rounded-full bg-amber-500/15 px-3 py-1 text-xs font-medium">
          Seeded: a starting estimate, updated {updated}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="opacity-70">Demand</dt>
          <dd className="font-semibold">{item.demand !== null ? `${item.demand} / 5` : "Unknown"}</dd>
        </div>
        <div>
          <dt className="opacity-70">Exist count</dt>
          <dd className="font-semibold">
            {item.existCount !== null ? item.existCount.toLocaleString() : "Unknown"}
          </dd>
        </div>
      </dl>

      {item.aliases.length > 0 && (
        <p className="text-sm">
          <span className="opacity-70">Also called: </span>
          {item.aliases.join(", ")}
        </p>
      )}

      <p className="text-sm opacity-80">
        Seeded values are set by hand from what traders quote. Once trade reporting launches, values
        blend toward real completed trades.
      </p>
    </article>
  );
}
