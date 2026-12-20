import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";
import { parseItemCsv } from "./item-import";
import { slugify } from "./normalize";
import { buildIndex, parseTrade, tokenize, type ParsedTrade } from "./parser";

// The real 512-item catalog, so these tests break if an alias change breaks a real post.
const categories: string[] = JSON.parse(readFileSync("data/games/nflu.json", "utf8")).categories;
const catalog = parseItemCsv(readFileSync("data/nflu-items.csv", "utf8"), categories);
if (!catalog.ok) throw new Error("catalog CSV failed to parse");
const index = buildIndex(
  catalog.rows.map((r) => ({ slug: r.slug, name: r.name, category: r.category, value: r.rap, aliases: r.aliases })),
);

const parse = (text: string) => parseTrade(text, index);
const side = (p: ParsedTrade, s: "give" | "get") =>
  p.phrases.filter((x) => x.side === s && x.slug).map((x) => (x.qty > 1 ? `${x.qty}x ${x.slug}` : x.slug));

describe("tokenize", () => {
  it("turns separators into + and merges trade lingo", () => {
    expect(tokenize("Grey Evil + void spark, moon")).toEqual(["grey", "evil", "+", "void", "spark", "+", "moon"]);
    expect(tokenize("t/s moon looking for hang")).toEqual(["ts", "moon", "lf", "hang"]);
    expect(tokenize("W/F/L griddy x 2 -> hang")).toEqual(["wfl", "griddy", "x2", "for", "hang"]);
  });
});

describe("parseTrade: the examples from the brief", () => {
  it("trading grey evil + void spark for olymp wings", () => {
    const p = parse("trading grey evil + void spark for olymp wings");
    expect(side(p, "give")).toEqual(["grey-evil", "void-sparkle-trail"]);
    expect(side(p, "get")).toEqual(["olympus-wings"]);
    expect(p.phrases.find((x) => x.text === "void spark")?.kind).toBe("prefix");
  });

  it("W or L smith knicks olympus wings and void delacies for la and flow state", () => {
    const p = parse("W or L smith knicks olympus wings and void delacies for la and flow state");
    expect(side(p, "give")).toEqual(["smith-knicks", "olympus-wings", "void-delicacies"]);
    expect(side(p, "get")).toEqual(["flow-state"]);
    // "la" is unknown slang, not an item: listed back as unmatched, never guessed.
    const la = p.phrases.find((x) => x.text === "la");
    expect(la).toMatchObject({ side: "get", kind: "none", slug: null });
    // "w", "or", "l" are lingo, not items
    expect(p.phrases.filter((x) => x.text !== "la").every((x) => x.kind === "exact")).toBe(true);
  });

  it("zeus thunder is ambiguous: the user must pick", () => {
    const p = parse("zeus thunder for moon");
    const zeus = p.phrases[0];
    expect(zeus.kind).toBe("ambiguous");
    expect(zeus.slug).toBeNull();
    expect(zeus.candidates).toEqual(
      expect.arrayContaining(["zeus-thunderbolt", "zeus-handheld-thunderbolt", "zeus-rainbow-thunderbolt"]),
    );
  });

  it("black messy is ambiguous between two items", () => {
    const p = parse("black messy for hang");
    expect(p.phrases[0].kind).toBe("ambiguous");
    expect(p.phrases[0].candidates).toEqual(expect.arrayContaining(["black-messy-wavy", "messy-style-in-black"]));
  });
});

