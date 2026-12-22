import type { Metadata } from "next";
import Link from "next/link";
import { getGames } from "@/db/queries";
import { ImportForm } from "./ImportForm";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const games = await getGames();
  return (
    <div className="space-y-4">
      <h1 className="font-display text-4xl font-bold">Admin: import items</h1>
      <p className="text-sm text-muted">
        CSV columns: <code>name, category, value, demand, exist_count, aliases</code>. Separate aliases
        with <code>|</code>. The whole file is checked first; if any line is wrong, nothing is imported.
      </p>
      <ImportForm gameSlugs={games.map((g) => g.slug)} />
      <Link href="/admin/stats" className="inline-flex min-h-11 items-center font-semibold underline">
        Usage stats
      </Link>
    </div>
  );
}
