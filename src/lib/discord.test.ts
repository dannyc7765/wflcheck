import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { payload, signedHeaders, TEST_PUBLIC_KEY } from "../../tests/discord-signer";
import { COMMANDS, messageResponse, parseInteraction, valueReply, verifySignature, wflReply } from "./discord";
import { parseItemCsv } from "./item-import";
import type { ListItem } from "./search";

const URL = "https://example.com";
const config = JSON.parse(readFileSync("data/games/nflu.json", "utf8"));
const csv = parseItemCsv(readFileSync("data/nflu-items.csv", "utf8"), config.categories);
if (!csv.ok) throw new Error("catalog doesn't parse");
const items: ListItem[] = csv.rows.map((r) => ({
  slug: r.slug, name: r.name, category: r.category, value: r.rap, approx: r.approx, rarity: r.rarity, aliases: r.aliases,
}));
const game = { slug: "nflu", items };
const wfl = (text: string) => wflReply(text, game, URL);
const value = (text: string) => valueReply(text, game, URL);

describe("verifySignature", () => {
  it("accepts RFC 8032 test vector 2 (a known-good Ed25519 signature)", () => {
    const key = "3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c";
    const sig =
      "92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da" +
      "085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00";
    expect(verifySignature(key, sig, "r", "")).toBe(true); // the vector's message is one byte, 0x72
    expect(verifySignature(key, sig, "s", "")).toBe(false);
  });

  const body = payload("wfl");
  const h = signedHeaders(body);
  const [sig, time] = [h["X-Signature-Ed25519"], h["X-Signature-Timestamp"]];
  it.each([
    ["valid", TEST_PUBLIC_KEY, sig, time, body, true],
    ["changed body", TEST_PUBLIC_KEY, sig, time, body.replace("grey evil", "moon"), false],
    ["changed timestamp", TEST_PUBLIC_KEY, sig, "1798000001", body, false],
    ["another app's key", "3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c", sig, time, body, false],
    ["missing signature", TEST_PUBLIC_KEY, null, time, body, false],
    ["missing timestamp", TEST_PUBLIC_KEY, sig, null, body, false],
    ["signature isn't hex", TEST_PUBLIC_KEY, "zz".repeat(64), time, body, false],
    ["short signature", TEST_PUBLIC_KEY, sig.slice(2), time, body, false],
  ])("%s", (_name, key, s, t, b, ok) => expect(verifySignature(key, s, t, b)).toBe(ok));
});

describe("parseInteraction", () => {
  it("reads the ping and both commands", () => {
    expect(parseInteraction(payload("ping"))).toEqual({ kind: "ping" });
    expect(parseInteraction(payload("wfl"))).toEqual({ kind: "command", name: "wfl", input: "W/L my grey evil for his neighborly hang" });
    expect(parseInteraction(payload("value"))).toEqual({ kind: "command", name: "value", input: "olymp wings" });
  });
  it.each(["", "nope", "null", "{}", '{"type":3}', '{"type":2}'])("refuses %j", (b) => expect(parseInteraction(b)).toBeNull());
});

