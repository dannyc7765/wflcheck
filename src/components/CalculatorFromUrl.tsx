"use client";

import { useSearchParams } from "next/navigation";
import type { ListItem } from "@/lib/search";
import { tradeFromGive } from "@/lib/share";
import { Calculator } from "./Calculator";

/**
 * The calculator, starting with the item in "?give=moon". Read in the browser, not through
 * the page's searchParams prop: that would render /calc on the server for every visit
 * instead of serving one cached page. Must sit inside <Suspense> for the same reason.
 */
export function CalculatorFromUrl({ gameSlug, items }: { gameSlug: string; items: ListItem[] }) {
  const give = useSearchParams().get("give");
  // key: a different item in the URL starts a fresh calculator.
  return <Calculator key={give} gameSlug={gameSlug} items={items} initial={tradeFromGive(give, items)} />;
}
