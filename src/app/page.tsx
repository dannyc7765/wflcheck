import Link from "next/link";
import { TrustBanner } from "@/components/TrustBanner";
import { getGames } from "@/db/queries";
import { categoryLabel } from "@/lib/game-config";
import { SITE_TAGLINE } from "@/lib/site";

/**
 * Hub page: one card per game in the database. Adding a game (a JSON config plus
 * an item CSV) makes it appear here with no code change.
 */
export default async function Home() {
  const games = await getGames();

  return (
    <div className="space-y-6">
      <TrustBanner />

      <section className="space-y-2">
        <h1 className="text-2xl font-bold">Is your trade a Win, Fair or Lose?</h1>
        <p>{SITE_TAGLINE} Free, no account, nothing to download.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Pick a game</h2>
        {games.length === 0 ? (
          <p className="text-sm opacity-80">No games yet.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {games.map((game) => (
              <li key={game.slug}>
                <Link
                  href={`/${game.slug}`}
                  className="block rounded-xl border border-black/15 p-4 hover:border-black/40 dark:border-white/20 dark:hover:border-white/50"
                >
                  <span className="block text-lg font-semibold">{game.name}</span>
                  <span className="block text-sm opacity-70">{game.shortName} item values</span>
                  <span className="mt-2 block text-sm opacity-80">
                    {game.categories.slice(0, 4).map(categoryLabel).join(", ")} and more
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm opacity-70">More games coming soon.</p>
      </section>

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
