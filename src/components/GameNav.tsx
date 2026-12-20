"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Per-game tabs, sticky under the site header: the paste checker and the calculator
 * come first because they're the product; the value list is the reference.
 * Client component only for the active-tab highlight (usePathname).
 */
export function GameNav({ gameSlug, shortName }: { gameSlug: string; shortName: string }) {
  const pathname = usePathname();
  const tabs = [
    { href: `/${gameSlug}/check`, label: "Paste check" },
    { href: `/${gameSlug}/calc`, label: "Calculator" },
    { href: `/${gameSlug}`, label: "Values" },
  ];
  const active = (href: string) =>
    href === `/${gameSlug}` ? pathname === href || pathname.startsWith(`${href}/items/`) : pathname === href;

  return (
    <nav aria-label={`${shortName} tools`} className="sticky top-0 z-10 -mx-4 mb-4 border-b border-black/10 bg-background/95 px-4 backdrop-blur dark:border-white/15">
      <ul className="grid grid-cols-3 gap-1 py-2 text-center text-sm font-semibold">
        {tabs.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={active(t.href) ? "page" : undefined}
              className={`flex min-h-11 items-center justify-center rounded-lg px-2 ${active(t.href) ? "bg-foreground text-background" : "hover:bg-black/5 dark:hover:bg-white/10"}`}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
