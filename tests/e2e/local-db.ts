/**
 * The e2e suite builds and serves the real app, which reads DATABASE_URL, and `.env`
 * points at production. So the suite takes its own variable, E2E_DATABASE_URL, and
 * refuses to start unless it names a database on this machine (a scratch Postgres
 * locally, a service container in CI). It never falls back to DATABASE_URL.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function localDbUrl(): string {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) {
    throw new Error(
      "E2E_DATABASE_URL is not set. Point it at a throwaway local Postgres, e.g. " +
        "postgres://postgres:postgres@localhost:5432/nflu_e2e (see README, Testing).",
    );
  }
  const host = new URL(url).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`E2E_DATABASE_URL must point at localhost, not "${host}". The e2e suite writes to its database.`);
  }
  return url;
}
