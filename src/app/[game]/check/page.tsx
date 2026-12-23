import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckerPage } from "@/components/CheckerPage";
import { getGame, getGames } from "@/db/queries";
import { homeCopy } from "@/lib/seo";

export async function generateStaticParams() {
  const games = await getGames();
  return games.length > 0 ? games.map((g) => ({ game: g.slug })) : [{ game: "__placeholder__" }];
}

export async function generateMetadata({ params }: PageProps<"/[game]/check">): Promise<Metadata> {
  const game = await getGame((await params).game);
  if (!game) return {};
  const { title, description } = homeCopy(game);
  return {
    title,
    description,
    // Same content as the homepage: search engines should index only that one.
    alternates: { canonical: "/" },
  };
}

export default async function CheckPage({ params }: PageProps<"/[game]/check">) {
  const { game: gameSlug } = await params;
  const game = await getGame(gameSlug);
  if (!game) notFound();
  return <CheckerPage game={game} />;
}
