import { ImageResponse } from "next/og";
import { formatCoins } from "@/lib/coins";
import { OFFICIAL_DOMAIN, SITE_NAME } from "@/lib/site";
import { formatDiff, VERDICT_WORD } from "@/lib/verdict";
import { loadTrade } from "./load";

/**
 * The Discord / social preview card for a shared verdict (DECISIONS.md #12, #22):
 * both sides, the totals and a big W / F / L badge. Built from the same cached item
 * list as the page, so it costs no database query once cached.
 */
export const alt = "Trade verdict: both sides, totals and a Win / Fair / Lose badge";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const COLORS = { W: "#16a34a", F: "#fbbf24", L: "#dc2626" } as const;
const MAX_LINES = 3; // more lines would push the total into the bottom-left corner (Discord ALT badge)

export default async function Image({ params }: { params: Promise<{ game: string; give: string; get: string }> }) {
  const data = await loadTrade(params);
  if (!data) return new Response("Not found", { status: 404 });
  const { game, giveItems, getItems, verdict: v } = data;

  // Sized for Discord on phones, where the card is shown about 1/3 of its real size:
  // big text, little empty space, and nothing in the bottom-left corner (Discord's
  // "ALT" badge sits there).
  const side = (title: string, lines: typeof giveItems, total: number) => (
    <div style={{ display: "flex", flexDirection: "column", width: 380, gap: 6 }}>
      <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: 2, color: "#a3a3a3" }}>{title}</div>
      {lines.slice(0, MAX_LINES).map((l) => (
        // Price under the name, so names get the full column width instead of "Neighborly H…".
        <div key={l.item.slug} style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 34, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", maxWidth: 380 }}>
            {`${l.qty > 1 ? `${l.qty}x ` : ""}${l.name}`}
          </span>
          <span style={{ fontSize: 26, color: l.rap === null ? "#fbbf24" : "#a3a3a3" }}>
            {l.rap === null ? "no price" : formatCoins(l.rap * l.qty)}
          </span>
        </div>
      ))}
      {lines.length > MAX_LINES && <div style={{ fontSize: 28, color: "#a3a3a3" }}>{`+${lines.length - MAX_LINES} more`}</div>}
      <div style={{ display: "flex", marginTop: 6, paddingTop: 10, borderTop: "3px solid #404040", fontSize: 56, fontWeight: 800 }}>
        {total === 0 ? "No price" : formatCoins(total)}
      </div>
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
          background: "#0a0a0a",
          color: "#fafafa",
          padding: "32px 48px 30px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30 }}>
          <span style={{ fontWeight: 800 }}>{SITE_NAME}</span>
          <span style={{ color: "#a3a3a3" }}>{game.shortName} trade check</span>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "flex-start", gap: 32, marginTop: 24 }}>
          {side("YOU GIVE", giveItems, v.giveTotal)}
          {side("YOU GET", getItems, v.getTotal)}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, marginLeft: "auto" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 240,
                height: 240,
                borderRadius: 44,
                fontSize: 190,
                fontWeight: 900,
                background: v.verdict ? COLORS[v.verdict] : "#404040",
                color: v.verdict === "F" ? "#0a0a0a" : "#ffffff",
              }}
            >
              {v.verdict ?? "?"}
            </div>
            <div style={{ fontSize: 48, fontWeight: 800 }}>{v.verdict ? VERDICT_WORD[v.verdict] : "No verdict"}</div>
            {v.diff !== null && <div style={{ fontSize: 38, color: "#d4d4d4" }}>{formatDiff(v.diff)}</div>}
          </div>
        </div>
        {/* Right-aligned only: the bottom-left corner stays empty for Discord's ALT badge. */}
        <div style={{ display: "flex", justifyContent: "flex-end", fontSize: 24, color: "#a3a3a3" }}>{footer}</div>
      </div>
    ),
    {
      ...size,
      // Rendered on demand, so cache it at the CDN: one render per trade per day, not per
      // Discord unfurl. A day is fine: values only change on import, and Discord keeps
      // its own copy of a preview anyway.
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    },
  );
}
