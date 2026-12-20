import { describe, expect, it } from "vitest";
import {
  buildCatalog,
  categoryFor,
  fitScaleRatio,
  inferType,
  noPriceMarkerFlag,
  parseRap,
  summarizeCommunity,
  summarizeRap,
  toCsv,
  type CommunityQuote,
  type RapObservation,
} from "./catalog";
import { parseCsv } from "./csv";

const obs = (o: Partial<RapObservation>): RapObservation => ({
  name: "Moon",
  rarity: "Ruby",
  creator: "Steven_Spectacle",
  rap: 100,
  source: "inv-A",
  observedAt: "2026-12-20",
  flags: [],
  ...o,
});

const quote = (q: Partial<CommunityQuote>): CommunityQuote => ({
  item: "Lava Scene Hair",
  asWritten: "LAVA SCENE",
  low: 20,
  high: 22,
  kind: "asking",
  poster: "poster-1",
  order: 1,
  ...q,
});

describe("parseRap", () => {
  it.each([
    ["C$ 252K", 252_000],
    ["1.82M", 1_820_000],
    ["C$ 8.00M", 8_000_000],
    ["94,199", 94_199],
    ["500", 500],
  ])("%s -> %d", (raw, expected) => expect(parseRap(raw)).toBe(expected));

  it('treats 0, "--" and blank as unknown, never 0', () => {
    expect(parseRap("C$ 0")).toBeNull();
    expect(parseRap("--")).toBeNull();
    expect(parseRap("")).toBeNull();
  });

  it("returns undefined for text that isn't a price", () => {
    expect(parseRap("12?")).toBeUndefined();
    expect(parseRap("1.2B")).toBeUndefined();
  });
});

describe("noPriceMarkerFlag", () => {
  it("keeps which no-price marker the card showed", () => {
    expect(noPriceMarkerFlag("--")).toBe("no_price_dash");
    expect(noPriceMarkerFlag("C$ 0")).toBe("no_price_zero");
  });

  it("adds nothing for real prices or for old rows that only wrote 0", () => {
    expect(noPriceMarkerFlag("C$ 252K")).toBeNull();
    expect(noPriceMarkerFlag("0")).toBeNull();
  });
});

describe("summarizeRap", () => {
  it("counts the same card twice in one snapshot once", () => {
    const s = summarizeRap([obs({ rap: 5_340_000 }), obs({ rap: 5_340_000 })]);
    expect(s.observations).toBe(1);
    expect(s.rap).toBe(5_340_000);
  });

  it("picks the most common value and keeps every value seen", () => {
    const s = summarizeRap([
      obs({ rap: 100, source: "a" }),
      obs({ rap: 120, source: "b" }),
      obs({ rap: 120, source: "c" }),
    ]);
    expect(s.rap).toBe(120);
    expect(s.valuesSeen).toEqual([100, 120]);
  });

  it("breaks ties by the latest date", () => {
    const s = summarizeRap([
      obs({ rap: 100, source: "a", observedAt: "2026-12-21" }),
      obs({ rap: 120, source: "b", observedAt: "2026-12-20" }),
    ]);
    expect(s.rap).toBe(100);
  });

  it("prefers a sharp screenshot over a low-res one on a tie", () => {
    const s = summarizeRap([obs({ rap: 100, source: "a" }), obs({ rap: 90, source: "b", flags: ["lowres"] })]);
    expect(s.rap).toBe(100);
    expect(s.lowres).toBe(false);
  });

  it("never lets 'no sales yet' outvote a real price", () => {
    const s = summarizeRap([obs({ rap: null, source: "a" }), obs({ rap: null, source: "b" }), obs({ rap: 7, source: "c" })]);
    expect(s.rap).toBe(7);
  });

  it("is unknown when nothing has sold", () => {
    expect(summarizeRap([obs({ rap: null })]).rap).toBeNull();
  });
});

describe("summarizeCommunity", () => {
  it("dedupes reposts and uses the poster's latest quote", () => {
    const s = summarizeCommunity([
      quote({ low: 4, high: 4, order: 1 }),
      quote({ low: 4, high: 4, order: 2 }),
      quote({ low: 5, high: 5, order: 3 }),
    ]);
    expect(s).toEqual({ value: 5, range: "5", sources: 1, quotes: 2 });
  });

  it("uses the midpoint of a range", () => {
    expect(summarizeCommunity([quote({})])?.value).toBe(21);
  });

  it("counts distinct posters and takes the median of their prices", () => {
    const s = summarizeCommunity([
      quote({ poster: "p1", low: 3, high: 3 }),
      quote({ poster: "p2", low: 5, high: 5 }),
      quote({ poster: "p3", low: 30, high: 30 }),
    ]);
    expect(s?.sources).toBe(3);
    expect(s?.value).toBe(5); // the 30 outlier doesn't drag it
  });

  it("returns null with no quotes", () => {
    expect(summarizeCommunity([])).toBeNull();
  });
});

