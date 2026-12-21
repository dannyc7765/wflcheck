/**
 * The dark theme's colours as plain values. The site itself uses the CSS tokens in
 * globals.css; this copy exists for the Open Graph images, which are drawn on the server
 * without any CSS. theme.test.ts fails if the two drift apart, or if any text colour
 * drops below WCAG AA contrast.
 */
export const THEME = {
  background: "#0a1024",
  surface: "#141c3a",
  raised: "#1e294f",
  line: "#33416f",
  foreground: "#f5f7ff",
  muted: "#b6c0df",
  action: "#2a63f6",
  win: "#34e27a",
  fair: "#ffd426",
  lose: "#e0263c",
  notice: "#ffc861",
  danger: "#ff8f9b",
  diamond: "#5cc8ff",
  amethyst: "#c593ff",
  ruby: "#ff5f6f",
  gold: "#ffc93c",
  silver: "#c3cbdc",
  bronze: "#d18d59",
  custom: "#e7b93e", // gold on a darker navy card, set in globals.css
} as const;

/** The game's rarities, in the order the value list shows them. Custom isn't ranked (DECISIONS.md #19). */
export const RARITIES = ["Diamond", "Amethyst", "Ruby", "Gold", "Silver", "Bronze", "Custom"] as const;

/** Accent colour of a rarity, or a neutral one when the item's rarity isn't known. */
export function rarityColor(rarity: string | null): string {
  const known = RARITIES.find((r) => r === rarity);
  return known ? THEME[known.toLowerCase() as Lowercase<typeof known>] : THEME.muted;
}

/** Colours of the big verdict tile. */
export const VERDICT_COLORS = {
  W: { background: THEME.win, color: THEME.background },
  F: { background: THEME.fair, color: THEME.background },
  L: { background: THEME.lose, color: "#ffffff" },
} as const;
