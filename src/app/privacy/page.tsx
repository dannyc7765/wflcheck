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
          <strong>Anonymous visit counts only.</strong> We use Vercel Web Analytics, which counts page
          views without cookies and without identifying you.
        </li>
      </ul>
      <p className="text-sm opacity-80">
        If we add trade reporting later, this page will explain exactly what is stored before the
        feature goes live.
      </p>
    </article>
  );
}
