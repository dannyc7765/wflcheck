import type { UsageEvent } from "./usage"; // type only: usage.ts pulls in Zod, which the browser doesn't need

/** Different items counted per paste check: more than any real trade post names. */
export const MAX_COUNTED_ITEMS = 16;

/**
 * Fire-and-forget usage counter (DECISIONS.md #10). sendBeacon never blocks the UI and
 * survives the page closing; it posts text/plain, which the route parses itself.
 * Nothing about the visitor is sent: only the event name and, for a paste check, which
 * items were matched (for "Most checked today", DECISIONS.md #41). Never the pasted text.
 */
export function track(gameSlug: string, event: UsageEvent, itemSlugs?: string[]): void {
  if (typeof navigator === "undefined") return;
  const url = `/api/${gameSlug}/usage`;
  const items = itemSlugs && [...new Set(itemSlugs)].slice(0, MAX_COUNTED_ITEMS);
  const body = JSON.stringify({ event, items });
  try {
    if (navigator.sendBeacon?.(url, body)) return;
    void fetch(url, { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {
    // Counting must never break the page.
  }
}

/** Count an event at most once per browser tab session (e.g. "used the calculator"). */
export function trackOncePerSession(gameSlug: string, event: UsageEvent): void {
  const key = `wfl:${gameSlug}:${event}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    // Private mode without storage: count anyway.
  }
  track(gameSlug, event);
}
