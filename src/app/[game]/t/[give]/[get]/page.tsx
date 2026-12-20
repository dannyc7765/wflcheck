import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Calculator } from "@/components/Calculator";
import { getGames, getListItems, getValuesAsOf } from "@/db/queries";
import { formatCoins } from "@/lib/coins";
import { tradeTitle } from "@/lib/share";
import { explainVerdict } from "@/lib/verdict";
import { loadTrade } from "./load";

type Params = PageProps<"/[game]/t/[give]/[get]">["params"];

/**
 * Shared verdict: /nflu/t/<give slugs>/<get slugs> (DECISIONS.md #12, #22).
 * Rendered from current values, so the page is always up to date even when Discord's
 * cached preview card isn't. The calculator below is prefilled, so it can be edited.
 */
// Cache Components needs one complete parameter set at build time; any trade renders on first visit.
export async function generateStaticParams() {
  const games = await getGames();
  const params: { game: string; give: string; get: string }[] = [];
  for (const g of games) {
    const priced = (await getListItems(g.slug)).filter((i) => i.value !== null);
    if (priced.length >= 2) params.push({ game: g.slug, give: priced[0].slug, get: priced[1].slug });
  }
  return params.length > 0 ? params : [{ game: "__placeholder__", give: "a", get: "b" }];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const data = await loadTrade(params);
  if (!data) return {};
  const title = tradeTitle(data.verdict.verdict, data.giveItems, data.getItems);
  return {
    title: `${title} (${data.game.shortName})`,
    description: explainVerdict(data.verdict, formatCoins),
    alternates: { canonical: data.decoded.canonicalPath },
    // Endless trade combinations would be thin, near-duplicate pages in search results.
    robots: { index: false, follow: true },
    openGraph: { title, description: explainVerdict(data.verdict, formatCoins) },
    twitter: { card: "summary_large_image", title },
  };
}

export default async function TradePage({ params }: { params: Params }) {
  const data = await loadTrade(params);
  if (!data) notFound();
  const { game, items, decoded, giveItems, getItems, verdict } = data;
  // One trade, one URL: "moon+griddy" redirects to "griddy+moon" (better cache hits).
  if (!decoded.isCanonical) permanentRedirect(decoded.canonicalPath);
  const asOf = await getValuesAsOf(game.slug);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm opacity-70">Shared {game.shortName} trade check</p>
        <h1 className="text-xl font-bold">{tradeTitle(verdict.verdict, giveItems, getItems)}</h1>
        <p className="mt-1 text-sm opacity-80">
          Using current values{asOf ? ` (prices seen in-game ${new Date(asOf).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })})` : ""}. Edit it below to try your own.
        </p>
      </div>
      <Calculator gameSlug={game.slug} items={items} initial={decoded.trade} />
      <p className="text-center">
        <Link href={`/${game.slug}/check`} className="inline-block min-h-11 py-2 font-semibold underline">
          Check your own trade post →
        </Link>
      </p>
    </div>
  );
}
