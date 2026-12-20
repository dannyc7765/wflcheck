/**
 * Builds data/nflu-items.csv and data/nflu-catalog-report.md from the
 * hand-transcribed, username-free inputs in data/. Reads files only: never
 * touches a database. Run: npx tsx scripts/build-catalog.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { csvToRecords } from "../src/lib/csv";
import {
  buildCatalog,
  fitScaleRatio,
  noPriceMarkerFlag,
  parseRap,
  toCsv,
  type CatalogRow,
  type CommunityQuote,
  type ItemMeta,
  type RapObservation,
} from "../src/lib/catalog";

const read = (file: string) => csvToRecords(readFileSync(`data/${file}`, "utf8"));
const list = (s: string) => (s ? s.split("|").map((x) => x.trim()).filter(Boolean) : []);
const orNull = (s: string) => (s === "" ? null : s);

function main() {
  const problems: string[] = [];

  const observations: RapObservation[] = read("nflu-rap-observations.csv").map((r, i) => {
    const rap = parseRap(r.rap);
    if (rap === undefined) problems.push(`observations line ${i + 2}: unreadable RAP "${r.rap}"`);
    const marker = noPriceMarkerFlag(r.rap);
    return {
      name: r.name,
      rarity: r.rarity,
      creator: r.creator,
      rap: rap ?? null,
      source: r.source,
      observedAt: r.observed_at,
      flags: [...list(r.flags), ...(marker ? [marker] : [])],
    };
  });

  const meta: ItemMeta[] = read("nflu-item-meta.csv").map((r) => ({
    name: r.name,
    type: orNull(r.type),
    rarity: orNull(r.rarity),
    creator: orNull(r.creator),
    aliases: list(r.aliases),
    event: orNull(r.event),
    obtainableUntil: orNull(r.obtainable_until),
    dropRate: orNull(r.drop_rate),
    existCount: r.exist_count ? Number(r.exist_count) : null,
    flags: list(r.flags),
  }));
  // The meta file may list an item more than once (event row + alias row): merge them.
  const metaByName = new Map<string, ItemMeta>();
  for (const m of meta) {
    const prev = metaByName.get(m.name);
    metaByName.set(
      m.name,
      prev
        ? {
            name: m.name,
            type: prev.type ?? m.type,
            rarity: prev.rarity ?? m.rarity,
            creator: prev.creator ?? m.creator,
            aliases: [...prev.aliases, ...m.aliases],
            event: prev.event ?? m.event,
            obtainableUntil: prev.obtainableUntil ?? m.obtainableUntil,
            dropRate: prev.dropRate ?? m.dropRate,
            existCount: prev.existCount ?? m.existCount,
            flags: [...prev.flags, ...m.flags],
          }
        : m,
    );
  }

  const quotes: CommunityQuote[] = read("nflu-community-quotes.csv").map((r) => ({
    item: r.item,
    asWritten: r.as_written,
    low: Number(r.low),
    high: Number(r.high),
    kind: r.kind === "lf" ? "lf" : "asking",
    poster: r.poster,
    order: Number(r.order),
  }));

  const rows = buildCatalog(observations, [...metaByName.values()], quotes);

  // Every name in a labeled trade must exist in the catalog, or the test case is useless.
  for (const t of read("nflu-labeled-trades.csv")) {
    for (const name of [...list(t.give), ...list(t.get)]) {
      if (!rows.some((r) => r.name === name)) problems.push(`labeled trade ${t.id}: "${name}" is not in the catalog`);
    }
  }
  // No alias may point at two items (same rule the site's importer enforces).
  const aliasOwner = new Map<string, string>();
  for (const r of rows) {
    for (const a of [r.name.toLowerCase(), ...list(r.aliases)]) {
      const owner = aliasOwner.get(a);
      if (owner && owner !== r.name) problems.push(`alias "${a}" used by "${owner}" and "${r.name}"`);
      aliasOwner.set(a, r.name);
    }
  }
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }

  const columns: (keyof CatalogRow)[] = [
    "name", "aliases", "category", "type", "rarity", "creator",
    "rap_coins", "rap_observed_at", "rap_observations", "rap_values_seen",
    "community_value", "community_range", "community_sources",
    "exist_count", "sources", "event", "obtainable_until", "drop_rate", "flags",
  ];
  writeFileSync("data/nflu-items.csv", toCsv(rows, columns));
  writeFileSync("data/nflu-catalog-report.md", report(rows));
  console.log(`Wrote data/nflu-items.csv (${rows.length} items) and data/nflu-catalog-report.md`);
}

function report(rows: CatalogRow[]): string {
  const withRap = rows.filter((r) => r.rap_coins !== null);
  const withCommunity = rows.filter((r) => r.community_value !== null);
  const both = rows.filter((r) => r.rap_coins !== null && r.community_value !== null);
  const fit = fitScaleRatio(both.map((r) => ({ rap: r.rap_coins as number, community: r.community_value as number })));
  const fmt = (n: number) => n.toLocaleString("en-US");
  // Flags that mean "a human should check this", as opposed to routine notes
  // like rap_unknown (event items with no sales yet) or type_from_name.
  const REVIEW = new Set([
    "name_unsure", "name_partial", "name_unverified", "creator_unsure", "rarity_unsure",
    "rarity_conflict", "merge_unsure", "rap_floor", "rap_tiny", "rap_low_for_rarity",
    "rap_high_for_rarity", "rap_conflict", "exist_count_unsure", "variant_unverified", "quicksell_only",
  ]);
  const flagged = rows.filter((r) => r.flags.split("|").some((f) => REVIEW.has(f)));

  const flagCounts = new Map<string, number>();
  for (const r of rows) for (const f of r.flags.split("|").filter(Boolean)) flagCounts.set(f, (flagCounts.get(f) ?? 0) + 1);

  const table = (rs: CatalogRow[], value: (r: CatalogRow) => string) =>
    ["| # | Item | Rarity | Value | Flags |", "|---|---|---|---|---|",
      ...rs.map((r, i) => `| ${i + 1} | ${r.name} | ${r.rarity} | ${value(r)} | ${r.flags.replace(/\|/g, ", ")} |`)].join("\n");

  return `# NFLU catalog build report

Generated by \`scripts/build-catalog.ts\` from the transcribed CSVs in \`data/\`.

## Totals
- Items: ${rows.length}
- With RAP: ${withRap.length}
- With community value: ${withCommunity.length}
- With both: ${both.length}
- Needing review (name/creator/rarity/merge/RAP-confidence flags): ${flagged.length}

## Needing review
${flagged.map((r) => `- ${r.name}: ${r.flags.split("|").filter((f) => REVIEW.has(f)).join(", ")}`).join("\n")}

## RAP vs community scale
${fit ? `- Median: **${fmt(Math.round(fit.coinsPerUnit))} coins per community unit** (n=${fit.n}; range ${fmt(Math.round(fit.min))} to ${fmt(Math.round(fit.max))}).
- Low confidence: one poster, ${fit.n} items, and the per-item ratios differ by ${(fit.max / fit.min).toFixed(1)}x.

| Item | RAP | Community | Coins per unit |
|---|---|---|---|
${both.map((r) => `| ${r.name} | ${fmt(r.rap_coins as number)} | ${r.community_range} | ${fmt(Math.round((r.rap_coins as number) / (r.community_value as number)))} |`).join("\n")}` : "- No overlap."}

## Flag counts
${[...flagCounts].sort((a, b) => b[1] - a[1]).map(([f, n]) => `- ${f}: ${n}`).join("\n")}

## Top 20 by RAP
${table([...withRap].sort((a, b) => (b.rap_coins as number) - (a.rap_coins as number)).slice(0, 20), (r) => fmt(r.rap_coins as number))}

## Top 20 by community value (all that exist)
${table([...withCommunity].sort((a, b) => (b.community_value as number) - (a.community_value as number)).slice(0, 20), (r) => `${r.community_range} (${r.community_sources} source)`)}
`;
}

main();
