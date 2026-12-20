import Link from "next/link";
import { ToolButtons } from "@/components/ToolButtons";
import { TrustBanner } from "@/components/TrustBanner";
import { getGames } from "@/db/queries";
import { categoryLabel } from "@/lib/game-config";

/**
 * Hub page: one card per game in the database. Adding a game (a JSON config plus
 * an item CSV) makes it appear here with no code change.
 */
export default async function Home() {
  const games = await getGames();

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-3xl font-bold">Is your trade a Win, Fair or Lose?</h1>
        <p>Paste a trade post or pick the items, and get an answer in a second. Free, no account, nothing to download.</p>
      </section>

      {games.length === 0 ? (
        <p className="text-sm opacity-80">No games yet.</p>
      ) : (
        games.map((game) => (
          <section key={game.slug} className="space-y-3 rounded-2xl border border-black/15 p-4 dark:border-white/20">
            <h2 className="text-lg font-bold">{game.name}</h2>
            <ToolButtons gameSlug={game.slug} />
            <Link href={`/${game.slug}`} className="inline-block min-h-11 py-2 text-sm font-semibold underline">
              Browse all {game.shortName} item values ({game.categories.slice(0, 3).map(categoryLabel).join(", ")} and more) →
            </Link>
          </section>
        ))
      )}
      <p className="text-sm opacity-70">More games coming soon.</p>

      <TrustBanner />

      <section className="space-y-2 text-sm">
        <h2 className="text-lg font-semibold">Trade safely</h2>
        <p>
          Fake links that steal Roblox accounts are common. Read our{" "}
          <Link href="/safety" className="underline">
            safety tips
          </Link>{" "}
          before clicking anything a trader sends you.
        </p>
      </section>
    </div>
  );
}
