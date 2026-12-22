import { USAGE_EVENTS, type UsageEvent } from "./usage-events";

/**
 * Events that mean "someone got a trade checked" (DECISIONS.md #45). It's a tally
 * of uses, not of different trades: calculator_use counts once per browser session however
 * many trades were tried, and two visits checking the same trade count twice.
 */
export const TRADE_EVENTS = ["calculator_use", "paste_check", "discord_wfl"] as const satisfies UsageEvent[];

/** The homepage shows the total only past this: a tiny number would look like a dead site. */
export const TRADES_CHECKED_MIN = 500;

export function tradesCheckedLabel(total: number): string | null {
  return total > TRADES_CHECKED_MIN ? `${total.toLocaleString("en-US")} trades checked` : null;
}

export type UsageRow = { event: string; day: string; count: number }; // day: "2026-12-19", UTC
export type EventStats = { event: UsageEvent; today: number; week: number; total: number };
export type UsageStats = {
  events: EventStats[]; // every known event, zeros included
  days: { day: string; counts: Partial<Record<UsageEvent, number>> }[]; // last 7 days, newest first
  tradesChecked: number;
  since: string | null; // first day a trade was counted
};

function daysBefore(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** Totals per event for today, the last 7 days (today included) and all time. Days are UTC. */
export function summarizeUsage(rows: UsageRow[], today: string): UsageStats {
  const lastDays = Array.from({ length: 7 }, (_, n) => daysBefore(today, n));
  const sum = (event: string, days?: string[]) =>
    rows.reduce((n, r) => (r.event === event && (!days || days.includes(r.day)) ? n + r.count : n), 0);
  const events = USAGE_EVENTS.map((event) => ({
    event,
    today: sum(event, [today]),
    week: sum(event, lastDays),
    total: sum(event),
  }));
  const tradeEvents: readonly string[] = TRADE_EVENTS;
  const tradeDays = rows.filter((r) => tradeEvents.includes(r.event) && r.count > 0).map((r) => r.day);
  return {
    events,
    days: lastDays.map((day) => ({
      day,
      counts: Object.fromEntries(USAGE_EVENTS.map((e) => [e, sum(e, [day])])),
    })),
    tradesChecked: events.filter((e) => tradeEvents.includes(e.event)).reduce((n, e) => n + e.total, 0),
    since: tradeDays.sort()[0] ?? null,
  };
}

/** The line behind the copy button: "1,234 trades checked since Dec 19, 2026". */
export function statsLine(stats: Pick<UsageStats, "tradesChecked" | "since">): string {
  const n = stats.tradesChecked;
  const text = `${n.toLocaleString("en-US")} ${n === 1 ? "trade" : "trades"} checked`;
  if (!stats.since) return text;
  const date = new Date(stats.since).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return `${text} since ${date}`;
}
