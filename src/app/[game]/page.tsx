import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TrustBanner } from "@/components/TrustBanner";
import { ValueList } from "@/components/ValueList";
import { getGame, getGameItems, getGames } from "@/db/queries";
import type { ListItem } from "@/lib/search";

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

  // Send only what the list needs to the browser (keeps the page payload small).
  const listItems: ListItem[] = (await getGameItems(gameSlug)).map((i) => ({
    slug: i.slug,
    name: i.name,
    category: i.category,
    value: i.value,
    approx: i.approx,
    rarity: i.rarity,
    communityRange: i.communityRange,
    demand: i.demand,
    existCount: i.existCount,
    aliases: i.aliases,
  }));

  return (
    <div className="space-y-5">
      <TrustBanner />
      <div>
        <h1 className="text-2xl font-bold">{game.shortName} value list</h1>
        <p className="mt-1 text-sm opacity-80">
          Values for {game.name} cosmetics, in coins: each price is the item&rsquo;s average auction
          sale in the game. &ldquo;approx.&rdquo; marks prices we&rsquo;re less sure of.
        </p>
      </div>
      <ValueList gameSlug={game.slug} items={listItems} categories={game.categories} />
    </div>
  );
}
