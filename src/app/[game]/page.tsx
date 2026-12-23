import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ItemIndex } from "@/components/ItemIndex";
import { ValueList } from "@/components/ValueList";
import { getGame, getGames, getListItems } from "@/db/queries";
import { valuesCopy } from "@/lib/seo";

// Prerender one value list per game at build time.
// Cache Components requires at least one entry, hence the placeholder for an empty DB.
export async function generateStaticParams() {
  const games = await getGames();
  return games.length > 0 ? games.map((g) => ({ game: g.slug })) : [{ game: "__placeholder__" }];
}

export async function generateMetadata({ params }: PageProps<"/[game]">): Promise<Metadata> {
  const game = await getGame((await params).game);
  if (!game) return {};
  const { title, description } = valuesCopy(game, (await getListItems(game.slug)).length);
  return { title, description, alternates: { canonical: `/${game.slug}` } };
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
        <h1 className="font-display text-3xl font-bold">{valuesCopy(game, listItems.length).heading}</h1>
        <p className="mt-1 text-sm text-muted">Prices are in-game average auction sales (RAP).</p>
      </div>
      <ValueList gameSlug={game.slug} items={listItems} categories={game.categories} />
      <ItemIndex gameSlug={game.slug} items={listItems} />
    </div>
  );
}
