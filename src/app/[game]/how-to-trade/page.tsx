import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ItemRow } from "@/components/ItemRow";
import { getGame, getGames, getListItems, getMostChecked } from "@/db/queries";
import { ONE_SIDE_SAMPLE } from "@/lib/samples";
import { compareByValue } from "@/lib/search";
import { guideCopy } from "@/lib/seo";
import { RARITIES } from "@/lib/theme";
import { FAIR_BAND } from "@/lib/verdict";

export async function generateStaticParams() {
  const games = await getGames();
  return games.length > 0 ? games.map((g) => ({ game: g.slug })) : [{ game: "__placeholder__" }];
}

export async function generateMetadata({ params }: PageProps<"/[game]/how-to-trade">): Promise<Metadata> {
  const game = await getGame((await params).game);
  if (!game) return {};
  const { title, description } = guideCopy(game);
  return { title, description, alternates: { canonical: `/${game.slug}/how-to-trade` } };
}

const link = "font-semibold underline";
const h2 = "font-display text-2xl font-semibold";

/**
 * The trading guide. Every statement comes from the catalog, the safety page or
 * docs/DECISIONS.md; how trading works inside the game itself isn't documented there, so it
 * isn't described here.
 */
export default async function HowToTradePage({ params }: PageProps<"/[game]/how-to-trade">) {
  const { game: gameSlug } = await params;
  const game = await getGame(gameSlug);
  if (!game) notFound();
  const [items, mostChecked] = await Promise.all([getListItems(gameSlug), getMostChecked(gameSlug)]);
  const priced = items.filter((i) => i.value !== null).sort(compareByValue);
  const popular = mostChecked.length > 0;

  return (
    <article className="space-y-6">
      <div className="space-y-2">
        <Breadcrumbs trail={[{ name: "How to trade", path: `/${game.slug}/how-to-trade` }]} />
        <h1 className="font-display text-3xl font-bold">{guideCopy(game).heading}</h1>
        <p>
          In {game.name}, a Roblox game, players trade items like hats, emotes and trails. Follow these steps
          so you know if a trade is good before you say yes.
        </p>
      </div>

      <section className="space-y-2">
        <h2 className={h2}>1. Find out what your items are worth</h2>
        <p>
          Look up each item in the{" "}
          <Link href={`/${game.slug}`} className={link}>
            {game.shortName} values list
          </Link>
          . The price is called RAP. It&rsquo;s the item&rsquo;s average auction sale, in coins (C$). The game
          shows RAP on every item card too, so you can check it yourself.
        </p>
        <p>
          Don&rsquo;t go by rarity alone. Items can be {RARITIES.slice(0, -1).join(", ")} or Custom, but some Gold
          items sell for more than some Diamond items.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className={h2}>2. Check the trade</h2>
        <p>
          Paste the trade into the{" "}
          <Link href="/" className={link}>
            trade checker
          </Link>
          . Write what you give, then &ldquo;for&rdquo;, then what you get, like &ldquo;{ONE_SIDE_SAMPLE}&rdquo;. You can
          also pick the items one by one in the{" "}
          <Link href={`/${game.slug}/calc`} className={link}>
            trade calculator
          </Link>
          .
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>W (win):</strong> you get more than you give.
          </li>
          <li>
            <strong>F (fair):</strong> both sides are within {Math.round(FAIR_BAND * 100)}% of each other.
          </li>
          <li>
            <strong>L (lose):</strong> you give more than you get.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className={h2}>3. Think about what the price can&rsquo;t tell you</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>RAP doesn&rsquo;t show how many people want an item. Traders may ask for more than RAP.</li>
          <li>
            Some items have no sales yet, so they have no price. That doesn&rsquo;t mean they&rsquo;re worth
            nothing. The checker leaves them out and tells you.
          </li>
          <li>Prices change. Look at the RAP in the game before a big trade.</li>
          <li>
            In chat, &ldquo;Moon 12&rdquo; doesn&rsquo;t mean 12 coins. Some traders use their own number scale, so
            ask what they mean.
          </li>
        </ul>
        <p>
          <Link href="/how-values-work" className={link}>
            Read how values are set
          </Link>
        </p>
      </section>

      <section className="space-y-2">
        <h2 className={h2}>4. Learn the trade words</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="font-semibold">W/F/L</dt>
          <dd>&ldquo;Is this a win, fair or lose?&rdquo;</dd>
          <dt className="font-semibold">LF</dt>
          <dd>Looking for</dd>
          <dt className="font-semibold">Adds</dt>
          <dd>Extra items on top. Ask which ones before you agree.</dd>
        </dl>
      </section>

      <section className="space-y-2">
        <h2 className={h2}>5. Stay safe</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Never give anyone your Roblox password, cookie or a code.</li>
          <li>
            Don&rsquo;t go first with a stranger. Before a big trade, check the rules in the official{" "}
            {game.shortName} Discord to see if moderators can be the middleman. Never use a middleman the other trader picks, because they could be working
            together.
          </li>
          <li>Don&rsquo;t trade items for real money. It&rsquo;s banned in the community.</li>
        </ul>
        <p>
          <Link href="/safety" className={link}>
            Read all the safety tips
          </Link>
        </p>
      </section>

      <ItemRow
        title={popular ? "Popular items: most checked today" : "Items with the highest RAP"}
        gameSlug={game.slug}
        items={popular ? mostChecked : priced.slice(0, 8)}
      />
    </article>
  );
}
