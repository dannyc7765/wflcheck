import Link from "next/link";
import { getListItems, getMostChecked, getTradesChecked } from "@/db/queries";
import type { GameConfig } from "@/lib/game-config";
import { compareByValue } from "@/lib/search";
import { tradesCheckedLabel } from "@/lib/stats";
import { HomeGuide } from "./HomeGuide";
import { ItemRow } from "./ItemRow";
import { PasteChecker } from "./PasteChecker";

const tile = "inline-block rounded-lg px-[0.25em]";

/** The homepage. /nflu/check renders the same thing, so links already shared keep working. */
export async function CheckerPage({ game }: { game: GameConfig }) {
  const [items, mostChecked, tradesChecked] = await Promise.all([
    getListItems(game.slug),
    getMostChecked(game.slug),
    getTradesChecked(game.slug),
  ]);
  const checkedLabel = tradesCheckedLabel(tradesChecked);
  const topByRap = items.filter((i) => i.value !== null).sort(compareByValue).slice(0, 10);

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        {/* The same words as homeCopy().heading, with the three answers in their colours. */}
        <h1 className="font-display text-3xl leading-tight font-bold">
          Is your {game.name} trade a <span className={`${tile} bg-win text-background`}>Win</span>,{" "}
          <span className={`${tile} bg-fair text-background`}>Fair</span> or{" "}
          <span className={`${tile} bg-lose`}>Lose</span>?
        </h1>
        {checkedLabel && <p className="font-semibold text-muted">{checkedLabel}</p>}
        <PasteChecker gameSlug={game.slug} shortName={game.shortName} items={items} />
      </div>
      {mostChecked.length > 0 && <ItemRow title="Most checked today" gameSlug={game.slug} items={mostChecked} />}
      <div className="space-y-3">
        <ItemRow title="Top 10 by RAP" gameSlug={game.slug} items={topByRap} ranked />
        <p className="text-sm text-muted">
          RAP is an item&rsquo;s average auction sale in {game.shortName}.{" "}
          <Link href={`/${game.slug}`} className="inline-block py-2 font-semibold text-foreground underline">
            See all {items.length} values
          </Link>
        </p>
      </div>
      <HomeGuide game={game} />
    </div>
  );
}
