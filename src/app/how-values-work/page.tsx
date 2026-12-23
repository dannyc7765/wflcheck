import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { getGameItems, getGames, getValuesAsOf } from "@/db/queries";
import { APPROX_NOTE } from "@/lib/site";
import { FAIR_BAND } from "@/lib/verdict";

export const metadata: Metadata = {
  title: "How values are set",
  description: "Where the item values come from, what approx. means, and how a trade becomes a Win, Fair or Lose.",
  alternates: { canonical: "/how-values-work" },
};

export default async function HowValuesWorkPage() {
  const [game] = await getGames();
  const items = game ? await getGameItems(game.slug) : [];
  const asOf = game ? await getValuesAsOf(game.slug) : null;
  const priced = items.filter((i) => i.value !== null);
  const approx = priced.filter((i) => i.approx).length;

  return (
    <article className="space-y-6">
      <Breadcrumbs trail={[{ name: "How values are set", path: "/how-values-work" }]} />
      <h1 className="font-display text-4xl font-bold">How values are set</h1>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">The value is RAP</h2>
        <p>
          RAP is an item&rsquo;s average auction sale, in coins. The game works it out and shows it on every
          item card. We copy it from in-game screenshots, so you can check any value yourself. Nobody here
          decides what an item is worth.
        </p>
        {game && (
          <p>
            Right now {priced.length} of {items.length} {game.shortName} items have a price
            {asOf &&
              `, last seen in-game on ${new Date(asOf).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`}
            . Prices move, so check the game before a big trade.
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">&ldquo;approx.&rdquo; prices</h2>
        <p>
          {APPROX_NOTE} {approx > 0 && `${approx} prices are marked this way.`}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">No price yet</h2>
        <p>
          Some items have no recorded sales. That doesn&rsquo;t mean they&rsquo;re worth nothing, so we never
          count them as 0. We leave them out of the totals and tell you which ones.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">Win, Fair or Lose</h2>
        <p>
          We add up both sides. If the bigger side is worth at most {Math.round(FAIR_BAND * 100)}% more than the
          smaller one, the trade is Fair. Otherwise it&rsquo;s a Win for whoever gets more and a Lose for the
          other. Demand isn&rsquo;t included, so a rare favorite can be worth more to you than its RAP.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">Community values</h2>
        <p>
          A few item pages show what traders are asking on Discord. That&rsquo;s only for information and never
          changes a verdict. Later we plan to add values built from real trades that players report.
        </p>
      </section>
    </article>
  );
}
