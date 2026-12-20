ALTER TABLE "items" ADD COLUMN "rarity" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "item_type" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "creator" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "community_value" double precision;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "community_range" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "community_sources" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "event" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "obtainable_until" date;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "flags" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "seed_values" ADD COLUMN "approx" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "seed_values" ADD COLUMN "observed_at" date;