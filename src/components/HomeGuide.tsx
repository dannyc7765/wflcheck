import Link from "next/link";
import type { GameConfig } from "@/lib/game-config";
import { FAIR_BAND } from "@/lib/verdict";

const h2 = "font-display text-2xl font-bold";
const link = "font-semibold underline";

/** The homepage in plain words, below the tool: for visitors who come from a search, not from Discord. */
export function HomeGuide({ game }: { game: GameConfig }) {
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className={h2}>What this site does</h2>
        <p>
          WFLCheck tells you if a trade in {game.name}, a Roblox game, is a win, fair or lose. Players also call the
          game &ldquo;NFLU&rdquo; or &ldquo;Football Universe&rdquo;. It&rsquo;s free and you don&rsquo;t need an
          account. This is a fan site. We don&rsquo;t make the game.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className={h2}>How to check a trade</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Paste the trade in the box at the top. Or type what you give, then &ldquo;for&rdquo;, then what you get.</li>
          <li>Tap &ldquo;Check trade&rdquo;.</li>
          <li>Look at the items we found. If one is wrong, tap it and pick the right one.</li>
        </ol>
        <p>
          You can also pick items one by one in the{" "}
          <Link href={`/${game.slug}/calc`} className={link}>
            trade calculator
          </Link>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2 className={h2}>What W, F and L mean</h2>
        <ul className="space-y-1">
          <li>
            <strong className="text-win">W is a win.</strong> You get more than you give.
          </li>
          <li>
            <strong className="text-fair">F is fair.</strong> Both sides are within {Math.round(FAIR_BAND * 100)}% of each other.
          </li>
          <li>
            <strong className="text-ruby">L is a lose.</strong> You give more than you get.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className={h2}>What RAP means</h2>
        <p>
          RAP is an item&rsquo;s average auction sale, in coins. The game shows it on every item card. We add up the
          RAP on both sides of your trade.{" "}
          <Link href="/how-values-work" className={link}>
            See how values are set
          </Link>
          .
        </p>
      </section>

      <p>
        New to trading? Read{" "}
        <Link href={`/${game.slug}/how-to-trade`} className={link}>
          how to trade in {game.name}
        </Link>
        .
      </p>
    </div>
  );
}