describe("parseTrade: slang the user confirmed (Dec 2026 catalog update)", () => {
  const only = (text: string) => parse(`${text} for moon`).phrases[0];

  it('"valk" asks which Valkyrie: Sparkle Time and every other Valkyrie item', () => {
    const p = only("valk");
    expect(p.kind).toBe("ambiguous");
    expect(p.candidates).toEqual(expect.arrayContaining(["sparkle-time-valkyrie", "aurora-valkyrie", "toddler-valkyrie", "og-valk", "blackvalk"]));
  });

  it('"gravity beanie" asks, because two gravity beanies exist', () => {
    const p = only("gravity beanie");
    expect(p.kind).toBe("ambiguous");
    expect(p.candidates).toEqual(
      expect.arrayContaining(["borealis-gravity-beanie", "light-blue-y2k-gravity-beanie"]),
    );
  });

  it('"olymp" is Olympus Wings by prefix (an "olymp" alias would split "olymp wings")', () => {
    expect(only("olymp")).toMatchObject({ kind: "prefix", slug: "olympus-wings" });
    expect(only("olymp wings")).toMatchObject({ kind: "prefix", slug: "olympus-wings" });
  });

  it.each([
    ["hyper glow vest", "hyperglow-tactical-vest"],
    ["evil head spin", "evil-head-spin"],
  ])('"%s" is %s', (text, slug) => expect(only(text)).toMatchObject({ kind: "exact", slug }));

  it('there is no item called "LA"', () => {
    expect(index.exact.has("la")).toBe(false);
  });
});

describe("parseTrade: real posts from data/nflu-labeled-trades.csv", () => {
  const [header, ...rows] = parseCsv(readFileSync("data/nflu-labeled-trades.csv", "utf8"));
  const col = (name: string) => header.indexOf(name);
  const toSlugs = (cell: string) => cell.split("|").filter(Boolean).map(slugify).sort();
  // Words the posts use that aren't item names; the notes column explains each one.
  const UNKNOWN_SLANG = ["la"];

  // Row 6 ("What if he adds black valk") is a follow-up that only names the added item.
  const standalone = rows.filter((r) => r[col("id")] !== "6");

  it.each(standalone.map((r) => [r[col("raw_text")], r]))("%s", (raw, r) => {
    const p = parse(raw as string);
    const give = side(p, "give").sort();
    const get = side(p, "get").sort();
    const want = { give: toSlugs((r as string[])[col("give")]), get: toSlugs((r as string[])[col("get")]) };
    // "X for Y" doesn't say whose items are whose unless it says "my"/"his", so accept
    // either orientation here (the UI has a Swap button). Posts with "my" are checked below.
    const same = JSON.stringify({ give, get }) === JSON.stringify(want);
    const swapped = JSON.stringify({ give: get, get: give }) === JSON.stringify(want);
    expect(same || swapped, JSON.stringify({ give, get, want })).toBe(true);
    expect(p.phrases.filter((x) => x.kind === "none" && !UNKNOWN_SLANG.includes(x.text))).toEqual([]);
  });

  it("the follow-up post finds the item and flags the adds", () => {
    const p = parse("What if he adds black valk");
    expect(side(p, "give")).toEqual(["blackvalk"]);
    expect(p.notices.join(" ")).toMatch(/Adds/);
  });

  it('"my X for his Y" puts my items on the give side, even written the other way round', () => {
    expect(side(parse("my hyper glow for his worm and desert rebel vest"), "give")).toEqual(["hyperglow-tactical-vest"]);
    const p = parse("his worm for my hyperglow");
    expect(side(p, "give")).toEqual(["hyperglow-tactical-vest"]);
    expect(side(p, "get")).toEqual(["worm"]);
  });
});

