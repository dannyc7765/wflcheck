import Link from "next/link";
import { SAMPLE_TRADE } from "@/lib/samples";

/** The two primary actions, as big buttons. Used on the homepage and each game page. */
export function ToolButtons({ gameSlug }: { gameSlug: string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Link
        href={`/${gameSlug}/check`}
        className="flex min-h-16 flex-col justify-center rounded-2xl bg-foreground px-4 py-3 text-background"
      >
        <span className="text-lg font-bold">📋 Paste a trade</span>
        <span className="text-sm opacity-80">&ldquo;{SAMPLE_TRADE}&rdquo;</span>
      </Link>
      <Link
        href={`/${gameSlug}/calc`}
        className="flex min-h-16 flex-col justify-center rounded-2xl border-2 border-foreground px-4 py-3"
      >
        <span className="text-lg font-bold">🧮 W/F/L calculator</span>
        <span className="text-sm opacity-80">Pick items for both sides</span>
      </Link>
    </div>
  );
}
