import { TRUST_MESSAGE } from "@/lib/site";

/** The site's most important sentence: the community assumes every link is a cookie logger. */
export function TrustBanner() {
  return (
    <p
      role="note"
      className="rounded-lg border border-green-600/40 bg-green-600/10 px-4 py-3 text-center font-semibold text-green-900 dark:text-green-200"
    >
      🔒 {TRUST_MESSAGE}
    </p>
  );
}
