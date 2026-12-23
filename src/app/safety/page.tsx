import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { OFFICIAL_DOMAIN, SITE_NAME, TRUST_MESSAGE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Trading safety tips",
  description: "How to spot fake Roblox login links, use middlemen, and report scams when trading NFLU items.",
  alternates: { canonical: "/safety" },
};

export default function SafetyPage() {
  return (
    <article className="space-y-6">
      <Breadcrumbs trail={[{ name: "Safety", path: "/safety" }]} />
      <h1 className="font-display text-4xl font-bold">Trade safely</h1>
      <p className="font-semibold">{TRUST_MESSAGE}</p>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">Spot fake login links (cookie loggers)</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            The only real Roblox site is <strong>roblox.com</strong>. Look-alikes such as
            &ldquo;roblox.com.trade&rdquo;, &ldquo;rob1ox.com&rdquo; or &ldquo;roblox-items.gg&rdquo; steal accounts.
          </li>
          <li>Never paste your cookie, password or a &ldquo;code&rdquo; into any site, script or bot.</li>
          <li>Ignore &ldquo;free items&rdquo;, &ldquo;value checker login&rdquo; or &ldquo;verify your account&rdquo; links.</li>
          <li>This site has no login at all. If a page that looks like us asks you to sign in, it is fake.</li>
          <li>
            {SITE_NAME}&rsquo;s only address is <strong>{OFFICIAL_DOMAIN}</strong>. Any other domain using our
            name is not us.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">Use a middleman for big trades</h2>
        <p>
          Don&rsquo;t go first with a stranger. Before a big trade, check the rules in the official NFLU Discord
          to see if moderators can be the middleman. Never use a middleman the other trader picks, because they could be working
          together.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">Got scammed?</h2>
        <p>
          Report it through a <strong>#support ticket</strong> in the official NFLU Discord server. Include
          screenshots and the trader&rsquo;s username.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">No real-money trading</h2>
        <p>
          Trading items for real money is banned in the community and is not supported here. Values on
          this site are trade values only, never prices.
        </p>
      </section>
    </article>
  );
}
