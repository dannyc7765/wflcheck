import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy",
  description: "No accounts, no personal data, no tracking cookies.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <article className="space-y-4">
      <h1 className="font-display text-4xl font-bold">Privacy</h1>
      <p>Many of our visitors are kids, so we keep this simple.</p>
      <ul className="list-disc space-y-2 pl-5">
        <li>
          <strong>No accounts.</strong> We never ask for your name, email, Roblox username, password or
          login.
        </li>
        <li>
          <strong>No tracking cookies and no ads.</strong>
        </li>
        <li>
          <strong>Anonymous visit counts only.</strong> We use Vercel Web Analytics to see which pages
          are popular. It uses no cookies.
        </li>
      </ul>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">What the analytics records</h2>
        <p>For each page view, Vercel Web Analytics stores:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>which page was opened (for example /nflu/items/moon) and the time</li>
          <li>the site that linked you here, if any</li>
          <li>your approximate location (country or city)</li>
          <li>your browser, operating system and device type (phone, tablet or computer)</li>
        </ul>
        <p>
          To count unique visitors without cookies, Vercel uses a code made from your request that
          resets every 24 hours. It can&rsquo;t identify you, follow you to other websites, or rebuild
          your browsing. What you type into search stays on your device and is never sent to us.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">Feature counters</h2>
        <p>
          To learn which tools are useful, we keep a daily tally of how many times the calculator, the
          trade checker and the share button are used. Each tally is just a number per day, like
          &ldquo;shares on Dec 19: 42&rdquo;.
        </p>
        <p>
          When you check a trade, we also add 1 to an hourly tally for each item found in it, like
          &ldquo;Moon: 12 checks&rdquo;. That makes the &ldquo;Most checked today&rdquo; list. The text
          you paste here on the site stays on your device and is never sent to us.
        </p>
        <p>
          Nothing about you is attached to any tally: no IP address, no device details, no text, and
          not which items were in the same trade.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-2xl font-semibold">The Discord bot</h2>
        <p>
          If you use our bot&rsquo;s /wfl or /value command, Discord sends us what you typed, together with
          your Discord user ID, username and the server and channel you&rsquo;re in. We use only the text, to
          write the reply, and store none of it. We add 1 to a daily tally of how often each command is used.
        </p>
      </section>
      <p className="text-sm text-muted">
        If we add trade reporting later, this page will explain exactly what is stored before the
        feature goes live.
      </p>
    </article>
  );
}
