import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getGame, getGameItems, getGames, getItem } from "@/db/queries";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ItemCard } from "@/components/ItemCard";
import { ItemRow } from "@/components/ItemRow";
import { categoryLabel } from "@/lib/game-config";
import { sameTypeItems, similarValueItems } from "@/lib/related";
import { formatDay, itemCopy, itemSummary } from "@/lib/seo";
import { calculatorPath } from "@/lib/share";
import { APPROX_NOTE } from "@/lib/site";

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
  const { title, description } = itemCopy(game, item);
  return { title, description, alternates: { canonical: `/${game.slug}/items/${item.slug}` } };
}

export default async function ItemPage({ params }: PageProps<"/[game]/items/[slug]">) {
  const { game: gameSlug, slug } = await params;
  const [game, item] = await Promise.all([getGame(gameSlug), getItem(gameSlug, slug)]);
  if (!game || !item) notFound();

  const all = await getGameItems(gameSlug);
  const sameType = sameTypeItems(item, all);
  // An item belongs in one row only, and the type row is the one that has to stay complete.
  const similar = similarValueItems(item, all.filter((i) => !sameType.includes(i)));

  // Only facts we actually know are shown: unknown demand or exist counts are hidden, not "Unknown".
  const facts: [string, string][] = [];
  facts.push(["Category", categoryLabel(item.category)]);
  if (item.itemType) facts.push(["Type", item.itemType.charAt(0).toUpperCase() + item.itemType.slice(1)]);
  if (item.creator) facts.push(["Made by", item.creator]);
  if (item.demand !== null) facts.push(["Demand", `${item.demand} / 5`]);
  if (item.existCount !== null) facts.push(["Exist count", item.existCount.toLocaleString()]);
  if (item.event) {
    facts.push(["Event", item.obtainableUntil ? `${item.event}, until ${formatDay(item.obtainableUntil)}` : item.event]);
  }

  return (
    <article className="space-y-4">
      <Breadcrumbs
        trail={[
          { name: `${game.shortName} values`, path: `/${game.slug}` },
          { name: item.name, path: `/${game.slug}/items/${item.slug}` },
        ]}
      />

      <ItemCard item={item} size="lg">
        <p className="text-sm">
          {itemSummary(game, item)}
          {item.value === null && " It isn\u2019t counted in trade totals."}
          {item.approx && ` ${APPROX_NOTE}`}
        </p>
      </ItemCard>

      <Link href={calculatorPath(game.slug, item.slug)} className="btn btn-action font-display min-h-14 w-full py-2 text-center text-xl font-bold">
        Check a trade with {item.name} &rarr;
      </Link>

      {item.communityRange && (
        <div className="rounded-xl border-2 border-dashed border-line p-4 text-sm">
          <p className="text-muted">Community asking price (limited data)</p>
          <p className="text-xl font-semibold">{item.communityRange}</p>
          <p className="mt-1 text-xs text-muted">
            What {item.communitySources === 1 ? "one trader is" : `${item.communitySources} traders are`} asking on
            Discord, on the community&rsquo;s own scale. It is not in coins and not used in verdicts.
          </p>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-2 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-surface p-3">
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold break-words">{value}</dd>
          </div>
        ))}
      </dl>

      {item.aliases.length > 0 && (
        <p className="text-sm">
          <span className="text-muted">Also called: </span>
          {item.aliases.join(", ")}
        </p>
      )}

      {similar.length > 0 && <ItemRow title="Worth about the same" gameSlug={game.slug} items={similar} />}
      <ItemRow
        title={item.itemType && sameType.some((i) => i.itemType === item.itemType) ? `Same type: ${item.itemType}` : "More items"}
        gameSlug={game.slug}
        items={sameType}
      />

      <p className="text-sm text-muted">
        Prices come from the game&rsquo;s own average auction sale, read from screenshots. Once trade
        reporting launches, community values will be built from real completed trades.{" "}
        <Link href="/how-values-work" className="inline-block py-2 font-semibold text-foreground underline">
          How values are set
        </Link>
      </p>
    </article>
  );
}
