import type { Metadata } from "next";
import { CheckerPage } from "@/components/CheckerPage";
import { getGames } from "@/db/queries";
import { SAMPLE_TRADE } from "@/lib/samples";

export async function generateMetadata(): Promise<Metadata> {
  const [game] = await getGames();
  if (!game) return {};
  return {
    title: { absolute: `WFLCheck: is your ${game.shortName} trade a W, F or L?` },
    description: `Paste a ${game.name} (${game.shortName}) trade post ("${SAMPLE_TRADE}") and get Win, Fair or Lose in a second. Free, no login.`,
    alternates: { canonical: "/" },
  };
}

/**
 * With one game, the homepage is that game's paste checker (DECISIONS.md #37). A second
 * game would need a way to choose here; the /<game>/... pages already work for any game.
 */
export default async function Home() {
  const [game] = await getGames();
  if (!game) return <p>No games yet.</p>;
  return <CheckerPage game={game} />;
}
