"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * The site's three tools as tabs, sticky at the top. The paste checker is the homepage.
 * Client component only for the active-tab highlight (usePathname).
 */
export function GameNav({ gameSlug, shortName }: { gameSlug: string; shortName: string }) {
  const pathname = usePathname();
  const values = `/${gameSlug}`;
  const tabs = [
    { href: "/", label: "Checker", active: pathname === "/" || pathname === `/${gameSlug}/check` },
    { href: `/${gameSlug}/calc`, label: "Calculator", active: pathname === `/${gameSlug}/calc` },
    { href: values, label: "Values", active: pathname === values || pathname.startsWith(`${values}/items/`) },
  ];

  return (
    <nav aria-label={`${shortName} tools`} className="sticky top-0 z-20 border-b-2 border-line bg-background">
      <ul className="mx-auto grid max-w-3xl grid-cols-3 px-4 text-center">
        {tabs.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              // -mb-0.5: the active tab's bar sits on top of the nav's bottom line.
              className={`font-display -mb-0.5 flex min-h-12 items-center justify-center border-b-4 text-lg font-semibold tracking-wide uppercase ${t.active ? "border-foreground" : "border-transparent text-muted hover:text-foreground"}`}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
