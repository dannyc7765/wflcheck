import { ImageResponse } from "next/og";
import { formatCoins } from "@/lib/coins";
import { OG_SIZE, ogFonts, OgTile, OgWordmark } from "@/lib/og";
import { OFFICIAL_DOMAIN } from "@/lib/site";
import { rarityColor, THEME } from "@/lib/theme";
import { formatDiff, VERDICT_WORD } from "@/lib/verdict";
import { loadTrade } from "./load";

/**
 * The Discord / social preview card for a shared verdict (DECISIONS.md #12, #22):
 * both sides, the totals and a big W / F / L badge. Built from the same cached item
 * list as the page, so it costs no database query once cached.
 */
export const alt = "Trade verdict: both sides, totals and a Win / Fair / Lose badge";
export const size = OG_SIZE;
export const contentType = "image/png";

const MAX_LINES = 3; // more lines would push the total into the bottom-left corner (Discord ALT badge)

export default async function Image({ params }: { params: Promise<{ game: string; give: string; get: string }> }) {
  const data = await loadTrade(params);
  if (!data) return new Response("Not found", { status: 404 });
  const { game, giveItems, getItems, verdict: v } = data;

  // Sized for Discord on phones, where the card is shown about 1/3 of its real size:
  // big text, little empty space, and nothing in the bottom-left corner (Discord's
  // "ALT" badge sits there).
  const side = (title: string, lines: typeof giveItems, total: number) => (
    <div style={{ display: "flex", flexDirection: "column", width: 350, gap: 10 }}>
      <div style={{ display: "flex", fontSize: 30, color: THEME.muted }}>{title}</div>
      {lines.slice(0, MAX_LINES).map((l) => {
        // The site's item card in small: rarity frame and glow, name, price under it.
        const color = rarityColor(l.item.rarity);
        return (
          <div
            key={l.item.slug}
            style={{
              display: "flex",
              flexDirection: "column",
              border: `3px solid ${color}`,
              borderRadius: 14,
              padding: "4px 14px 8px",
              background: l.item.rarity === "Custom" ? "#060a18" : `linear-gradient(${color}55, ${color}14)`,
            }}
          >
            <span style={{ fontSize: 32, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", maxWidth: 316 }}>
              {`${l.qty > 1 ? `${l.qty}x ` : ""}${l.name}`}
            </span>
            <span style={{ fontSize: 25, color: l.rap === null ? THEME.notice : THEME.muted }}>
              {l.rap === null ? "no price" : formatCoins(l.rap * l.qty)}
            </span>
          </div>
        );
      })}
      {lines.length > MAX_LINES && <div style={{ display: "flex", fontSize: 26, color: THEME.muted }}>{`+${lines.length - MAX_LINES} more`}</div>}
      <div style={{ display: "flex", fontSize: 50 }}>{total === 0 ? "No price" : formatCoins(total)}</div>
    </div>
  );

  const footer =
    v.unpriced.length > 0
      ? `${v.unpriced.length} unpriced item${v.unpriced.length === 1 ? "" : "s"} not counted · ${OFFICIAL_DOMAIN}`
      : `In-game auction prices (RAP) · ${OFFICIAL_DOMAIN}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: THEME.background,
          color: THEME.foreground,
          padding: "24px 44px 26px",
          fontFamily: "Oswald",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <OgWordmark />
          <span style={{ fontSize: 30, color: THEME.muted }}>{`${game.shortName} trade check`}</span>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "flex-start", gap: 28, marginTop: 14 }}>
          {side("YOU GIVE", giveItems, v.giveTotal)}
          {side("YOU GET", getItems, v.getTotal)}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, marginLeft: "auto", marginTop: 14 }}>
            <OgTile letter={v.verdict} size={320} />
            <div style={{ display: "flex", gap: 18, fontSize: 60 }}>
              <span>{v.verdict ? VERDICT_WORD[v.verdict].toUpperCase() : "NO VERDICT"}</span>
              {v.diff !== null && <span style={{ color: THEME.muted }}>{formatDiff(v.diff)}</span>}
            </div>
          </div>
        </div>
        {/* Right-aligned only: the bottom-left corner stays empty for Discord's ALT badge. */}
        <div style={{ display: "flex", justifyContent: "flex-end", fontSize: 24, color: THEME.muted }}>{footer}</div>
      </div>
    ),
    {
      ...size,
      fonts: await ogFonts(),
      // Rendered on demand, so cache it at the CDN: one render per trade per day, not per
      // Discord unfurl. A day is fine: values only change on import, and Discord keeps
      // its own copy of a preview anyway.
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    },
  );
}
