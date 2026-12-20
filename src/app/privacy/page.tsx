import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy",
  description: "No accounts, no personal data, no tracking cookies.",
};

export default function PrivacyPage() {
  return (
    <article className="space-y-4">
      <h1 className="text-2xl font-bold">Privacy</h1>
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
        <h2 className="text-lg font-semibold">What the analytics records</h2>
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
        <h2 className="text-lg font-semibold">Feature counters</h2>
        <p>
          To learn which tools are useful, we keep a daily tally of how many times the calculator, the
          trade checker and the share button are used. Each tally is just a number per day, like
          &ldquo;shares on Dec 19: 42&rdquo;. Nothing about you is attached to it: no IP address, no
          device details, no items or text.
        </p>
      </section>
      <p className="text-sm opacity-80">
        If we add trade reporting later, this page will explain exactly what is stored before the
        feature goes live.
      </p>
    </article>
  );
}
