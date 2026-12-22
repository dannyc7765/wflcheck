import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { GameConfig } from "@/lib/game-config";

// Trade reports and computed values arrive in release 2 (M4/M5).
// Serial integer ids: simpler and smaller than UUIDs; public URLs use slugs instead.

export const games = pgTable("games", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  config: jsonb("config").$type<GameConfig>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const items = pgTable(
  "items",
  {
    id: serial("id").primaryKey(),
    gameId: integer("game_id").notNull().references(() => games.id),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    existCount: integer("exist_count"), // null = unknown or unconfirmed (hidden in the UI)
    demand: smallint("demand"), // 1-5, null = unknown
    // From the item catalog (DECISIONS.md #19). All nullable: many items aren't fully known yet.
    rarity: text("rarity"), // Diamond..Bronze, or Custom (its own tier, not ranked)
    itemType: text("item_type"), // "backplate", "animation", ...
    creator: text("creator"), // the public creator credit on the item card
    communityValue: doublePrecision("community_value"), // Discord asking price, limited data
    communityRange: text("community_range"), // as quoted, e.g. "20-22"
    communitySources: smallint("community_sources").notNull().default(0),
    event: text("event"), // e.g. "Christmas 2026"
    obtainableUntil: date("obtainable_until", { mode: "string" }),
    flags: text("flags").array().notNull().default([]), // confidence notes from the catalog
    active: boolean("active").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("items_game_slug").on(t.gameId, t.slug)],
);

export const itemAliases = pgTable(
  "item_aliases",
  {
    id: serial("id").primaryKey(),
    gameId: integer("game_id").notNull().references(() => games.id),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    alias: text("alias").notNull(), // stored normalized (see src/lib/normalize.ts)
  },
  // One alias can never point at two items in the same game.
  (t) => [uniqueIndex("item_aliases_game_alias").on(t.gameId, t.alias)],
);

/**
 * Append-only: every import that changes a value adds a row; the newest row is
 * the current value. Gives an audit trail and a price history.
 * Since DECISIONS.md #18 the value is RAP in coins (the game's average auction
 * sale); it is still the "seed" the release-2 engine blends trade data into.
 */
export const seedValues = pgTable(
  "seed_values",
  {
    id: serial("id").primaryKey(),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    value: doublePrecision("value").notNull(), // RAP in coins
    approx: boolean("approx").notNull().default(false), // low-confidence price
    observedAt: date("observed_at", { mode: "string" }), // when the price was seen in-game
    setAt: timestamp("set_at", { withTimezone: true }).notNull().defaultNow(),
    note: text("note"),
  },
  (t) => [index("seed_values_item_set_at").on(t.itemId, t.setAt)],
);

/**
 * Anonymous usage counters: one row per (game, event, UTC day) holding a count.
 * Vercel Analytics custom events need a paid plan, so we count the few actions we
 * care about here. No IP, user agent or id is stored: there is nothing per-person to store.
 */
export const usageCounts = pgTable(
  "usage_counts",
  {
    gameId: integer("game_id").notNull().references(() => games.id),
    event: text("event").notNull(), // one of USAGE_EVENTS in src/lib/usage-events.ts
    day: date("day", { mode: "string" }).notNull(), // "2026-12-19", UTC
    count: integer("count").notNull().default(0),
  },
  (t) => [uniqueIndex("usage_counts_game_event_day").on(t.gameId, t.event, t.day)],
);

/**
 * How many paste checks each item appeared in, per UTC hour (DECISIONS.md #41): the
 * source of "Most checked today". Hours, not days, so "today" can be the last 24 hours
 * instead of resetting at midnight UTC (early evening in the US, when players are online).
 * Totals only: nothing says who checked, or which items were checked together.
 */
export const itemUsageCounts = pgTable(
  "item_usage_counts",
  {
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    hour: timestamp("hour", { withTimezone: true, mode: "string" }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.hour] }), index("item_usage_counts_hour").on(t.hour)],
);