describe("parseTrade: single phrases (pinned so search changes can't move them)", () => {
  it.each([
    ["void delacies", "exact", "void-delicacies"],
    ["olymp wings", "prefix", "olympus-wings"],
    ["void spark", "prefix", "void-sparkle-trail"],
  ])("%s -> %s %s", (text, kind, slug) => {
    expect(parse(text).phrases).toMatchObject([{ kind, slug }]);
  });

  it("zeus thunder stays ambiguous between the four Zeus items", () => {
    expect(parse("zeus thunder").phrases).toMatchObject([
      {
        kind: "ambiguous",
        slug: null,
        candidates: ["zeus-thunderbolt", "zeus-handheld-thunderbolt", "zeus-rainbow-thunderbolt", "frozen-zeus-thunderbolt"],
      },
    ]);
  });

  it('"black" alone is the item called Black; "black messy" asks, it doesn\'t split', () => {
    expect(parse("black for moon").phrases[0]).toMatchObject({ kind: "exact", slug: "black" });
    expect(parse("black messy for moon").phrases[0]).toMatchObject({ text: "black messy", kind: "ambiguous" });
    expect(parse("black super for moon").phrases[0]).toMatchObject({ kind: "prefix", slug: "black-super-beanie" });
  });
});

describe("parseTrade: quantities, lingo and edge cases", () => {
  it("handles 2x / x2 / leading numbers", () => {
    const p = parse("2x griddy + hang for olymp wings");
    expect(side(p, "give")).toEqual(["2x griddy", "neighborly-hang"]);
    expect(side(parse("griddy x2 for moon"), "give")).toEqual(["2x griddy"]);
    expect(side(parse("3 griddy for moon"), "give")).toEqual(["3x griddy"]);
  });

  it("treats a trailing number as a value quote, not a quantity", () => {
    const p = parse("moon 12 for hang 15+");
    expect(side(p, "give")).toEqual(["moon"]);
    expect(side(p, "get")).toEqual(["neighborly-hang"]);
  });

  it('reads "4" as "for" between items, but as a quantity before one', () => {
    const p = parse("griddy x2, moon 12 4 hang");
    expect(side(p, "give")).toEqual(["2x griddy", "moon"]);
    expect(side(p, "get")).toEqual(["neighborly-hang"]);
    expect(side(parse("4 griddy for moon"), "give")).toEqual(["4x griddy"]);
  });

  it("t/s ... lf ... splits the sides", () => {
    const p = parse("t/s grey evil lf olymp wings");
    expect(side(p, "give")).toEqual(["grey-evil"]);
    expect(side(p, "get")).toEqual(["olympus-wings"]);
  });

  it("splits two items with no separator (greedy longest match)", () => {
    expect(side(parse("grey evil void spark for moon"), "give")).toEqual(["grey-evil", "void-sparkle-trail"]);
  });

  it("matches small typos", () => {
    const p = parse("moon for olympis wings");
    expect(p.phrases[1]).toMatchObject({ kind: "typo", slug: "olympus-wings" });
  });

  it('keeps "and" inside item names', () => {
    const p = parse("cookies & cream gloves + half and half football for moon");
    expect(side(p, "give")).toEqual(["cookies-and-cream-gloves", "half-and-half-football"]);
  });

  it("lists unmatched phrases instead of dropping them", () => {
    const p = parse("moon + blorptastic thing for hang");
    const none = p.phrases.filter((x) => x.kind === "none");
    expect(none.map((x) => x.text)).toEqual(["blorptastic"]);
    expect(side(p, "give")).toEqual(["moon"]);
  });

  it('"lf an emote <9" finds no items', () => {
    const p = parse("lf an emote <9");
    expect(p.phrases.filter((x) => x.slug)).toEqual([]);
    expect(p.notices.join(" ")).toMatch(/No items found/);
  });

  it("warns about real money but still parses the items", () => {
    const p = parse("selling moon for 500 robux");
    expect(side(p, "give")).toEqual(["moon"]);
    expect(p.notices[0]).toMatch(/Real-money/);
    expect(parse("moon for $5").notices[0]).toMatch(/Real-money/);
  });

  it("caps quantity at 10", () => {
    expect(side(parse("x50 griddy for moon"), "give")).toEqual(["griddy"]);
  });

  it("ignores filler words around a trade", () => {
    const p = parse("is this a good deal: moon for hang??");
    expect(p.phrases.map((x) => x.slug)).toEqual(["moon", "neighborly-hang"]);
  });
});
