import { defineConfig, devices } from "@playwright/test";
import { TEST_PUBLIC_KEY } from "./tests/discord-signer";
import { E2E_ADMIN_TOKEN } from "./tests/e2e/admin-token";
import { localDbUrl } from "./tests/e2e/local-db";

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
const DATABASE_URL = localDbUrl(); // throws unless it is a local database

/**
 * Phone-size checks against a local production build (next build && next start),
 * never the live site: a dev server behaves differently (no static generation,
 * extra dev-only checks), and the live site would mean testing production data.
 * One project, WebKit at 375px: iPhone Safari is where most visitors are.
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "iphone-webkit",
      use: { ...devices["iPhone 13"], viewport: { width: 375, height: 812 } },
    },
  ],
  webServer: {
    command: `npm run e2e:seed && npm run build && npm run start -- -p ${PORT}`,
    url: `${BASE_URL}/nflu`,
    timeout: 300_000,
    reuseExistingServer: false, // always a fresh production build, never a stray dev server
    // Real environment variables win over .env, so these replace the production values.
    env: {
      DATABASE_URL,
      E2E_DATABASE_URL: DATABASE_URL,
      NEXT_PUBLIC_SITE_URL: BASE_URL,
      ADMIN_TOKEN: E2E_ADMIN_TOKEN,
      DISCORD_PUBLIC_KEY: TEST_PUBLIC_KEY,
    },
  },
});
