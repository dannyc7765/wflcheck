import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PasteChecker } from "@/components/PasteChecker";
import { getGame, getGames, getListItems } from "@/db/queries";
import { SAMPLE_TRADE } from "@/lib/samples";

export async function generateStaticParams() {
  const games = await getGames();
  return games.length > 0 ? games.map((g) => ({ game: g.slug })) : [{ game: "__placeholder__" }];
}

export async function generateMetadata({ params }: PageProps<"/[game]/check">): Promise<Metadata> {
  const game = await getGame((await params).game);
  if (!game) return {};
  return {
    title: `${game.shortName} trade checker: paste a trade, get W/F/L`,
    description: `Paste a ${game.shortName} trade post from Discord ("${SAMPLE_TRADE}") and get an instant Win, Fair or Lose. Free, no login.`,
    alternates: { canonical: `/${game.slug}/check` },
  };
}

export default async function CheckPage({ params }: PageProps<"/[game]/check">) {
  const { game: gameSlug } = await params;
  const game = await getGame(gameSlug);
  if (!game) notFound();
  const items = await getListItems(gameSlug);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{game.shortName} paste checker</h1>
        <p className="mt-1 text-sm opacity-80">
          Paste a trade post the way people write it on Discord. Your text stays on your device. Prefer picking items?{" "}
          <Link href={`/${game.slug}/calc`} className="font-semibold underline">
            Use the calculator
          </Link>
          .
        </p>
      </div>
      <PasteChecker gameSlug={game.slug} items={items} />
    </div>
  );
}
