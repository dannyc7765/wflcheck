/**
 * Creates or updates one games row per file in data/games/*.json.
 * Usage: npm run db:setup
 */
import "dotenv/config";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getDb } from "@/db";
import { games } from "@/db/schema";
import { gameConfigSchema } from "@/lib/game-config";

async function main() {
  const dir = join(process.cwd(), "data", "games");
  const db = getDb();
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const config = gameConfigSchema.parse(JSON.parse(readFileSync(join(dir, file), "utf8")));
    await db
      .insert(games)
      .values({ slug: config.slug, name: config.name, config })
      .onConflictDoUpdate({ target: games.slug, set: { name: config.name, config } });
    console.log(`Game ready: ${config.slug} (${config.name})`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
