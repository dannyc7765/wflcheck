import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";
import { editDistance } from "./fuzzy";
import { gameConfigSchema } from "./game-config";
import { LEGACY_HOST, legacyHostRedirects } from "./legacy-redirect";
import { parseItemCsv } from "./item-import";
import { normalize, slugify } from "./normalize";
import { filterItems, type ListItem } from "./search";
import { MOST_CHECKED, parseUsageBody, pickMostChecked, utcDay, utcHour } from "./usage";

describe("normalize", () => {
  it.each([
    ["Olympus Wings", "olympus wings"],
    ["  Grey   Evil-Beanie!! ", "grey evil beanie"],
    ["PB&J", "pb j"],
    ["Café", "cafe"],
    ["🔥Moon🔥", "moon"],
  ])("%s -> %s", (input, expected) => {
    expect(normalize(input)).toBe(expected);
  });

  it("slugify makes URL-safe slugs", () => {
    expect(slugify("Shattered Clear Visor")).toBe("shattered-clear-visor");
  });
});

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, commas in fields and CRLF", () => {
    const text = 'name,note\r\n"Wings, Gold","say ""hi"""\r\nMoon,\r\n';
    expect(parseCsv(text)).toEqual([
      ["name", "note"],
      ["Wings, Gold", 'say "hi"'],
      ["Moon", ""],
    ]);
  });

  it("strips a BOM and drops blank lines", () => {
    expect(parseCsv("\uFEFFa,b\n\n1,2\n\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

const item = (name: string, value: number | null, category = "emotes", aliases: string[] = []): ListItem => ({
  slug: slugify(name),
  name,
  category,
  value,
  approx: false,
  rarity: null,
  aliases: aliases.map(normalize),
});

const items: ListItem[] = [
  item("Olympus Wings", 40, "wings", ["olymp wings"]),
  item("Gold Wings", 8, "wings"),
  item("PBNJ", 9, "emotes", ["pbjt", "pb and j"]),
  item("Griddy", 5),
  item("Moon", 12),
  item("Invisible Sturdy", 17, "emotes", ["invis sturdy"]),
];

const names = (list: ListItem[]) => list.map((i) => i.name);

describe("filterItems: rarity and sort", () => {
  const list = [
    { ...item("Ruby Cape", 5), rarity: "Ruby" },
    { ...item("Angel Wings", null), rarity: "Diamond" },
    { ...item("Zebra Cape", 90), rarity: "Diamond" },
    { ...item("Mystery Cape", 7), rarity: null },
  ];

  it("keeps one rarity, or all of them", () => {
    expect(names(filterItems(list, { rarity: "Diamond" }))).toEqual(["Zebra Cape", "Angel Wings"]);
    expect(filterItems(list, { rarity: "" })).toHaveLength(4);
  });

  it("sorts by RAP by default (no price last), or by name", () => {
    expect(names(filterItems(list, {}))).toEqual(["Zebra Cape", "Mystery Cape", "Ruby Cape", "Angel Wings"]);
    expect(names(filterItems(list, { sort: "name" }))).toEqual(["Angel Wings", "Mystery Cape", "Ruby Cape", "Zebra Cape"]);
  });

  it("A\u2013Z also applies to search results, over match quality", () => {
    expect(names(filterItems(list, { query: "cape", sort: "name" }))).toEqual(["Mystery Cape", "Ruby Cape", "Zebra Cape"]);
  });
});

describe("filterItems", () => {
  it("finds items by abbreviated word prefixes", () => {
    expect(names(filterItems(items, { query: "olymp wings" }))).toEqual(["Olympus Wings"]);
    expect(names(filterItems(items, { query: "invis" }))).toEqual(["Invisible Sturdy"]);
  });

  it("finds items by alias", () => {
    expect(names(filterItems(items, { query: "Pbjt" }))).toEqual(["PBNJ"]);
  });

  it("ranks exact and prefix matches above word matches", () => {
    // "wings" is a word in both wing items; neither name starts with it, so tie -> higher value first.
    expect(names(filterItems(items, { query: "wings" }))).toEqual(["Olympus Wings", "Gold Wings"]);
    expect(names(filterItems(items, { query: "gold" }))).toEqual(["Gold Wings"]);
  });

  it("filters by category and value range like 'an emote under 9'", () => {
    expect(names(filterItems(items, { category: "emotes", maxValue: 9 }))).toEqual(["PBNJ", "Griddy"]);
    expect(names(filterItems(items, { minValue: 12, maxValue: 17 }))).toEqual(["Invisible Sturdy", "Moon"]);
  });

  it("returns everything sorted by value when there is no query", () => {
    expect(filterItems(items, {}).map((i) => i.value)).toEqual([40, 17, 12, 9, 8, 5]);
  });

  it("returns nothing for a query that matches no word", () => {
    expect(filterItems(items, { query: "xyz" })).toEqual([]);
  });

  it("lists items with no price data last, and leaves them out of value ranges", () => {
    const list = [item("Unpriced", null), ...items];
    expect(names(filterItems(list, {})).at(-1)).toBe("Unpriced");
    expect(names(filterItems(list, { query: "unpr" }))).toEqual(["Unpriced"]);
    expect(names(filterItems(list, { maxValue: 100 }))).not.toContain("Unpriced");
  });
});

describe("filterItems without aliases (name only)", () => {
  // No aliases on purpose: proves prefix, partial-word and typo matching come from the name.
  const plain: ListItem[] = [
    item("Olympus Wings", 40, "wings"),
    item("Invisible Sturdy", 17),
    item("Moon", 12),
    item("Hang", 15),
    item("Griddy", 5),
  ];
  const search = (query: string) => names(filterItems(plain, { query }));

  it.each([
    ["oly", "Olympus Wings"],
    ["olymp", "Olympus Wings"],
    ["OLYMPUS", "Olympus Wings"],
    ["olymp wi", "Olympus Wings"],
    ["wings oly", "Olympus Wings"], // word order doesn't matter
  ])("prefix %s -> %s", (query, expected) => {
    expect(search(query)).toEqual([expected]);
  });

  it.each([
    ["stur", "Invisible Sturdy"], // start of the second word
    ["sturdy", "Invisible Sturdy"],
    ["inv stu", "Invisible Sturdy"],
  ])("partial word %s -> %s", (query, expected) => {
    expect(search(query)).toEqual([expected]);
  });

  it.each([
    ["olympis", "Olympus Wings"], // wrong letter
    ["olimp", "Olympus Wings"], // typo + abbreviation
    ["invsible", "Invisible Sturdy"], // missing letter
    ["sturyd", "Invisible Sturdy"], // swapped letters
    ["griddyy", "Griddy"], // extra letter
    ["olympis wngs", "Olympus Wings"], // typos in two words
  ])("small typo %s -> %s", (query, expected) => {
    expect(search(query)).toEqual([expected]);
  });

  it("does not allow typos in very short words", () => {
    expect(search("mon")).toEqual([]); // 3 letters: too short to guess "moon"
    expect(search("han")).toEqual(["Hang"]); // still fine as a prefix
  });

  it("does not match words that are too different", () => {
    expect(search("olympia wings")).toEqual([]); // 2 edits from "olympus"; 7-letter words allow 1
    expect(search("omega")).toEqual([]);
    expect(search("xyz")).toEqual([]);
  });

  it("hides typo matches when a correctly spelled match exists (DECISIONS.md #26)", () => {
    const list = [item("Moan", 1), item("Moon", 12)];
    // "moan" is exact for Moan and a 1-letter typo for Moon: only Moan is shown.
    expect(names(filterItems(list, { query: "moan" }))).toEqual(["Moan"]);
    // With no proper match, the typo match still shows.
    expect(names(filterItems([item("Moon", 12)], { query: "moan" }))).toEqual(["Moon"]);
  });
});

describe("editDistance", () => {
  it.each([
    ["olympus", "olympus", 0],
    ["olympis", "olympus", 1],
    ["sturyd", "sturdy", 1], // a swap counts as one edit
    ["invsible", "invisible", 1],
    ["kitten", "sitting", 3],
    ["", "abc", 3],
  ])("%s vs %s = %i", (a, b, expected) => {
    expect(editDistance(a, b)).toBe(expected);
  });
});

describe("parseItemCsv (catalog format)", () => {
  const categories = ["emotes", "wings", "hats", "other"];
  const header =
    "name,aliases,category,type,rarity,creator,rap_coins,rap_observed_at,community_value,community_range,community_sources,exist_count,event,obtainable_until,flags";

  it("parses a full row, keeping RAP and community value separate", () => {
    const csv = [
      header,
      "Lava Scene Hair,lava scene|lava|Lava Scene Hair,other,hair,Ruby,Roblox,6660000,2026-12-20,21,20-22,1,,,,rap_lowres",
    ].join("\n");
    expect(parseItemCsv(csv, categories)).toEqual({
      ok: true,
      rows: [
        {
          slug: "lava-scene-hair",
          name: "Lava Scene Hair",
          category: "other",
          itemType: "hair",
          rarity: "Ruby",
          creator: "Roblox",
          rap: 6_660_000,
          rapObservedAt: "2026-12-20",
          approx: true, // rap_lowres
          communityValue: 21,
          communityRange: "20-22",
          communitySources: 1,
          demand: null,
          existCount: null,
          event: null,
          obtainableUntil: null,
          flags: ["rap_lowres"],
          aliases: ["lava scene", "lava"], // the name itself is dropped
        },
      ],
    });
  });

  it("stores unknown RAP as null, never 0, and accepts Custom as a rarity", () => {
    const csv = [header, "Diamond Vest,,other,,Custom,,,,,,0,,,,rap_unknown"].join("\n");
    const result = parseItemCsv(csv, categories);
    expect(result.ok && result.rows[0]).toMatchObject({ rap: null, approx: false, rarity: "Custom" });
  });

  it.each([
    ["rap_floor", true],
    ["rap_tiny", true],
    ["rap_low_for_rarity", true],
    ["rap_high_for_rarity", false],
    ["creator_unsure", false],
  ])("flag %s -> approx %s", (flag, approx) => {
    const result = parseItemCsv([header, `X,,other,,Gold,,500,2026-12-20,,,0,,,,${flag}`].join("\n"), categories);
    expect(result.ok && result.rows[0].approx).toBe(approx);
  });

  it("only keeps confirmed exist counts", () => {
    const csv = [
      header,
      "Merry Christmas Endzone Effect,,other,,Amethyst,,,,,,0,999,Christmas 2026,2026-12-31,serialized",
      "Money Hop Switch,,other,,Diamond,,5340000,2026-12-20,,,0,9999,,,exist_count_unsure",
    ].join("\n");
    const result = parseItemCsv(csv, categories);
    expect(result.ok && result.rows.map((r) => r.existCount)).toEqual([999, null]);
    expect(result.ok && result.rows[0].obtainableUntil).toBe("2026-12-31");
  });

  it("rejects the whole file and reports every bad line", () => {
    const csv = [
      header,
      "Moon,,emotes,,Ruby,,abc,,,,0,,,,",
      "Hang,,boats,,,,,,,,0,,,,",
      "Griddy,,emotes,,Platinum,,,,,,0,,,,",
      "Worm,,emotes,,,,0,,,,0,,,,",
    ].join("\n");
    const result = parseItemCsv(csv, categories);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toHaveLength(4);
      expect(result.errors[0]).toMatch(/Line 2, rap_coins/);
      expect(result.errors[1]).toMatch(/Line 3: unknown category "boats"/);
      expect(result.errors[2]).toMatch(/Line 4, rarity/);
      expect(result.errors[3]).toMatch(/Line 5, rap_coins/); // 0 must be written as blank
    }
  });

  it("rejects an alias shared by two items and duplicate names", () => {
    const csv = [
      "name,category,aliases",
      "Gold Wings,wings,gw",
      "Green Wings,wings,gw",
      "Gold Wings,wings,",
    ].join("\n");
    const result = parseItemCsv(csv, categories);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual([
        'Line 3: "gw" is already used by "Gold Wings".',
        'Line 4: "Gold Wings" appears more than once.',
      ]);
    }
  });

  it("accepts a file with only the required columns", () => {
    const result = parseItemCsv("name,category\nMoon,emotes\n", categories);
    expect(result.ok && result.rows[0]).toMatchObject({ slug: "moon", rap: null, rarity: null, aliases: [] });
  });

  it("rejects an empty file", () => {
    expect(parseItemCsv("name,category\n", categories)).toEqual({
      ok: false,
      errors: ["The file has no data rows."],
    });
  });
});

describe("parseUsageBody", () => {
  it.each([
    ['{"event":"calculator_use"}', "calculator_use"],
    ['{"event":"paste_check"}', "paste_check"],
    ['{"event":"share"}', "share"],
  ])("accepts %s", (body, expected) => {
    expect(parseUsageBody(body)).toEqual({ event: expected });
  });

  it("accepts the matched item slugs of a paste check", () => {
    const body = { event: "paste_check", items: ["moon", "neighborly-hang"] };
    expect(parseUsageBody(JSON.stringify(body))).toEqual(body);
  });

  it.each([
    ["an unknown event", '{"event":"page_view"}'],
    ["extra fields (could carry personal data)", '{"event":"share","user":"bob"}'],
    ["a missing event", "{}"],
    ["invalid JSON", "event=share"],
    ["an empty body", ""],
    ["an oversized body", JSON.stringify({ event: "share", pad: "x".repeat(2000) })],
    ["items on another event", '{"event":"share","items":["moon"]}'],
    ["free text as an item", '{"event":"paste_check","items":["my moon for hang, add me Bob_123"]}'],
    ["too many items", JSON.stringify({ event: "paste_check", items: Array(17).fill("moon") })],
  ])("rejects %s", (_label, body) => {
    expect(parseUsageBody(body)).toBeNull();
  });
});

describe("utcDay", () => {
  it("buckets by UTC date, not local time", () => {
    expect(utcDay(new Date("2026-12-19T23:59:59Z"))).toBe("2026-12-19");
    expect(utcDay(new Date("2026-12-20T00:00:00Z"))).toBe("2026-12-20");
  });
});

describe("NFLU data files", () => {
  const config = gameConfigSchema.parse(
    JSON.parse(readFileSync("data/games/nflu.json", "utf8")),
  );

  it("has hats and accessories categories", () => {
    expect(config.categories).toEqual(expect.arrayContaining(["hats", "accessories"]));
  });

  it("the catalog CSV imports cleanly, with the old sample items mapped onto catalog entries", () => {
    const result = parseItemCsv(readFileSync("data/nflu-items.csv", "utf8"), config.categories);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const owner = (term: string) =>
      result.rows.find((r) => normalize(r.name) === term || r.aliases.includes(term))?.name;
    expect(owner("hang")).toBe("Neighborly Hang");
    expect(owner("grey evil beanie")).toBe("Grey Evil");
    expect(owner("moon")).toBe("Moon");
    expect(owner("griddy")).toBe("Griddy");
    expect(owner("invis sturdy")).toBe("Invisible Sturdy");
    expect(result.rows.find((r) => r.name === "Grey Evil")?.category).toBe("hats");
  });
});

describe("legacyHostRedirects", () => {
  it("is off until the custom domain is configured", () => {
    expect(legacyHostRedirects(undefined)).toEqual([]);
    expect(legacyHostRedirects("")).toEqual([]);
    expect(legacyHostRedirects("not a url")).toEqual([]);
  });

  it("never redirects the old host to itself (no loop)", () => {
    expect(legacyHostRedirects(`https://${LEGACY_HOST}`)).toEqual([]);
  });

  it("sends every path on the old host to the same path on the new domain", () => {
    expect(legacyHostRedirects("https://wflcheck.com/")).toEqual([
      {
        source: "/:path*",
        has: [{ type: "host", value: "nfl-values.vercel.app" }],
        destination: "https://wflcheck.com/:path*",
        permanent: true,
      },
    ]);
  });
});

describe("utcHour", () => {
  it("rounds down to the hour in UTC", () => {
    expect(utcHour(new Date("2026-12-19T23:59:59.999Z"))).toBe("2026-12-19T23:00:00.000Z");
  });
});

describe("pickMostChecked", () => {
  const list = Array.from({ length: 12 }, (_, i) => ({ slug: `item-${i}`, name: `Item ${String(i).padStart(2, "0")}` }));
  const counts = (n: number, count: number) => list.slice(0, n).map((i) => ({ slug: i.slug, count }));

  it("shows the top 8, most checked first", () => {
    const result = pickMostChecked(list.map((i, n) => ({ slug: i.slug, count: 10 + n })), list);
    expect(result).toHaveLength(MOST_CHECKED.show);
    expect(result[0].slug).toBe("item-11");
  });

  it("is empty (section hidden) with too few items or too few checks", () => {
    expect(pickMostChecked([], list)).toEqual([]);
    expect(pickMostChecked(counts(MOST_CHECKED.minItems - 1, 100), list)).toEqual([]);
    expect(pickMostChecked(counts(12, MOST_CHECKED.minChecks - 1), list)).toEqual([]);
    expect(pickMostChecked(counts(MOST_CHECKED.minItems, MOST_CHECKED.minChecks), list)).toHaveLength(MOST_CHECKED.minItems);
  });

  it("skips items that no longer exist", () => {
    expect(pickMostChecked([{ slug: "removed", count: 99 }, ...counts(4, 9)], list).map((i) => i.slug)).not.toContain("removed");
  });
});
