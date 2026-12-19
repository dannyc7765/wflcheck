import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { DISCLAIMER, SITE_NAME, siteUrl } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${SITE_NAME}: NFL Universe Football item values`, template: `%s | ${SITE_NAME}` },
  description:
    "Free item value list for NFL Universe Football (NFLU) trading. Search emotes, wings, trails and more. No login needed.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <header className="border-b border-black/10 dark:border-white/15">
          <nav className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="font-bold">
              {SITE_NAME}
            </Link>
            <div className="flex gap-4 text-sm">
              <Link href="/nflu" className="hover:underline">
                Values
              </Link>
              <Link href="/safety" className="hover:underline">
                Safety
              </Link>
            </div>
          </nav>
        </header>

        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>

        <footer className="border-t border-black/10 px-4 py-6 text-center text-xs opacity-80 dark:border-white/15">
          <p>{DISCLAIMER}</p>
          <p className="mt-2 flex justify-center gap-4">
            <Link href="/safety" className="underline">
              Safety
            </Link>
            <Link href="/privacy" className="underline">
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
