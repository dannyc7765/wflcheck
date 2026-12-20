import { GameNav } from "@/components/GameNav";
import { getGame } from "@/db/queries";

/** Every game page gets the same tool tabs. Unknown games render no tabs (their pages 404). */
export default async function GameLayout({ children, params }: LayoutProps<"/[game]">) {
  const { game: gameSlug } = await params;
  const game = await getGame(gameSlug);
  return (
    <>
      {game && <GameNav gameSlug={game.slug} shortName={game.shortName} />}
      {children}
    </>
  );
}