describe("/wfl", () => {
  it("replies with the site's verdict, totals and share link", () => {
    const r = wfl("grey evil for neighborly hang");
    expect(r).toMatchObject({ ephemeral: false, event: "discord_wfl" });
    expect(r.content.split("\n")).toEqual([
      expect.stringMatching(/^W\/F\/L check: WIN \(\+\d+%\)$/),
      expect.stringMatching(/^Give: Grey Evil \(C\$ .+\)$/),
      expect.stringMatching(/^Get: Neighborly Hang \(C\$ .+\)$/),
      "2 prices are approximate.",
      `${URL}/nflu/t/grey-evil/neighborly-hang`,
    ]);
  });

  it("asks privately when a phrase fits several items, and gives no verdict", () => {
    const r = wfl("zeus thunder for moon");
    expect(r.ephemeral).toBe(true);
    expect(r.content).toMatch(/“zeus thunder” could be:\n• /);
    expect(r.content).not.toMatch(/check:/);
  });

  it("explains a missing side or no items privately", () => {
    expect(wfl("moon")).toMatchObject({ ephemeral: true, content: expect.stringMatching(/one side/), event: null });
    expect(wfl("qqqqzz")).toMatchObject({ ephemeral: true, content: expect.stringMatching(/No items found/), event: null });
    expect(wfl("")).toMatchObject({ ephemeral: true, content: expect.stringMatching(/No items found/), event: null });
  });

  it("never repeats unrecognised words in the public reply", () => {
    const r = wfl("moon + qqqqzz for neighborly hang");
    expect(r.ephemeral).toBe(false);
    expect(r.content).not.toContain("qqqqzz");
    expect(r.content).toContain("1 phrase wasn't recognised, so not counted.");
  });

  it("says when a price is missing or approximate", () => {
    const unpriced = items.find((i) => i.value === null && !wfl(`${i.name} + moon for moon`).ephemeral)!;
    expect(wfl(`${unpriced.name} + moon for moon`).content).toContain(`Not counted (no price yet): ${unpriced.name}`);
    const approx = items.find((i) => i.approx && !wfl(`${i.name} for ${i.name}`).ephemeral)!;
    expect(wfl(`${approx.name} for ${approx.name}`).content).toContain("2 prices are approximate.");
  });

  it("understands every full item name in the catalog", () => {
    const wrong = items.filter((i) => !wfl(`${i.name} for moon`).content.includes(`\nGive: ${i.name} (`));
    expect(wrong.map((i) => i.name)).toEqual([]);
  });

  it.each(["20x moon for grey evil", "moon x12 for grey evil", "10x moon + moon for grey evil"])("refuses a count it can't show: %s", (t) => {
    expect(wfl(t)).toMatchObject({ ephemeral: true, event: null, content: expect.stringMatching(/up to 10/) });
  });

  it("answers wordy posts well inside Discord's 3 seconds", () => {
    const words = "hello everyone today selling some really cool stuff from last season because leaving game soon and wanting honest offers ";
    const start = performance.now();
    wfl(words.repeat(5).slice(0, 500));
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("always fits in one Discord message and still ends in a link", () => {
    const longest = [...items].sort((a, b) => b.slug.length - a.slug.length).slice(0, 5);
    const text = longest.map((i) => `10x ${i.name}`).join(" + ");
    const r = wfl(`${text} for moon`);
    expect(r.ephemeral).toBe(false);
    expect(r.content.length).toBeLessThanOrEqual(2000);
    expect(r.content.split("\n").at(-1)).toMatch(/^https:\/\/example\.com/);
    expect(wfl("x".repeat(501)).content).toMatch(/too long/);
  });
});

describe("/value", () => {
  it("finds one item by name, alias or shortened name", () => {
    expect(value("moon").content).toMatch(/^Moon: C\$ .+\n.+\nhttps:\/\/example\.com\/nflu\/items\/moon$/);
    expect(value("olymp wings").content).toMatch(/^Olympus Wings: no price data yet\n/);
    expect(value("hang")).toMatchObject({ ephemeral: false, content: expect.stringMatching(/^Neighborly Hang: /) });
  });
  it("lists the options when several match", () => {
    const r = value("zeus");
    expect(r).toMatchObject({ ephemeral: true, event: null });
    expect(r.content).toMatch(/^\d+ items match/);
  });
  it.each(["", "!!!", "qqqqzz"])("%j finds nothing and isn't counted", (q) => {
    expect(value(q)).toMatchObject({ ephemeral: true, event: null });
  });
});

it("replies can't ping anyone, and private ones carry Discord's ephemeral flag", () => {
  expect(messageResponse({ content: "@everyone", ephemeral: true, event: null })).toEqual({
    type: 4,
    data: { content: "@everyone", allowed_mentions: { parse: [] }, flags: 64 },
  });
});

it("the command definitions stay inside Discord's limits", () => {
  for (const c of COMMANDS) {
    expect(c.name).toMatch(/^[a-z]{1,32}$/);
    for (const d of [c.description, ...c.options.map((o) => o.description)]) expect(d.length).toBeLessThanOrEqual(100);
  }
});
