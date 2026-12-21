CREATE TABLE "item_usage_counts" (
	"item_id" integer NOT NULL,
	"hour" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "item_usage_counts_item_id_hour_pk" PRIMARY KEY("item_id","hour")
);
--> statement-breakpoint
ALTER TABLE "item_usage_counts" ADD CONSTRAINT "item_usage_counts_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_usage_counts_hour" ON "item_usage_counts" USING btree ("hour");