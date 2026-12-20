import type { Page } from "@playwright/test";

declare global {
  interface Window {
    __cspViolations?: string[];
  }
}

/**
 * Opens a page and waits until its JavaScript has loaded. The pages are prerendered,
 * so inputs and buttons are on screen before React hydrates them, and a tap or a
 * typed character that lands in that gap is lost. A test is faster than any user.
 *
 * Also fails on any Content-Security-Policy violation during load, so a header change
 * that blocks a script or style breaks CI instead of the live site (DECISIONS.md #34).
 */
export async function open(page: Page, path: string) {
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      window.__cspViolations!.push(`${e.violatedDirective} blocked ${e.blockedURI || "inline"}`);
    });
  });
  // A blocked or failed same-origin script is just as fatal and isn't a CSP "violation"
  // (an upgrade-insecure-requests rewrite to https://localhost was exactly this).
  const failed: string[] = [];
  page.on("requestfailed", (r) => {
    const url = new URL(r.url());
    // /_vercel/* (Analytics) only exists on Vercel, so it never loads in a local build.
    if (url.hostname === "localhost" && r.resourceType() === "script" && !url.pathname.startsWith("/_vercel/")) {
      failed.push(`${r.url()}: ${r.failure()?.errorText}`);
    }
  });
  const response = await page.goto(path, { waitUntil: "networkidle" });
  const violations = await page.evaluate(() => window.__cspViolations ?? []);
  if (violations.length > 0) throw new Error(`CSP violations on ${path}:\n${violations.join("\n")}`);
  if (failed.length > 0) throw new Error(`Scripts failed to load on ${path}:\n${failed.join("\n")}`);
  return response;
}
