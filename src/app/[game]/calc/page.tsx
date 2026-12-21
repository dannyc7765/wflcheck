import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Calculator } from "@/components/Calculator";
import { CalculatorFromUrl } from "@/components/CalculatorFromUrl";
import { getGame, getGames, getListItems } from "@/db/queries";

export async function generateStaticParams() {
  const games = await getGames();
  return games.length > 0 ? games.map((g) => ({ game: g.slug })) : [{ game: "__placeholder__" }];
}

export async function generateMetadata({ params }: PageProps<"/[game]/calc">): Promise<Metadata> {
  const game = await getGame((await params).game);
  if (!game) return {};
  return {
    title: `${game.shortName} trade calculator: Win, Fair or Lose?`,
    description: `Add both sides of a ${game.name} (${game.shortName}) trade and get an instant W/F/L verdict from in-game auction prices. Free, no login.`,
    alternates: { canonical: `/${game.slug}/calc` },
  };
}

export default async function CalcPage({ params }: PageProps<"/[game]/calc">) {
  const { game: gameSlug } = await params;
  const game = await getGame(gameSlug);
  if (!game) notFound();
  const items = await getListItems(gameSlug);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-4xl font-bold">W/F/L calculator</h1>
        <p className="mt-1 text-sm text-muted">
          Add what you give and what you get. Got a trade post?{" "}
          <Link href="/" className="font-semibold text-foreground underline">
            Paste it instead
          </Link>
          .
        </p>
      </div>
      {/* The fallback is the cached page's HTML: an empty calculator, until the URL is read. */}
      <Suspense fallback={<Calculator gameSlug={game.slug} items={items} />}>
        <CalculatorFromUrl gameSlug={game.slug} items={items} />
      </Suspense>
    </div>
  );
}
