import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RARITIES, rarityColor, THEME, VERDICT_COLORS } from "./theme";

const css = readFileSync("src/app/globals.css", "utf8");

/** WCAG 2 relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("theme", () => {
  it.each(Object.entries(THEME))("globals.css token %s matches theme.ts", (name, hex) => {
    expect(css).toContain(`--color-${name}: ${hex};`);
  });

  const text = ["foreground", "muted", "win", "fair", "notice", "danger", ...RARITIES.map((r) => r.toLowerCase())] as (keyof typeof THEME)[];
  it.each(text)("%s text passes WCAG AA (4.5:1) on every background", (name) => {
    for (const bg of [THEME.background, THEME.surface, THEME.raised]) {
      expect(contrast(THEME[name], bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("dark text on a rarity label, and white text on buttons, pass AA", () => {
    for (const r of RARITIES) expect(contrast(rarityColor(r), THEME.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#ffffff", THEME.action)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(VERDICT_COLORS))("the %s tile's letter passes AA", (_, c) => {
    expect(contrast(c.color, c.background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([...RARITIES, null])("text on the brightest part of a %s card passes AA", (rarity) => {
    // The same mix as .item-card in globals.css: 26% rarity colour over the surface.
    expect(css).toContain("color-mix(in srgb, var(--rarity) 26%, var(--color-surface))");
    const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
    const glow = [1, 3, 5].map((i) => Math.round(0.26 * channel(rarityColor(rarity), i) + 0.74 * channel(THEME.surface, i)));
    const hex = `#${glow.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
    for (const c of [THEME.foreground, THEME.muted, THEME.notice]) expect(contrast(c, hex)).toBeGreaterThanOrEqual(4.5);
  });

  it("an unknown rarity gets the neutral colour", () => {
    expect(rarityColor(null)).toBe(THEME.muted);
    expect(rarityColor("Mythic")).toBe(THEME.muted);
  });
});
