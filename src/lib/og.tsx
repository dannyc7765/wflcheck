import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { THEME, VERDICT_COLORS } from "./theme";

/**
 * Shared parts of the Open Graph images (the preview cards Discord shows). They're drawn
 * by Satori, which knows no CSS files and can't read woff2 or variable fonts, hence the
 * static Oswald Bold in assets/ (SIL Open Font License, see assets/Oswald-OFL.txt).
 */
export const OG_SIZE = { width: 1200, height: 630 };

export async function ogFonts() {
  const data = await readFile(join(process.cwd(), "assets/Oswald-Bold.ttf"));
  return [{ name: "Oswald", data, weight: 700 as const, style: "normal" as const }];
}

export function OgTile({ letter, size }: { letter: "W" | "F" | "L" | null; size: number }) {
  const { background, color } = letter ? VERDICT_COLORS[letter] : { background: THEME.raised, color: THEME.muted };
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        borderRadius: size * 0.16,
        fontSize: size * 0.82,
        lineHeight: 1,
        background,
        color,
      }}
    >
      {letter ?? "?"}
    </div>
  );
}

/** "WFLCheck" with the three letters in their verdict colours, like the site header. */
export function OgWordmark() {
  return (
    <div style={{ display: "flex", fontSize: 44 }}>
      <span style={{ color: THEME.win }}>W</span>
      <span style={{ color: THEME.fair }}>F</span>
      <span style={{ color: THEME.ruby }}>L</span>
      <span>CHECK</span>
    </div>
  );
}
