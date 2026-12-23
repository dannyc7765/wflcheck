import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Oswald } from "next/font/google";
import Link from "next/link";
import { GameNav } from "@/components/GameNav";
import { getGames } from "@/db/queries";
import { DISCLAIMER, SITE_NAME, siteUrl } from "@/lib/site";
import { THEME } from "@/lib/theme";
import "./globals.css";

// next/font downloads the font at build time and serves it from this origin, so the CSP
// stays font-src 'self' and no visitor's browser talks to Google.
const oswald = Oswald({ subsets: ["latin"], weight: "variable", variable: "--font-oswald" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  // Page titles read "Moon value in NFL Universe Football | WFLCheck": game first, brand last.
  title: { default: `${SITE_NAME}: Win, Fair or Lose trade checker`, template: `%s | ${SITE_NAME}` },
  description:
    "Free item values and W/F/L trade checks for Roblox trading games, starting with NFL Universe Football (NFLU). No login needed.",
  openGraph: { siteName: SITE_NAME, type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: THEME.background };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // One game for now, so its tools are the site's main navigation (DECISIONS.md #37).
  const [game] = await getGames();

  return (
    <html lang="en" className={`h-full antialiased ${oswald.variable}`}>
      <body className="flex min-h-full flex-col">
        <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 pt-2">
          <Link href="/" className="font-display flex min-h-11 items-center text-2xl font-bold tracking-wide uppercase">
            <span className="text-win">W</span>
            <span className="text-fair">F</span>
            <span className="text-ruby">L</span>
            Check
          </Link>
          <Link href="/safety" className="flex min-h-11 items-center text-sm font-semibold text-muted hover:text-foreground">
            Stay safe
          </Link>
        </header>
        {game && <GameNav gameSlug={game.slug} shortName={game.shortName} />}

        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5">{children}</main>

        <footer className="mt-6 border-t border-line px-4 py-6 text-center text-xs text-muted">
          <p>{DISCLAIMER}</p>
          <p className="mt-1 flex flex-wrap justify-center gap-x-4">
            {game && (
              <Link href={`/${game.slug}/how-to-trade`} className="inline-flex min-h-11 items-center underline">
                How to trade
              </Link>
            )}
            <Link href="/how-values-work" className="inline-flex min-h-11 items-center underline">
              How values are set
            </Link>
            <Link href="/safety" className="inline-flex min-h-11 items-center underline">
              Safety
            </Link>
            <Link href="/privacy" className="inline-flex min-h-11 items-center underline">
              Privacy
            </Link>
          </p>
        </footer>
        {/* Cookieless, no personal data: safe for an audience of minors. */}
        <Analytics />
      </body>
    </html>
  );
}
