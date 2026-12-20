/**
 * Builds the research item catalog from hand-transcribed observations.
 *
 * Inputs (all username-free CSVs in data/):
 * - RAP observations: one row per item card seen in a screenshot.
 * - Item metadata: event, type, aliases, exist counts the cards don't show.
 * - Community quotes: Discord asking prices, one row per quote (reposts included).
 *
 * Two value scales are kept side by side and never mixed:
 * RAP ("recent average price" in coins, from the game) and community value
 * (the Discord "Lava Scene 20-22" scale). See DECISIONS.md #17.
 */

export const RARITIES = ["Diamond", "Amethyst", "Ruby", "Gold", "Silver", "Bronze", "Custom"] as const;

/**
 * "C$ 252K" -> 252000, "1.82M" -> 1820000, "94,199" -> 94199.
 * 0 means "no recorded sales" in-game, so it becomes null (unknown), never 0.
 * Returns undefined for text that isn't a price, so callers can flag it.
 */
export function parseRap(raw: string): number | null | undefined {
  const s = raw.replace(/C\$/i, "").replace(/,/g, "").trim().toUpperCase();
  if (s === "") return null;
  const m = /^(\d+(?:\.\d+)?)([KM]?)$/.exec(s);
  if (!m) return undefined;
  const mult = m[2] === "M" ? 1_000_000 : m[2] === "K" ? 1_000 : 1;
  const n = Math.round(Number(m[1]) * mult);
  return n === 0 ? null : n;
}

/** Automatic confidence flags for a RAP value (hand flags come from the CSV). */
export function rapFlags(rap: number | null): string[] {
  if (rap === null) return ["rap_unknown"];
  if (rap === 500) return ["rap_floor"]; // the game seems to floor some sales at 500
  if (rap < 500) return ["rap_tiny"];
  return [];
}

export type RapObservation = {
  name: string;
  rarity: string;
  creator: string;
  rap: number | null;
  source: string; // snapshot id, e.g. "inv-B"; same id = same moment in time
  observedAt: string; // ISO date
  flags: string[]; // e.g. lowres, creator_unsure
};

export type RapSummary = {
  rap: number | null;
  observedAt: string | null;
  observations: number; // after removing duplicates within one snapshot
  valuesSeen: number[]; // distinct known values, for the RAP history column
  lowres: boolean; // the chosen value only exists in a low-resolution source
};

/**
 * Picks one RAP from many observations of the same item.
 * 1. The same snapshot showing the same card twice is one observation (a repost).
 * 2. Unknown (null) observations never outvote a real price.
 * 3. The most common value wins; ties go to the latest date, then to a
 *    sharp source over a low-resolution one, then to the later row.
 */
