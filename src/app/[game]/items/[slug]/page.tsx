import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getGame, getGameItems, getGames, getItem } from "@/db/queries";
import { categoryLabel } from "@/lib/game-config";
import { Price, RarityBadge } from "@/components/ItemBadges";
import { formatCoins } from "@/lib/coins";

/**
 * One server-rendered page per item, so "<item> value nflu" searches land here.
 * Every item is prerendered at build time; items added later render on first
 * visit and are then cached.
 */
export async function generateStaticParams() {
  const params: { game: string; slug: string }[] = [];
  for (const game of await getGames()) {
    for (const item of await getGameItems(game.slug)) params.push({ game: game.slug, slug: item.slug });
  }
  // Cache Components requires at least one entry; the placeholder renders a 404.
  return params.length > 0 ? params : [{ game: "__placeholder__", slug: "__placeholder__" }];
}

export async function generateMetadata({ params }: PageProps<"/[game]/items/[slug]">): Promise<Metadata> {
  const { game: gameSlug, slug } = await params;
  const [game, item] = await Promise.all([getGame(gameSlug), getItem(gameSlug, slug)]);
  if (!game || !item) return {};
  return {
    title: `${item.name} value (${game.shortName})`,
    description: `${item.name} ${item.value !== null ? `sells for about ${formatCoins(item.value)} (average auction sale)` : "has no recorded sales yet"} in ${game.name} (${game.shortName}). ${item.rarity ? `${item.rarity} ` : ""}${categoryLabel(item.category)}. Free value list, no login needed.`,
    alternates: { canonical: `/${game.slug}/items/${item.slug}` },
  };
}

export default async function ItemPage({ params }: PageProps<"/[game]/items/[slug]">) {
  const { game: gameSlug, slug } = await params;
  const [game, item] = await Promise.all([getGame(gameSlug), getItem(gameSlug, slug)]);
  if (!game || !item) notFound();

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

  // Only facts we actually know are shown: unknown demand or exist counts are hidden, not "Unknown".
  const facts: [string, string][] = [];
  if (item.itemType) facts.push(["Type", item.itemType.charAt(0).toUpperCase() + item.itemType.slice(1)]);
  if (item.creator) facts.push(["Made by", item.creator]);
  if (item.demand !== null) facts.push(["Demand", `${item.demand} / 5`]);
  if (item.existCount !== null) facts.push(["Exist count", item.existCount.toLocaleString()]);
  if (item.event) {
    facts.push(["Event", item.obtainableUntil ? `${item.event}, until ${formatDate(item.obtainableUntil)}` : item.event]);
  }

  return (
    <article className="space-y-5">
      <Link href={`/${game.slug}`} className="text-sm underline">
        &larr; All {game.shortName} values
      </Link>

      <header className="space-y-1">
        <p className="flex items-center gap-2 text-sm opacity-80">
          <span>
            {game.shortName} · {categoryLabel(item.category)}
          </span>
          <RarityBadge rarity={item.rarity} />
        </p>
        <h1 className="text-2xl font-bold">{item.name} value</h1>
      </header>

      <div className="space-y-2 rounded-xl border border-black/15 p-5 dark:border-white/20">
        <p className="text-sm opacity-70">Average auction sale (RAP)</p>
        <Price value={item.value} approx={item.approx} size="lg" />
        <p className="text-xs opacity-70">
          {item.value === null
            ? "This item has no recorded sales yet, so it has no price. It isn't counted in trade totals."
            : item.approx
              ? "Approximate: read from a low-resolution screenshot, or the recorded sale price looks unusually low."
              : `Seen in-game${item.observedAt ? ` on ${formatDate(item.observedAt)}` : ""}.`}
        </p>
      </div>

      {item.communityRange && (
        <div className="rounded-xl border border-dashed border-black/20 p-4 text-sm dark:border-white/25">
          <p className="opacity-70">Community asking price (limited data)</p>
          <p className="text-xl font-semibold">{item.communityRange}</p>
          <p className="mt-1 text-xs opacity-70">
            What {item.communitySources === 1 ? "one trader is" : `${item.communitySources} traders are`} asking on
            Discord, on the community&rsquo;s own scale. It is not in coins and not used in verdicts.
          </p>
        </div>
      )}

      {facts.length > 0 && (
        <dl className="grid grid-cols-2 gap-4 text-sm">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="opacity-70">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {item.aliases.length > 0 && (
        <p className="text-sm">
          <span className="opacity-70">Also called: </span>
          {item.aliases.join(", ")}
        </p>
      )}

      <p className="text-sm opacity-80">
        Prices come from the game&rsquo;s own average auction sale, read from screenshots. Once trade
        reporting launches, community values will be built from real completed trades.
      </p>
    </article>
  );
}
