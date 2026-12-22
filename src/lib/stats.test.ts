import { describe, expect, it } from "vitest";
import { statsLine, summarizeUsage, tradesCheckedLabel } from "./stats";
import { parseUsageBody } from "./usage";

const row = (event: string, day: string, count: number) => ({ event, day, count });

describe("summarizeUsage", () => {
  const stats = summarizeUsage(
    [
      row("share", "2026-12-18", 4),
      row("paste_check", "2026-12-26", 10), // 8 days ago: outside the week
      row("paste_check", "2026-12-28", 20), // 6 days ago: the oldest day inside it
      row("paste_check", "2027-01-03", 3),
      row("calculator_use", "2027-01-03", 5),
      row("discord_wfl", "2027-01-02", 7),
      row("discord_value", "2027-01-02", 100),
    ],
    "2027-01-03",
  );
  const of = (event: string) => stats.events.find((e) => e.event === event);

  it("adds up today, the last 7 days and all time, across a year end", () => {
    expect(of("paste_check")).toEqual({ event: "paste_check", today: 3, week: 23, total: 33 });
    expect(of("share")).toEqual({ event: "share", today: 0, week: 0, total: 4 });
    expect(stats.days.map((d) => d.day)).toEqual([
      "2027-01-03", "2027-01-02", "2027-01-01", "2026-12-31", "2026-12-30", "2026-12-29", "2026-12-28",
    ]);
    expect(stats.days[1].counts).toMatchObject({ discord_wfl: 7, paste_check: 0 });
  });

  it("trades checked = calculator + paste + /wfl; shares and /value don't count, nor set the start date", () => {
    expect(stats.tradesChecked).toBe(33 + 5 + 7);
    expect(statsLine(stats)).toBe("45 trades checked since Dec 26, 2026");
  });

  it("handles an empty table", () => {
    const empty = summarizeUsage([], "2027-01-03");
    expect(empty.events.every((e) => e.total === 0)).toBe(true);
    expect(statsLine(empty)).toBe("0 trades checked");
  });
});

it("the homepage line appears only once the total passes 500", () => {
  expect(tradesCheckedLabel(0)).toBeNull();
  expect(tradesCheckedLabel(500)).toBeNull();
  expect(tradesCheckedLabel(501)).toBe("501 trades checked");
  expect(tradesCheckedLabel(12_345)).toBe("12,345 trades checked");
});

it("the public usage route can't add to the Discord counters", () => {
  expect(parseUsageBody('{"event":"discord_wfl"}')).toBeNull();
});