export function summarizeRap(obs: RapObservation[]): RapSummary {
  const seen = new Set<string>();
  const unique = obs.filter((o) => {
    const key = `${o.source}|${o.rap}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const known = unique.filter((o) => o.rap !== null);
  if (known.length === 0) {
    return { rap: null, observedAt: null, observations: unique.length, valuesSeen: [], lowres: false };
  }

  type Group = { rap: number; count: number; latest: string; sharp: boolean; lastIndex: number };
  const groups = new Map<number, Group>();
  known.forEach((o, i) => {
    const rap = o.rap as number;
    const g = groups.get(rap) ?? { rap, count: 0, latest: "", sharp: false, lastIndex: -1 };
    g.count++;
    if (o.observedAt > g.latest) g.latest = o.observedAt;
    if (!o.flags.includes("lowres")) g.sharp = true;
    g.lastIndex = i;
    groups.set(rap, g);
  });

  const best = [...groups.values()].sort(
    (a, b) =>
      b.count - a.count ||
      b.latest.localeCompare(a.latest) ||
      Number(b.sharp) - Number(a.sharp) ||
      b.lastIndex - a.lastIndex,
  )[0];

  return {
    rap: best.rap,
    observedAt: best.latest,
    observations: unique.length,
    valuesSeen: [...groups.keys()].sort((a, b) => a - b),
    lowres: !best.sharp,
  };
}

export type CommunityQuote = {
  item: string; // canonical name it was matched to
  asWritten: string;
  low: number;
  high: number;
  kind: "asking" | "lf"; // lf = what the poster wants to receive for it
  poster: string; // anonymous label ("poster-1"), never a username
  order: number; // position in the source, later = newer
};

export type CommunitySummary = {
  value: number; // midpoint of the latest quote's range
  range: string; // "20-22" or "6"
  sources: number; // distinct posters
  quotes: number; // after removing reposts
};

/**
 * Collapses community quotes for one item.
 * A repost (same poster, same range) counts once. Each poster's latest quote
 * is their current price; the item's value is the median of those, so one
 * loud poster can't outweigh several quiet ones.
 */
export function summarizeCommunity(quotes: CommunityQuote[]): CommunitySummary | null {
  if (quotes.length === 0) return null;
  const distinct = new Set(quotes.map((q) => `${q.poster}|${q.low}|${q.high}`));
  const latestByPoster = new Map<string, CommunityQuote>();
  for (const q of quotes) {
    const prev = latestByPoster.get(q.poster);
    if (!prev || q.order > prev.order) latestByPoster.set(q.poster, q);
  }
  const current = [...latestByPoster.values()].sort((a, b) => mid(a) - mid(b));
  const middle = current[Math.floor((current.length - 1) / 2)];
  return {
    value: median(current.map(mid)),
    range: middle.low === middle.high ? `${middle.low}` : `${middle.low}-${middle.high}`,
    sources: latestByPoster.size,
    quotes: distinct.size,
  };
}

const mid = (q: CommunityQuote) => (q.low + q.high) / 2;

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * How many RAP coins one community-value unit is worth, from items that have
 * both. Median of per-item ratios: robust to one odd item, and the honest
 * choice with this few points. Returns null with no overlap.
 */
export function fitScaleRatio(pairs: { rap: number; community: number }[]) {
  const ratios = pairs.filter((p) => p.community > 0).map((p) => p.rap / p.community);
  if (ratios.length === 0) return null;
  return { coinsPerUnit: median(ratios), min: Math.min(...ratios), max: Math.max(...ratios), n: ratios.length };
}

/**
 * Item type from words in the official name ("Kill Joy Backplate" -> backplate).
 * Only words the game itself put in the name; anything else stays null and is
 * flagged, rather than guessed from the picture. First match wins, so the
 * more specific phrases come first.
 */
const TYPE_RULES: [RegExp, string][] = [
  [/\bendzone effect\b/, "endzone effect"],
  [/\bemoji\b/, "emoji"],
  [/\bbackplate\b/, "backplate"],
  [/\btrail\b/, "football trail"],
  [/\bfootball\b/, "football"],
  [/\b(cleats|strikers)\b/, "cleats"],
  [/\bgloves\b/, "gloves"],
  [/\bvisor\b/, "visor"],
  [/\bgoggles\b/, "goggles"],
  [/\b(shades|eyewear|glasses)\b/, "glasses"],
  [/\b(mouthpiece|mouthguard|mouth protector)\b/, "mouthpiece"],
  [/\bheadphones\b/, "headphones"],
  [/\bmask\b/, "mask"],
  [/\b(socks?)\b/, "socks"],
  [/\b(low top|low cut|mid cut|high cut)\b/, ""], // footwear or socks: can't tell from the name
  [/\b(hair|dreads|dreadlocks|locs|mullet|undercut|buzz cut)\b/, "hair"],
  [/\b(beard|goatee|mustache|sideburns|stubble|neckbeard)\b/, "facial hair"],
  [/\b(hat|cap|beanie|fedora|toque|ushanka|durag|fitted|59fifty)\b/, "hat"],
  [/\b(scarf|keffiyeh)\b/, "scarf"],
  [/\b(chain|necklace|lanyard)\b/, "neck"],
  [/\b(bracelet|watch|wristband|arm brace|leg brace|leg band)\b/, "band"],
  [/\b(bag|backpack|satchel)\b/, "bag"],
  [/\bsleeve\b/, "sleeve"],
  [/\b(pants|bottoms?|trunks|sweatpants|pijamas)\b/, "pants"],
  [/\b(shirt|tshirt|tee|hoodie|jersey|top|jacket|vest)\b/, "top"],
  [/\b(dance|pose)\b/, "animation"],
  [/\b(skateboard|surfboard|board)\b/, "board"],
  [/\bwings\b/, "wings"],
  [/\bcape\b/, "cape"],
  [/\btowel\b/, "towel"],
];

export function inferType(name: string): string | null {
  const n = name.toLowerCase();
  for (const [re, type] of TYPE_RULES) if (re.test(n)) return type || null;
  return null;
}

/** Maps an item type onto the site's category list in data/games/nflu.json. */
const CATEGORY_BY_TYPE: Record<string, string> = {
  hair: "hair",
  "facial hair": "hair",
  hat: "hats",
  "football trail": "trails",
  cleats: "cleats",
  pants: "pants",
  visor: "visors",
  goggles: "goggles",
  animation: "emotes",
  emoji: "emotes",
  wings: "wings",
  cape: "capes",
};

export function categoryFor(type: string | null): string {
  if (!type) return "other";
  return CATEGORY_BY_TYPE[type] ?? "accessories";
}

export type ItemMeta = {
  name: string;
  type: string | null; // confirmed type (detail panel, store pack); beats inferType
  rarity: string | null; // for items seen without a RAP card (store, Discord)
  creator: string | null;
  aliases: string[];
  event: string | null;
  obtainableUntil: string | null;
  dropRate: string | null;
  existCount: number | null;
  flags: string[];
};

export type CatalogRow = {
  name: string;
  aliases: string;
  category: string;
  type: string;
  rarity: string;
  creator: string;
  rap_coins: number | null;
  rap_observed_at: string;
  rap_observations: number;
  rap_values_seen: string;
  community_value: number | null;
  community_range: string;
  community_sources: number;
  exist_count: number | null;
  sources: string;
  event: string;
  obtainable_until: string;
  drop_rate: string;
  flags: string;
};

/**
 * Merges the three inputs into one row per item, keyed by exact name.
 * Rarity and creator come from the latest sharp card, since a later
 * screenshot beats an earlier blurry one.
 */
export function buildCatalog(
  observations: RapObservation[],
  meta: ItemMeta[],
  quotes: CommunityQuote[],
): CatalogRow[] {
  const names = new Set<string>([
    ...observations.map((o) => o.name),
    ...meta.map((m) => m.name),
    ...quotes.map((q) => q.item),
  ]);
  const metaByName = new Map(meta.map((m) => [m.name, m]));

  const rows: CatalogRow[] = [];
  for (const name of names) {
    const obs = observations.filter((o) => o.name === name);
    const m = metaByName.get(name);
    const rap = summarizeRap(obs);
    const community = summarizeCommunity(quotes.filter((q) => q.item === name));

    // Sharp cards first; trade-window cards have no creator, so take the first that does.
    const sharpFirst = [...obs].sort(
      (a, b) => Number(a.flags.includes("lowres")) - Number(b.flags.includes("lowres")),
    );
    const rarity = sharpFirst.find((o) => o.rarity)?.rarity ?? m?.rarity ?? "";
    const creator = sharpFirst.find((o) => o.creator)?.creator ?? m?.creator ?? "";
    const typeFromName = inferType(name);
    const type = m?.type ?? typeFromName;

    const flags = new Set<string>([...(m?.flags ?? []), ...obs.flatMap((o) => o.flags)]);
    flags.delete("lowres");
    if (rap.lowres) flags.add("rap_lowres");
    for (const f of rapFlags(rap.rap)) flags.add(f);
    if (!type) flags.add("type_unknown");
    else if (!m?.type) flags.add("type_from_name");
    if (rap.valuesSeen.length > 1) flags.add("rap_conflict");
    if (new Set(obs.map((o) => o.rarity).filter(Boolean)).size > 1) flags.add("rarity_conflict");
    if (obs.length === 0 && !m?.rarity) flags.add("rarity_unknown");

    rows.push({
      name,
      aliases: (m?.aliases ?? []).join("|"),
      category: categoryFor(type),
      type: type ?? "",
      rarity,
      creator,
      rap_coins: rap.rap,
      rap_observed_at: rap.observedAt ?? "",
      rap_observations: rap.observations,
      rap_values_seen: rap.valuesSeen.join("|"),
      community_value: community?.value ?? null,
      community_range: community?.range ?? "",
      community_sources: community?.sources ?? 0,
      exist_count: m?.existCount ?? null,
      sources: [...new Set([...obs.map((o) => o.source), ...(community ? ["discord"] : [])])].join("|"),
      event: m?.event ?? "",
      obtainable_until: m?.obtainableUntil ?? "",
      drop_rate: m?.dropRate ?? "",
      flags: [...flags].sort().join("|"),
    });
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

/** Writes rows as RFC 4180 CSV (quotes only where needed). */
export function toCsv<T extends Record<string, unknown>>(rows: T[], columns: (keyof T)[]): string {
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))].join("\n") + "\n";
}
