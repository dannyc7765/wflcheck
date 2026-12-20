import { describe, expect, it } from "vitest";
import { formatCoins, parseRap } from "./coins";
import { planImport, type ExistingItem } from "./import-plan";
import type { ItemRow } from "./item-import";
import { formatCoins as fc } from "./coins";
import { computeVerdict, explainVerdict, FAIR_BAND, formatDiff, type TradeItem } from "./verdict";

describe("formatCoins", () => {
  it.each([
    [94_199, "C$ 94,199"],
    [252_000, "C$ 252K"],
    [1_820_000, "C$ 1.82M"],
    [500, "C$ 500"],
  ])("%d -> %s", (n, text) => expect(formatCoins(n)).toBe(text));

  it("round-trips with parseRap for the game's own formats", () => {
    for (const text of ["C$ 94,199", "C$ 252K", "C$ 1.82M"]) expect(formatCoins(parseRap(text)!)).toBe(text);
  });
});

describe("computeVerdict (RAP)", () => {
  const i = (name: string, rap: number | null, approx = false, qty = 1): TradeItem => ({ name, rap, approx, qty });

  it("is Fair within 10%, Win above, Loss below", () => {
    expect(computeVerdict([i("A", 100)], [i("B", 109)]).verdict).toBe("F");
    expect(computeVerdict([i("A", 100)], [i("B", 111)]).verdict).toBe("W");
    expect(computeVerdict([i("A", 100)], [i("B", 89)]).verdict).toBe("L");
  });

  it("gives both traders the same verdict (judged on bigger / smaller side)", () => {
    // 111 vs 100 is 11% more either way round; with |diff| alone one side would say F.
    expect(computeVerdict([i("A", 100)], [i("B", 111)]).verdict).toBe("W");
    expect(computeVerdict([i("A", 111)], [i("B", 100)]).verdict).toBe("L");
    // Exactly on the band edge is Fair, from both sides.
    expect(computeVerdict([i("A", 100)], [i("B", 110)]).verdict).toBe("F");
    expect(computeVerdict([i("A", 110)], [i("B", 100)]).verdict).toBe("F");
    expect(FAIR_BAND).toBe(0.1);
    // Same magnitude from both sides, so "-11%" next to "Lose" never contradicts "10% band".
    expect(computeVerdict([i("A", 723)], [i("B", 649)]).diff).toBeCloseTo(-0.114, 3);
    expect(computeVerdict([i("A", 649)], [i("B", 723)]).diff).toBeCloseTo(0.114, 3);
  });

  it("explains the verdict in one line", () => {
    const v = computeVerdict([i("Moon", 7_080_000)], [i("Neighborly Hang", 6_490_000)]);
    expect(explainVerdict(v, fc)).toBe(
      "You give C$ 7.08M, you get C$ 6.49M (\u22129%): within the 10% fair band.",
    );
    expect(explainVerdict(computeVerdict([i("A", 100)], [i("B", 200)]), fc)).toBe(
      "You give C$ 100, you get C$ 200: you get 100% more than you give.",
    );
    expect(explainVerdict(computeVerdict([i("A", null)], [i("B", 200)]), fc)).toMatch(/give side has a price/);
    expect(explainVerdict(computeVerdict([], []), fc)).toMatch(/both sides/);
    expect(formatDiff(0.004)).toBe("0%");
  });

  it("shows lopsided trades (over 2x) as a multiple, not a huge percentage", () => {
    expect(formatDiff(1)).toBe("+100%"); // exactly 2x is still a percentage
    expect(formatDiff(3.6)).toBe("4.6x");
    expect(formatDiff(-3.6)).toBe("4.6x"); // unsigned: the verdict word says which way
    expect(explainVerdict(computeVerdict([i("A", 100)], [i("B", 460)]), fc)).toBe(
      "You give C$ 100, you get C$ 460: you get 4.6x what you give.",
    );
    expect(explainVerdict(computeVerdict([i("A", 460)], [i("B", 100)]), fc)).toBe(
      "You give C$ 460, you get C$ 100: you give 4.6x what you get.",
    );
  });

  it("multiplies by quantity", () => {
    const v = computeVerdict([i("Griddy", 50, false, 2)], [i("Moon", 100)]);
    expect(v.giveTotal).toBe(100);
    expect(v.verdict).toBe("F");
  });

  it("leaves unpriced items out of the totals and warns about them by name", () => {
    const v = computeVerdict([i("Moon", 7_080_000), i("Christmas Jerk", null)], [i("Neighborly Hang", 6_490_000)]);
    expect(v.giveTotal).toBe(7_080_000);
    expect(v.unpriced).toEqual(["Christmas Jerk"]);
    expect(v.warnings[0]).toBe("1 item has no price data yet and isn't counted: Christmas Jerk.");
    expect(v.verdict).toBe("F"); // give 9.1% more
  });

  it("counts approximate prices and says so", () => {
    const v = computeVerdict([i("A", 100, true)], [i("B", 100, true)]);
    expect(v.approxCount).toBe(2);
    expect(v.warnings).toContain("2 prices are approximate.");
  });

  it("gives no verdict when one side has nothing priced", () => {
    const v = computeVerdict([i("Griddy", null)], [i("Moon", 100)]);
    expect(v.verdict).toBeNull();
    expect(v.diff).toBeNull();
    expect(v.warnings[0]).toMatch(/1 item has no price data yet/);
  });
});

describe("planImport", () => {
  const row = (name: string, rap: number | null, aliases: string[] = []): ItemRow => ({
    slug: name.toLowerCase().replace(/\s+/g, "-"),
    name, category: "emotes", itemType: null, rarity: null, creator: null, rap, rapObservedAt: null,
    approx: false, communityValue: null, communityRange: null, communitySources: 0, demand: null,
    existCount: null, event: null, obtainableUntil: null, flags: [], aliases,
  });
  const existing: ExistingItem[] = [
    { slug: "moon", name: "Moon", aliases: [], value: 12 },
    { slug: "hang", name: "Hang", aliases: [], value: 15 },
    { slug: "grey-evil-beanie", name: "Grey Evil Beanie", aliases: ["grey evil"], value: 5 },
    { slug: "old-thing", name: "Old Thing", aliases: [], value: 1 },
  ];
  const plan = planImport(existing, [
    row("Moon", 7_080_000),
    row("Neighborly Hang", 6_490_000, ["hang"]),
    row("Grey Evil", 4_870_000, ["grey evil beanie"]),
  ]);

  it("lists additions and value changes", () => {
    expect(plan.added.map((r) => r.name)).toEqual(["Neighborly Hang", "Grey Evil"]);
    expect(plan.updated).toEqual([{ row: expect.objectContaining({ name: "Moon" }), changes: ["value 12 -> 7080000"] }]);
  });

  it("reports a removed item that became an alias as merged, not just deleted", () => {
    expect(plan.removed.map((r) => [r.item.name, r.mergedInto])).toEqual([
      ["Hang", "Neighborly Hang"],
      ["Grey Evil Beanie", "Grey Evil"],
      ["Old Thing", null],
    ]);
  });
});