describe("fitScaleRatio", () => {
  it("returns the median coins-per-unit", () => {
    const fit = fitScaleRatio([
      { rap: 1_000, community: 1 },
      { rap: 3_000, community: 1 },
      { rap: 100_000, community: 1 },
    ]);
    expect(fit?.coinsPerUnit).toBe(3_000);
    expect(fit?.n).toBe(3);
  });

  it("returns null with no overlap", () => {
    expect(fitScaleRatio([])).toBeNull();
  });
});

describe("inferType / categoryFor", () => {
  it.each([
    ["Kill Joy Backplate", "backplate"],
    ["Kinetic Energy Football Trail", "football trail"], // trail beats football
    ["Red Nose Football", "football"],
    ["Hello! Football Emoji", "emoji"], // emoji beats football
    ["Christmas Tip Scene Hair", "hair"],
    ["Blue Mid Sock", "socks"],
    ["Black Low Top F4 Camo", null], // shoe or sock: the name doesn't say
    ["Moon", null],
  ])("%s -> %s", (name, type) => expect(inferType(name)).toBe(type));

  it("maps types onto the site's categories", () => {
    expect(categoryFor("hair")).toBe("hair");
    expect(categoryFor("animation")).toBe("emotes");
    expect(categoryFor("backplate")).toBe("accessories");
    expect(categoryFor(null)).toBe("other");
  });
});

describe("buildCatalog", () => {
  const rows = buildCatalog(
    [
      obs({ name: "Lava Scene Hair", rap: 6_660_000, source: "community-inv", flags: ["lowres"], creator: "Roblox" }),
      obs({ name: "Gap Lite", rarity: "Silver", creator: "", rap: 10_953, source: "trade-window" }),
      obs({ name: "Gap Lite", rarity: "Silver", creator: "laurengif", rap: 10_953, source: "inv-B" }),
      obs({ name: "Evil Santa Bottom", rap: null }),
      obs({ name: "Heisen Pants Burb Plaid", rarity: "Gold", rap: 500 }),
    ],
    [
      {
        name: "Evil Santa Bottom", type: null, rarity: "Ruby", creator: null, aliases: [],
        event: "Christmas 2026", obtainableUntil: "2026-12-31", dropRate: null, existCount: null, flags: [],
      },
      {
        name: "Good Night", type: null, rarity: null, creator: null, aliases: [],
        event: null, obtainableUntil: null, dropRate: null, existCount: null, flags: ["name_unverified"],
      },
    ],
    [quote({}), quote({ item: "Good Night", low: 6, high: 6 })],
  );
  const row = (name: string) => rows.find((r) => r.name === name)!;

  it("joins RAP and community value on the same item without mixing them", () => {
    expect(row("Lava Scene Hair")).toMatchObject({ rap_coins: 6_660_000, community_value: 21, community_range: "20-22" });
    expect(row("Lava Scene Hair").flags).toContain("rap_lowres");
  });

  it("fills the creator from a card that shows one", () => {
    expect(row("Gap Lite")).toMatchObject({ creator: "laurengif", rap_observations: 2, sources: "trade-window|inv-B" });
  });

  it("stores unknown RAP as empty, with event dates from metadata", () => {
    const r = row("Evil Santa Bottom");
    expect(r.rap_coins).toBeNull();
    expect(r.flags).toContain("rap_unknown");
    expect(r.obtainable_until).toBe("2026-12-31");
  });

  it("flags floor prices", () => {
    expect(row("Heisen Pants Burb Plaid").flags).toContain("rap_floor");
  });

  it("includes community-only items, flagged", () => {
    expect(row("Good Night")).toMatchObject({ community_value: 6, rap_coins: null });
    expect(row("Good Night").flags).toContain("rarity_unknown");
  });

  it("writes CSV that our own parser reads back", () => {
    const csv = toCsv(rows, ["name", "rap_coins", "aliases"]);
    const parsed = parseCsv(csv);
    expect(parsed[0]).toEqual(["name", "rap_coins", "aliases"]);
    expect(parsed).toHaveLength(rows.length + 1);
  });
});

describe("toCsv", () => {
  it("quotes commas and quotes", () => {
    expect(toCsv([{ a: 'x, "y"', b: null }], ["a", "b"])).toBe('a,b\n"x, ""y""",\n');
  });
});
