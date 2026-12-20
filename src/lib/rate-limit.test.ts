import { describe, expect, it } from "vitest";
import { clientIp, FixedWindowLimiter } from "./rate-limit";

describe("FixedWindowLimiter", () => {
  it("allows up to the limit per window, then blocks", () => {
    const l = new FixedWindowLimiter(3, 60_000);
    expect([1, 2, 3, 4].map(() => l.hit("a", 1000))).toEqual([true, true, true, false]);
    expect(l.hit("b", 1000)).toBe(true); // other callers are unaffected
  });

  it("starts a fresh window after windowMs", () => {
    const l = new FixedWindowLimiter(1, 60_000);
    expect(l.hit("a", 0)).toBe(true);
    expect(l.hit("a", 59_999)).toBe(false);
    expect(l.hit("a", 60_000)).toBe(true);
  });

  it("stays within its memory bound under a flood of new keys", () => {
    const l = new FixedWindowLimiter(5, 60_000, 100);
    for (let i = 0; i < 1000; i++) l.hit(`ip-${i}`, 0);
    expect(l.size).toBeLessThanOrEqual(100);
  });

  it("prunes expired windows first", () => {
    const l = new FixedWindowLimiter(5, 60_000, 2);
    l.hit("old", 0);
    l.hit("live", 50_000);
    l.hit("new", 70_000); // full: "old" expired and is pruned, "live" stays
    expect(l.size).toBe(2);
    for (let i = 0; i < 4; i++) l.hit("live", 70_000);
    expect(l.hit("live", 70_000)).toBe(false); // its count survived the prune
  });
});

describe("clientIp", () => {
  it("prefers x-real-ip, then the first x-forwarded-for hop", () => {
    expect(clientIp(new Headers({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" }))).toBe("5.6.7.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
