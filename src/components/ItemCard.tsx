import Link from "next/link";
import type { ReactNode } from "react";
import { formatCoins } from "@/lib/coins";
import type { ListItem } from "@/lib/search";
import { ApproxMark, ApproxText } from "./ApproxMark";

/** The rarity as a solid label in its own colour. "Custom" is its own tier, so it gets its own look. */
export function RarityLabel({ rarity }: { rarity: string | null }) {
  if (!rarity) return null;
  const look = rarity === "Custom" ? "border border-(--rarity) text-(--rarity)" : "bg-(--rarity) text-background";
  return (
    <span className={`font-display inline-block rounded px-1.5 text-xs leading-5 font-bold tracking-wide uppercase ${look}`}>
      {rarity === "Custom" ? "★ Custom" : rarity}
    </span>
  );
}

/**
 * An item, everywhere on the site: checker, calculator, value list, card rows, item page.
 * The frame, glow and label colour come from the rarity (data-rarity, see globals.css).
 *
 *   [label]            action
 *   Name
 *   C$ 1.82M approx.   controls
 *   children (e.g. the checker's "wrong item?" dropdown)
 *
 * Don't add opacity, transform or overflow-hidden here: each of them would trap or cut
 * off the "approx." note, which opens on top of the cards below.
 */
export function ItemCard({
  item,
  href,
  size = "md",
  plainApprox = false,
  each = false,
  action,
  controls,
  children,
}: {
  item: Pick<ListItem, "name" | "rarity" | "value" | "approx">;
  href?: string; // makes the whole card a link
  size?: "md" | "lg"; // lg: the item page, where the name is the page's <h1>
  plainApprox?: boolean; // inside a sideways-scrolling row, which would cut the note off
  each?: boolean;
  action?: ReactNode;
  controls?: ReactNode;
  children?: ReactNode;
}) {
  const lg = size === "lg";
  const name = `font-display font-semibold break-words ${lg ? "text-4xl" : "line-clamp-2 text-lg leading-6"}`;
  return (
    <div data-rarity={item.rarity ?? ""} className={`item-card relative flex h-full flex-col ${lg ? "gap-3 p-5" : "gap-1.5 p-2.5"}`}>
      {(item.rarity || action) && (
        <div className="flex min-h-5 items-center justify-between gap-2">
          <RarityLabel rarity={item.rarity} />
          {action}
        </div>
      )}
      {lg ? (
        <h1 className={name}>{item.name} value</h1>
      ) : href ? (
        // The whole card is clickable through the link's ::after overlay, but the
        // "approx." button sits above it and isn't nested inside the <a>.
        <Link href={href} className={`${name} after:absolute after:inset-0`}>
          {item.name}
        </Link>
      ) : (
        <p className={name}>{item.name}</p>
      )}
      <div className="mt-auto flex items-end justify-between gap-2">
        {item.value === null ? (
          <p className={`font-semibold text-notice ${lg ? "text-xl" : "text-sm"}`}>No price data yet</p>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-1">
            <span className={`font-bold whitespace-nowrap tabular-nums ${lg ? "text-4xl" : ""}`}>
              {formatCoins(item.value)}
              {each && <span className="text-sm font-normal text-muted"> each</span>}
            </span>
            {item.approx && (plainApprox ? <ApproxText /> : <ApproxMark />)}
          </p>
        )}
        {controls}
      </div>
      {children}
    </div>
  );
}
