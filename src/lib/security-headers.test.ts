import { describe, expect, it } from "vitest";
import { securityHeaders } from "./security-headers";

const get = (dev: boolean, key: string) => securityHeaders(dev).find((h) => h.key === key)?.value ?? "";

describe("securityHeaders", () => {
  it("sends the full set", () => {
    expect(securityHeaders(false).map((h) => h.key)).toEqual([
      "Content-Security-Policy",
      "X-Frame-Options",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
    ]);
  });

  it("production CSP: no framing, no eval, no third-party script hosts", () => {
    const csp = get(false, "Content-Security-Policy");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/https:\/\//);
    // It would rewrite scripts to https on http://localhost builds and break hydration.
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("dev CSP allows what next dev and the analytics debug script need", () => {
    expect(get(true, "Content-Security-Policy")).toContain("'unsafe-eval'");
    expect(get(true, "Content-Security-Policy")).toContain("ws:");
  });
});
