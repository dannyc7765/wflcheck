import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXAMPLES, initialChecker, isNewTradeCheck, itemsToCount, optionParts, pickItem, rowStatus, runCheck } from "./checker";
import { parseItemCsv } from "./item-import";
import { buildIndex } from "./parser";
import { PASTE_PLACEHOLDER, SAMPLE_TRADE, USER_FACING_TRADES } from "./samples";
import { computeVerdict, type TradeItem } from "./verdict";

const categories: string[] = JSON.parse(readFileSync("data/games/nflu.json", "utf8")).categories;
const catalog = parseItemCsv(readFileSync("data/nflu-items.csv", "utf8"), categories);
if (!catalog.ok) throw new Error("catalog CSV failed to parse");
const index = buildIndex(
  catalog.rows.map((r) => ({ slug: r.slug, name: r.name, category: r.category, value: r.rap, aliases: r.aliases })),
);
const zeusExample = EXAMPLES.find((e) => e.includes("zeus"))!;
const bySlug = new Map(catalog.rows.map((r) => [r.slug, r]));
const summary = (s: ReturnType<typeof runCheck>) =>
  s.rows!.map((r) => `${r.side} ${r.qty}x ${r.text} ${rowStatus(r).tone}${r.slug ? ` ${r.slug}` : ""}`);

describe("paste checker state (bugs from the iPhone test)", () => {
  it("bug 1: the zeus example parses into both sides, with zeus left to pick", () => {
    const s = runCheck(initialChecker, zeusExample, index);
    expect(summary(s)).toEqual(["give 1x zeus thunder pick", "give 1x muscles ok muscles", "get 1x moon ok moon"]);
    expect(s.notices).toEqual([]);
  });

  it("bug 2: checking an example puts its text in the textarea", () => {
    expect(runCheck(initialChecker, zeusExample, index).text).toBe(zeusExample);
  });

  it("bug 4: a pick from an earlier check never carries over to a new check", () => {
    let s = runCheck(initialChecker, zeusExample, index);
    s = pickItem(s, 0, "zeus-thunderbolt");
    expect(rowStatus(s.rows![0]).label).toBe("Picked");
    const again = runCheck(s, zeusExample, index);
    expect(rowStatus(again.rows![0])).toMatchObject({ tone: "pick", label: "4 items fit: pick one" });
    expect(again.rows![0].slug).toBeNull();
    // Each check gets new row keys, so the browser can't reuse an old <select> and its selection.
    expect(again.rows![0].key).not.toBe(s.rows![0].key);
  });

  it("every user-facing sample trade parses with nothing unmatched", () => {
    for (const ex of USER_FACING_TRADES) {
      const s = runCheck(initialChecker, ex, index);
      expect(s.rows!.some((r) => r.side === "give") && s.rows!.some((r) => r.side === "get"), ex).toBe(true);
      expect(s.rows!.filter((r) => r.kind === "none"), ex).toEqual([]);
    }
  });

  it("the examples cover one typo fix and one pick, and the pick is last (the e2e test taps it)", () => {
    const kinds = EXAMPLES.map((ex) => runCheck(initialChecker, ex, index).rows!.map((r) => r.kind));
    expect(kinds.filter((k) => k.includes("typo"))).toHaveLength(1);
    expect(kinds.filter((k) => k.includes("ambiguous"))).toHaveLength(1);
    expect(kinds[kinds.length - 1]).toContain("ambiguous");
  });

  // An example ending in "No verdict yet" teaches users the tool doesn't work. Ambiguous
  // rows block the verdict until picked (DECISIONS.md #23), so try every possible pick.
  it.each(USER_FACING_TRADES)("gives a verdict, whatever is picked: %s", (ex) => {
    const rows = runCheck(initialChecker, ex, index).rows!;
    const choices = rows.map((r) => (r.kind === "ambiguous" ? r.candidates : [r.slug!]));
    const combos = choices.reduce<string[][]>((acc, opts) => acc.flatMap((c) => opts.map((o) => [...c, o])), [[]]);
    for (const combo of combos) {
      const side = (s: "give" | "get"): TradeItem[] =>
        rows.flatMap((r, i) => {
          if (r.side !== s) return [];
          const item = bySlug.get(combo[i])!;
          return [{ name: item.name, rap: item.rap, approx: item.approx, qty: r.qty }];
        });
      const v = computeVerdict(side("give"), side("get"));
      expect(v.unpriced, `${ex} with ${combo.join(", ")}`).toEqual([]); // only priced items
      expect(v.verdict, `${ex} with ${combo.join(", ")}`).not.toBeNull();
    }
  });
});

describe("optionParts (bug 3: price must stay readable at 375px)", () => {
  it("splits name and price so the price can sit on its own line", () => {
    expect(optionParts({ name: "Neighborly Hang", value: 6_490_000, approx: true })).toEqual({
      name: "Neighborly Hang",
      price: "C$ 6.49M approx.",
    });
    expect(optionParts({ name: "Griddy", value: null, approx: false }).price).toBe("no price data");
  });
});

it("a trade counts as checked once per visit, and only with an item on both sides", () => {
  const seen = new Set<string>();
  const line = [{ slug: "moon", qty: 1 }];
  expect(isNewTradeCheck("moon", { give: line, get: [] }, seen)).toBe(false);
  expect(isNewTradeCheck("Moon for hang", { give: line, get: line }, seen)).toBe(true);
  expect(isNewTradeCheck(" moon for hang ", { give: line, get: line }, seen)).toBe(false);
  expect(isNewTradeCheck("hang for moon", { give: line, get: line }, seen)).toBe(true);
});

describe("itemsToCount (Most checked today)", () => {
  it("counts each item once per visit", () => {
    const counted = new Set<string>();
    expect(itemsToCount("moon for hang", ["moon", "hang", "moon"], counted)).toEqual(["moon", "hang"]);
    expect(itemsToCount("moon for griddy", ["moon", "griddy"], counted)).toEqual(["griddy"]);
    expect(itemsToCount("moon for griddy", ["moon", "griddy"], counted)).toBeUndefined();
  });

  it("never counts the example trades", () => {
    for (const ex of EXAMPLES) expect(itemsToCount(` ${ex} `, ["moon"], new Set())).toBeUndefined();
  });
});

describe("paste box placeholder", () => {
  it.each([...USER_FACING_TRADES, SAMPLE_TRADE])("is not the sample trade: %s", (trade) => {
    expect(PASTE_PLACEHOLDER.toLowerCase()).not.toContain(trade.toLowerCase());
  });
});
