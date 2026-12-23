import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseItemCsv } from "./item-import";
import { filterItems, type ListItem } from "./search";
import { APPROX_NOTE } from "./site";

// The real catalog (data/nflu-items.csv, the file imported into the live site).
const categories: string[] = JSON.parse(readFileSync("data/games/nflu.json", "utf8")).categories;
const catalog = parseItemCsv(readFileSync("data/nflu-items.csv", "utf8"), categories);
if (!catalog.ok) throw new Error("catalog CSV failed to parse");
const items: ListItem[] = catalog.rows.map((r) => ({
  slug: r.slug,
  name: r.name,
  category: r.category,
  value: r.rap,
  approx: r.approx,
  rarity: r.rarity,
  aliases: r.aliases,
}));
const names = (query: string) => filterItems(items, { query }).map((i) => i.name);

describe("search on the real catalog: typo matches only when nothing matches properly", () => {
  it('"hang" lists Neighborly Hang and real prefix matches, not typo look-alikes', () => {
    const result = names("hang");
    expect(result[0]).toBe("Neighborly Hang");
    expect(result).toContain("Ice Cube Hanging Mouthguard"); // "hang" starts "hanging": a real match
    expect(result).not.toContain("Zeus Handheld Thunderbolt"); // "hang" ~ "hand": typo only
    expect(result.some((n) => n.startsWith("Vanguard"))).toBe(false); // "hang" ~ "vang": typo only
  });

  it("still finds items by typo when there is no proper match", () => {
    expect(names("invsible")).toEqual(expect.arrayContaining(["Invisible Sturdy", "Invisible Football"]));
    expect(names("olympis wings")).toEqual(["Olympus Wings"]);
  });

  it("keeps every prefix match for an ambiguous word", () => {
    expect(names("zeus")).toEqual(
      expect.arrayContaining(["Zeus Handheld Thunderbolt", "Zeus' Thunderbolt", "Zeus Rainbow Thunderbolt"]),
    );
  });
});

describe("common misspellings and nicknames on the real catalog", () => {
  it.each([
    // spaces in the wrong place
    ["olympuswings", "Olympus Wings"],
    ["greyevil", "Grey Evil"],
    ["neighborlyhang", "Neighborly Hang"],
    ["smithnicks", "Smith Knicks"],
    ["lavascene", "Lava Scene Hair"],
    ["moneyhop", "Money Hop Switch"],
    ["birdistheword", "Bird Is The Word"],
    ["skate board", "Don't Care Skateboard"],
    ["neck beard", "Black Neckbeard"],
    ["goodnight", "Good Night"],
    // spelling
    ["nieghborly hang", "Neighborly Hang"],
    ["neighbourly hang", "Neighborly Hang"],
    ["olypmus", "Olympus Wings"],
    ["void delicasies", "Void Delicacies"],
    ["griddie", "Griddy"],
    ["duck floatie", "Duck Floaty"],
    ["musles", "Muscles"],
    ["gray evil", "Grey Evil"],
    // nicknames and short forms
    ["pb&j", "PBNJ"],
    ["pb and j", "PBNJ"],
    ["pbj", "PBNJ"],
    ["hang", "Neighborly Hang"],
    ["lava", "Lava Scene Hair"],
    ["goopie", "Chaser Goopie"],
    ["ttl", "Take The L"],
    ["og valkyrie", "OG Valk"],
    ["black valkyrie", "Blackvalk"],
  ])('"%s" finds %s first', (query, name) => expect(names(query)[0]).toBe(name));

  it("xmas and Christmas, gray and grey, valk and valkyrie are the same word", () => {
    expect(names("xmas hat")).toEqual(expect.arrayContaining(["Christmas Tree Hat", "Merry Christmas Tree Hat"]));
    expect(names("christmas backplate")).toContain("Xmas Graffiti Backplate");
    expect(names("gray").sort()).toEqual(names("grey").sort());
    expect(names("valkyrie").sort()).toEqual(names("valk").sort());
  });

  it("the & in a name can be typed as and", () => {
    expect(names("blue and red viper")).toEqual(["Blue & Red Viper"]);
  });

  it("still finds nothing for words that aren't items", () => {
    for (const q of ["asdfgh", "robux", "free items"]) expect(names(q)).toEqual([]);
  });
});

describe('"approx." wording', () => {
  it("is one sentence", () => {
    expect(APPROX_NOTE).toMatch(/^[A-Z].*\.$/);
    expect(APPROX_NOTE.slice(0, -1)).not.toMatch(/[.!?]\s+[A-Z]/); // no second sentence
  });

  it("is defined once: no other hand-written explanation of approximate prices in the UI", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith(".tsx")) files.push(p);
      }
    };
    walk("src");
    const offenders = files.filter((f) => /Approximate:|blurry screenshot|low-resolution screenshot|less sure of/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
