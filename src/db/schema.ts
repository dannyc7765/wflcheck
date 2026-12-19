import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { GameConfig } from "@/lib/game-config";

// Milestone 1 tables only. Trade reports and computed values arrive in M4/M5.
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
    existCount: integer("exist_count"), // null = unknown
    demand: smallint("demand"), // 1-5, null = unknown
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
 * the current seed. Gives an audit trail ("who changed Moon from 10 to 12, when").
 */
export const seedValues = pgTable(
  "seed_values",
  {
    id: serial("id").primaryKey(),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    value: doublePrecision("value").notNull(),
    setAt: timestamp("set_at", { withTimezone: true }).notNull().defaultNow(),
    note: text("note"),
  },
  (t) => [index("seed_values_item_set_at").on(t.itemId, t.setAt)],
);
