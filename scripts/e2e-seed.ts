/**
 * Prepares the throwaway e2e database from files in the repo: runs the migrations,
 * creates the games from data/games/*.json, and imports data/nflu-items.csv.
 * Uses the same scripts as production setup, so the e2e run tests the real data path.
 * Safe to run again: every step is an upsert or a no-op.
 *
 * Usage: E2E_DATABASE_URL=postgres://...@localhost/... npm run e2e:seed
 * (Playwright runs it before building the app; see playwright.config.ts.)
 */
import { execSync } from "node:child_process";
import { localDbUrl } from "../tests/e2e/local-db";

const env = { ...process.env, DATABASE_URL: localDbUrl() };
for (const cmd of [
  "npx drizzle-kit migrate",
  "npx tsx scripts/setup-games.ts",
  "npx tsx scripts/import-items.ts nflu data/nflu-items.csv",
]) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: "inherit", env });
}
