/** Site-wide constants. Rename here once you pick a brand (keep "NFL"/"Roblox" out of it). */
export const SITE_NAME = "Trade Values";

export const TRUST_MESSAGE = "We never ask for your Roblox login. No account needed.";

export const DISCLAIMER = "Fan-made. Not affiliated with Roblox, Voldex, or the NFL.";

/** Absolute site URL for the sitemap and canonical links. */
export function siteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

export function formatValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
