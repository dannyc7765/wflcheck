import Link from "next/link";
import { TrustBanner } from "@/components/TrustBanner";

export default function Home() {
  return (
    <div className="space-y-6">
      <TrustBanner />

      <section className="space-y-3">
        <h1 className="text-2xl font-bold">NFL Universe Football trade values</h1>
        <p>
          Check what emotes, wings, trails, visors and other NFLU cosmetics are worth before you trade.
          Free, no account, nothing to download.
        </p>
        <Link
          href="/nflu"
          className="inline-block rounded-lg bg-foreground px-5 py-3 font-semibold text-background"
        >
          Browse the value list
        </Link>
      </section>

      <section className="space-y-2 text-sm">
        <h2 className="text-lg font-semibold">Trade safely</h2>
        <p>
          Fake links that steal Roblox accounts are common. Read our{" "}
          <Link href="/safety" className="underline">
            safety tips
          </Link>{" "}
          before clicking anything a trader sends you.
        </p>
      </section>
    </div>
  );
}
