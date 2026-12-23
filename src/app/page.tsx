import type { Metadata } from "next";
import { CheckerPage } from "@/components/CheckerPage";
import { JsonLd } from "@/components/JsonLd";
import { getGames } from "@/db/queries";
import { homeCopy, siteData } from "@/lib/seo";
import { SITE_NAME, siteUrl } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const [game] = await getGames();
  if (!game) return {};
  const { title, description } = homeCopy(game);
  // The layout's "| WFLCheck" template doesn't apply to the page in its own folder.
  return { title: { absolute: `${title} | ${SITE_NAME}` }, description, alternates: { canonical: "/" } };
}

/**
 * With one game, the homepage is that game's paste checker (DECISIONS.md #37). A second
 * game would need a way to choose here; the /<game>/... pages already work for any game.
 */
export default async function Home() {
  const [game] = await getGames();
  if (!game) return <p>No games yet.</p>;
  return (
    <>
      <JsonLd data={siteData(siteUrl(), game)} />
      <CheckerPage game={game} />
    </>
  );
}
