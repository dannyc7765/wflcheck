import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ValueList } from "@/components/ValueList";
import { getGame, getGames, getListItems } from "@/db/queries";
import { APPROX_NOTE } from "@/lib/site";

// Prerender one value list per game at build time.
// Cache Components requires at least one entry, hence the placeholder for an empty DB.
export async function generateStaticParams() {
  const games = await getGames();
  return games.length > 0 ? games.map((g) => ({ game: g.slug })) : [{ game: "__placeholder__" }];
}

export async function generateMetadata({ params }: PageProps<"/[game]">): Promise<Metadata> {
  const game = await getGame((await params).game);
  if (!game) return {};
  return {
    title: `${game.name} (${game.shortName}) item values`,
    description: `Free, searchable ${game.shortName} trade value list: emotes, wings, trails, visors and more. No login needed.`,
    alternates: { canonical: `/${game.slug}` },
  };
}

// params is awaited at the top (not inside <Suspense>) so an unknown game returns a real 404.
export default async function GamePage({ params }: PageProps<"/[game]">) {
  const { game: gameSlug } = await params;
  const game = await getGame(gameSlug);
  if (!game) notFound();

  const listItems = await getListItems(gameSlug);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-4xl font-bold">{game.shortName} values</h1>
        <p className="mt-1 text-sm text-muted">
          Each price is the item&rsquo;s average auction sale (RAP) in the game, in coins. {APPROX_NOTE}
        </p>
      </div>
      <ValueList gameSlug={game.slug} items={listItems} categories={game.categories} />
    </div>
  );
}
