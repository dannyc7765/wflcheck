import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Why postgres.js instead of Neon's HTTP driver: it speaks normal Postgres, so the
 * same code runs against Neon in production and a local Postgres in development.
 * Reads are cached, so the extra TCP connection cost on a cold function is rare.
 *
 * max: 1  -> each serverless function instance holds one connection.
 * prepare: false -> required by Neon's pooled (PgBouncer) connection string.
 */
function createDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
  }
  return drizzle(postgres(url, { max: 1, prepare: false }), { schema });
}

type Db = ReturnType<typeof createDb>;

// Reuse one client across hot reloads in dev instead of leaking connections.
const globalForDb = globalThis as unknown as { db?: Db };

export function getDb(): Db {
  globalForDb.db ??= createDb();
  return globalForDb.db;
}
