/**
 * Site-wide constants. The brand is game-agnostic on purpose (see docs/DECISIONS.md #13):
 * NFLU is the first game, more follow. Keep "NFL" and "Roblox" out of the brand itself.
 */
export const SITE_NAME = "WFLCheck";

/** The one official address. The safety page tells people that any other domain is fake. */
export const OFFICIAL_DOMAIN = "wflcheck.com";

export const SITE_TAGLINE = "Win, Fair or Lose? Free trade values for Roblox games.";

/** The site's most important sentence: the community assumes every link is a cookie logger. */
export const LOGIN_PROMISE = "We never ask for your Roblox login.";
export const TRUST_MESSAGE = `${LOGIN_PROMISE} No account needed.`;

/**
 * The one explanation of "approx." prices: item pages, the tooltip on every "approx."
 * marker and the value list intro all show exactly this sentence (DECISIONS.md #26).
 * Approx. = read from a low-res screenshot, or a floor/very low sale (see APPROX_FLAGS).
 */
export const APPROX_NOTE =
  "An approx. price is a rough guide: it was read from a blurry screenshot, or it looks unusually low for this item.";

export const DISCLAIMER = "Fan-made. Not affiliated with Roblox, Voldex, or the NFL.";

/** Absolute site URL for the sitemap and canonical links. */
export function siteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}
