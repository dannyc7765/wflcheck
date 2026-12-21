import { describe, expect, it } from "vitest";
import {
  decodeSide,
  decodeTrade,
  discordText,
  encodeSide,
  MAX_ITEMS_PER_SIDE,
  sideLabel,
  tradePath,
  tradeTitle,
  calculatorPath, tradeFromGive } from "./share";
import { computeVerdict } from "./verdict";

const known = new Set(["griddy", "moon", "neighborly-hang", "grey-evil", ...Array.from({ length: 10 }, (_, i) => `x${i}`)]);

describe("share links", () => {
  it("encodes quantity as repeats and sorts each side", () => {
    expect(encodeSide([{ slug: "moon", qty: 1 }, { slug: "griddy", qty: 2 }])).toBe("griddy+griddy+moon");
    expect(tradePath("nflu", { give: [{ slug: "moon", qty: 1 }, { slug: "griddy", qty: 2 }], get: [{ slug: "neighborly-hang", qty: 1 }] })).toBe(
      "/nflu/t/griddy+griddy+moon/neighborly-hang",
    );
  });

  it("merges the same item listed twice", () => {
    expect(encodeSide([{ slug: "moon", qty: 1 }, { slug: "moon", qty: 2 }])).toBe("moon+moon+moon");
  });

  it("round-trips", () => {
    const trade = { give: [{ slug: "griddy", qty: 2 }, { slug: "moon", qty: 1 }], get: [{ slug: "grey-evil", qty: 1 }] };
    const path = tradePath("nflu", trade)!;
    const [, , , give, get] = path.split("/");
    const decoded = decodeTrade("nflu", give, get, known)!;
    expect(decoded.trade).toEqual(trade);
    expect(decoded.isCanonical).toBe(true);
  });

  it("flags non-canonical order so the page can redirect", () => {
    const d = decodeTrade("nflu", "moon+griddy", "grey-evil", known)!;
    expect(d.isCanonical).toBe(false);
    expect(d.canonicalPath).toBe("/nflu/t/griddy+moon/grey-evil");
  });

  it("accepts a re-encoded plus sign", () => {
    expect(decodeSide("griddy%2Bmoon", known)).toEqual([{ slug: "griddy", qty: 1 }, { slug: "moon", qty: 1 }]);
  });

  it("rejects unknown slugs, empty sides and too many items", () => {
    expect(decodeSide("moon+not-an-item", known)).toBeNull();
    expect(decodeSide("", known)).toBeNull();
    expect(decodeSide("%E0%A4%A", known)).toBeNull(); // broken percent-encoding
    const nine = Array.from({ length: MAX_ITEMS_PER_SIDE + 1 }, (_, i) => `x${i}`).join("+");
    expect(decodeSide(nine, known)).toBeNull();
    expect(decodeSide(Array(11).fill("moon").join("+"), known)).toBeNull();
    expect(decodeTrade("nflu", "moon", "nope", known)).toBeNull();
  });

  it("makes no link when a side is empty", () => {
    expect(tradePath("nflu", { give: [{ slug: "moon", qty: 1 }], get: [] })).toBeNull();
  });
});

describe("share text", () => {
  const give = [{ name: "Griddy", qty: 2 }, { name: "Moon", qty: 1 }];
  const get = [{ name: "Neighborly Hang", qty: 1 }];

  it("labels sides and titles the card", () => {
    expect(sideLabel(give)).toBe("2x Griddy + Moon");
    expect(tradeTitle("W", give, get)).toBe("Win: 2x Griddy + Moon for Neighborly Hang");
    expect(tradeTitle(null, give, get)).toBe("W/F/L check: 2x Griddy + Moon for Neighborly Hang");
  });

  it("writes a short Discord summary ending in the link", () => {
    const v = computeVerdict(
      [{ name: "Griddy", rap: null, approx: false, qty: 2 }, { name: "Moon", rap: 7_080_000, approx: false }],
      [{ name: "Neighborly Hang", rap: 6_490_000, approx: false }],
    );
    expect(discordText(v, give, get, "https://wflcheck.com/nflu/t/griddy+griddy+moon/neighborly-hang")).toBe(
      [
        "W/F/L check: FAIR (\u22129%)",
        "Give: 2x Griddy + Moon (C$ 7.08M)",
        "Get: Neighborly Hang (C$ 6.49M)",
        "Not counted (no price yet): Griddy",
        "https://wflcheck.com/nflu/t/griddy+griddy+moon/neighborly-hang",
      ].join("\n"),
    );
  });
});

describe("calculator links from item pages", () => {
  const items = [{ slug: "moon" }, { slug: "griddy" }];

  it("puts the item on the give side", () => {
    const url = new URL(calculatorPath("nflu", "moon"), "https://example.com");
    expect(url.pathname).toBe("/nflu/calc");
    expect(tradeFromGive(url.searchParams.get("give"), items)).toEqual({ give: [{ slug: "moon", qty: 1 }], get: [] });
  });

  it("starts empty for a missing or unknown item", () => {
    expect(tradeFromGive(null, items)).toBeUndefined();
    expect(tradeFromGive("nope", items)).toBeUndefined();
  });
});
