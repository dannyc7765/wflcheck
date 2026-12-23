import { readdirSync } from "node:fs";
import { expect, it, vi } from "vitest";

vi.mock("@/db/queries", () => ({
  getGames: async () => [{ slug: "nflu" }],
  getGameItems: async () => [
    { slug: "moon", observedAt: "2026-12-20" },
    { slug: "griddy", observedAt: null },
  ],
}));

/** Pages that must not be in the sitemap, and why. */
const LEFT_OUT = new Set([
  "/[game]/check", // same page as the homepage: canonical is /
  "/[game]/t/[give]/[get]", // shared trades: noindex
  "/admin", // noindex
  "/admin/stats", // noindex
]);

it("the sitemap lists every public page, once", async () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://x.test");
  const { default: sitemap } = await import("./sitemap");
  const urls = (await sitemap()).map((e) => e.url);

  // Every page.tsx under src/app is either listed or left out on purpose.
  const routes = readdirSync("src/app", { recursive: true, encoding: "utf8" })
    .map((f) => f.replaceAll("\\", "/"))
    .filter((f) => /(^|\/)page\.tsx$/.test(f))
    .map((f) => `/${f.replace(/\/?page\.tsx$/, "")}`);
  expect(routes.length).toBeGreaterThan(8);
  const expected = routes
    .filter((r) => !LEFT_OUT.has(r))
    .flatMap((r) => (r.includes("[slug]") ? ["moon", "griddy"].map((s) => r.replace("[slug]", s)) : [r]))
    .map((r) => `https://x.test${r === "/" ? "" : r.replace("[game]", "nflu")}`);

  expect([...urls].sort()).toEqual(expected.sort());
  vi.unstubAllEnvs();
});
