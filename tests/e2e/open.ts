import type { Page } from "@playwright/test";

/**
 * Opens a page and waits until its JavaScript has loaded. The pages are prerendered,
 * so inputs and buttons are on screen before React hydrates them, and a tap or a
 * typed character that lands in that gap is lost. A test is faster than any user.
 */
export async function open(page: Page, path: string) {
  return page.goto(path, { waitUntil: "networkidle" });
}
