import type { Metadata } from "next";
import { getGames } from "@/db/queries";
import { StatsView } from "./StatsView";

export const metadata: Metadata = {
  title: "Stats",
  robots: { index: false, follow: false },
};

/** The page itself is public and empty; the numbers only come back with the admin token. */
export default async function StatsPage() {
  const games = await getGames();
  return (
    <div className="space-y-4">
      <h1 className="font-display text-4xl font-bold">Admin: usage stats</h1>
      <StatsView gameSlugs={games.map((g) => g.slug)} />
    </div>
  );
}
