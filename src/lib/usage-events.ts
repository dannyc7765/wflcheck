/**
 * The only actions we count. An allowlist means a request can't create arbitrary
 * event names (or smuggle text) into the database.
 */
export const SITE_EVENTS = ["calculator_use", "paste_check", "share"] as const;
export type SiteEvent = (typeof SITE_EVENTS)[number];
/** Counted by the server when it answers a slash command. The public usage route refuses these. */
export const BOT_EVENTS = ["discord_wfl", "discord_value"] as const;
export const USAGE_EVENTS = [...SITE_EVENTS, ...BOT_EVENTS] as const;
export type UsageEvent = (typeof USAGE_EVENTS)[number];
