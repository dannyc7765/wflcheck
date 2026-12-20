import { getGame, getListItems } from "@/db/queries";
import type { ListItem } from "@/lib/search";
import { decodeTrade, sideItems } from "@/lib/share";
import { computeVerdict } from "@/lib/verdict";

/** Shared by the page, its metadata and its Open Graph image, so all three agree. Null = 404. */
export async function loadTrade(params: Promise<{ game: string; give: string; get: string }>) {
  const { game: gameSlug, give, get } = await params;
  const game = await getGame(gameSlug);
  if (!game) return null;
  const items = await getListItems(gameSlug);
  const decoded = decodeTrade(gameSlug, give, get, new Set(items.map((i) => i.slug)));
  if (!decoded) return null;
  const bySlug = new Map<string, ListItem>(items.map((i) => [i.slug, i]));
  const giveItems = sideItems(decoded.trade.give, bySlug);
  const getItems = sideItems(decoded.trade.get, bySlug);
  return { game, items, decoded, giveItems, getItems, verdict: computeVerdict(giveItems, getItems) };
}
