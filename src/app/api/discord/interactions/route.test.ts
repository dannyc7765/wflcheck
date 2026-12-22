import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { payload, signedHeaders, TEST_PUBLIC_KEY } from "../../../../../tests/discord-signer";

const db = vi.hoisted(() => ({ getGames: vi.fn(), getListItems: vi.fn(), incrementUsage: vi.fn() }));
vi.mock("@/db/queries", () => ({ getGames: db.getGames, getListItems: db.getListItems }));
vi.mock("@/db/usage", () => ({ incrementUsage: db.incrementUsage }));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => fn() }));

import { POST } from "./route";

const item = (slug: string, name: string, value: number) => ({ slug, name, value, category: "emotes", approx: false, rarity: "Ruby", aliases: [] });
const post = (body: string, headers = signedHeaders(body)) => POST(new Request("https://example.com", { method: "POST", body, headers }));

beforeEach(() => {
  vi.stubEnv("DISCORD_PUBLIC_KEY", TEST_PUBLIC_KEY);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.com");
  db.getGames.mockResolvedValue([{ slug: "nflu" }]);
  db.getListItems.mockResolvedValue([item("grey-evil", "Grey Evil", 100), item("neighborly-hang", "Neighborly Hang", 150)]);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it.each(["", "not-a-key"])("503 when the key is %j, without touching the database", async (key) => {
  vi.stubEnv("DISCORD_PUBLIC_KEY", key);
  expect((await post(payload("ping"))).status).toBe(503);
  expect(db.getGames).not.toHaveBeenCalled();
});

it("401 for a bad or missing signature, and nothing is counted", async () => {
  const body = payload("wfl");
  const forged = { ...signedHeaders(body), "X-Signature-Ed25519": "0".repeat(128) };
  expect((await post(body, forged)).status).toBe(401);
  expect((await post(body, { "Content-Type": "application/json" })).status).toBe(401);
  expect((await post(body, signedHeaders(payload("value")))).status).toBe(401);
  expect(db.incrementUsage).not.toHaveBeenCalled();
});

it("answers Discord's ping", async () => {
  const res = await post(payload("ping"));
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ type: 1 });
});

it("/wfl replies with the verdict and counts one discord_wfl", async () => {
  const res = await post(payload("wfl"));
  const { type, data } = await res.json();
  expect(type).toBe(4);
  expect(data.content).toBe(
    "W/F/L check: WIN (+50%)\nGive: Grey Evil (C$ 100)\nGet: Neighborly Hang (C$ 150)\nhttps://example.com/nflu/t/grey-evil/neighborly-hang",
  );
  expect(db.incrementUsage).toHaveBeenCalledExactlyOnceWith("nflu", "discord_wfl", expect.stringMatching(/^\d{4}-\d\d-\d\d$/));
});

it("a failed count doesn't break the reply", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.incrementUsage.mockRejectedValue(new Error("database down"));
  expect((await post(payload("wfl"))).status).toBe(200);
});

it.each(["{}", '{"type":2,"data":{"name":"toString"}}', '{"type":2,"data":{"name":"nope"}}'])("400 for signed junk: %s", async (body) => {
  expect((await post(body)).status).toBe(400);
});
