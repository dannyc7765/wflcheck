import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";
import { editDistance } from "./fuzzy";
import { gameConfigSchema } from "./game-config";
import { LEGACY_HOST, legacyHostRedirects } from "./legacy-redirect";
import { parseItemCsv } from "./item-import";
import { normalize, slugify } from "./normalize";
import { filterItems, type ListItem } from "./search";
import { parseUsageBody, utcDay } from "./usage";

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

const item = (name: string, value: number, category = "emotes", aliases: string[] = []): ListItem => ({
  slug: slugify(name),
  name,
  category,
  value,
  demand: null,
  existCount: null,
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

  it("ranks a correctly spelled match above a typo match", () => {
    const list = [item("Moan", 1), item("Moon", 12)];
    // "moan" is exact for Moan and a 1-letter typo for Moon.
    expect(names(filterItems(list, { query: "moan" }))).toEqual(["Moan", "Moon"]);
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

describe("parseItemCsv", () => {
  const categories = ["emotes", "wings"];

  it("parses valid rows with aliases, demand and exist count", () => {
    const csv = [
      "name,category,value,demand,exist_count,aliases",
      "Olympus Wings,Wings,40,5,47,Olymp Wings|olympus|Olympus Wings",
      "Griddy,emotes,5,,,",
    ].join("\n");
    const result = parseItemCsv(csv, categories);
    expect(result).toEqual({
      ok: true,
      rows: [
        {
          slug: "olympus-wings",
          name: "Olympus Wings",
          category: "wings",
          value: 40,
          demand: 5,
          existCount: 47,
          aliases: ["olymp wings", "olympus"], // the name itself is dropped
        },
        { slug: "griddy", name: "Griddy", category: "emotes", value: 5, demand: null, existCount: null, aliases: [] },
      ],
    });
  });

  it("rejects the whole file and reports every bad line", () => {
    const csv = [
      "name,category,value,demand,exist_count,aliases",
      "Moon,emotes,abc,,,",
      "Hang,boats,15,,,",
      "Griddy,emotes,5,9,,",
    ].join("\n");
    const result = parseItemCsv(csv, categories);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toHaveLength(3);
      expect(result.errors[0]).toMatch(/Line 2, value/);
      expect(result.errors[1]).toMatch(/Line 3: unknown category "boats"/);
      expect(result.errors[2]).toMatch(/Line 4, demand/);
    }
  });

  it("rejects an alias shared by two items and duplicate names", () => {
    const csv = [
      "name,category,value,demand,exist_count,aliases",
      "Gold Wings,wings,8,,,gw",
      "Green Wings,wings,3,,,gw",
      "Gold Wings,wings,9,,,",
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

  it("accepts a file without the optional columns", () => {
    const result = parseItemCsv("name,category,value\nMoon,emotes,12\n", categories);
    expect(result).toEqual({
      ok: true,
      rows: [{ slug: "moon", name: "Moon", category: "emotes", value: 12, demand: null, existCount: null, aliases: [] }],
    });
  });

  it("gives readable messages for bad numbers", () => {
    const result = parseItemCsv("name,category,value,demand\nMoon,emotes,x,9\n", categories);
    expect(result).toEqual({
      ok: false,
      errors: ["Line 2, value: must be a number", "Line 2, demand: must be a whole number from 1 to 5"],
    });
  });

  it("rejects an empty file", () => {
    expect(parseItemCsv("name,category,value\n", categories)).toEqual({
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
    expect(parseUsageBody(body)).toBe(expected);
  });

  it.each([
    ["an unknown event", '{"event":"page_view"}'],
    ["extra fields (could carry personal data)", '{"event":"share","user":"bob"}'],
    ["a missing event", "{}"],
    ["invalid JSON", "event=share"],
    ["an empty body", ""],
    ["an oversized body", JSON.stringify({ event: "share", pad: "x".repeat(300) })],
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

  it("sample CSV is valid against the config, with Grey Evil Beanie under hats", () => {
    const result = parseItemCsv(readFileSync("data/nflu-items.sample.csv", "utf8"), config.categories);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rows.find((r) => r.name === "Grey Evil Beanie")?.category).toBe("hats");
    }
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
