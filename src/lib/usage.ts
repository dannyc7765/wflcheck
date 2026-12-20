import { z } from "./zod";

/**
 * The only actions we count. An allowlist means a request can't create arbitrary
 * event names (or smuggle text) into the database.
 */
export const USAGE_EVENTS = ["calculator_use", "paste_check", "share"] as const;
export type UsageEvent = (typeof USAGE_EVENTS)[number];

const usageBodySchema = z.object({ event: z.enum(USAGE_EVENTS) }).strict();

/**
 * Accepts the raw request body text. The browser sends it with navigator.sendBeacon,
 * which posts text/plain, so we parse the JSON ourselves instead of trusting the content type.
 * Returns null for anything that isn't exactly { "event": <allowed name> }.
 */
export function parseUsageBody(text: string): UsageEvent | null {
  if (text.length > 200) return null;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const result = usageBodySchema.safeParse(json);
  return result.success ? result.data.event : null;
}

/** Counters are bucketed by UTC day: "2026-12-19". */
export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
