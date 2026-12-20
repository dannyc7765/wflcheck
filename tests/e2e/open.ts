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
  const response = await page.goto(path, { waitUntil: "networkidle" });
  const violations = await page.evaluate(() => window.__cspViolations ?? []);
  if (violations.length > 0) throw new Error(`CSP violations on ${path}:\n${violations.join("\n")}`);
  return response;
}
