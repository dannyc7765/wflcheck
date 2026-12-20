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
const MAX_LINES = 5;

export default async function Image({ params }: { params: Promise<{ game: string; give: string; get: string }> }) {
  const data = await loadTrade(params);
  if (!data) return new Response("Not found", { status: 404 });
  const { game, giveItems, getItems, verdict: v } = data;

  const side = (title: string, lines: typeof giveItems, total: number) => (
    <div style={{ display: "flex", flexDirection: "column", width: 400, gap: 10 }}>
      <div style={{ fontSize: 26, letterSpacing: 2, color: "#a3a3a3" }}>{title}</div>
      {lines.slice(0, MAX_LINES).map((l) => (
        <div key={l.item.slug} style={{ display: "flex", justifyContent: "space-between", fontSize: 30, gap: 12 }}>
          <span style={{ overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", maxWidth: 270 }}>
            {`${l.qty > 1 ? `${l.qty}x ` : ""}${l.name}`}
          </span>
          <span style={{ color: l.rap === null ? "#fbbf24" : "#d4d4d4" }}>{l.rap === null ? "no price" : formatCoins(l.rap * l.qty)}</span>
        </div>
      ))}
      {lines.length > MAX_LINES && <div style={{ fontSize: 26, color: "#a3a3a3" }}>{`+${lines.length - MAX_LINES} more`}</div>}
      <div style={{ display: "flex", marginTop: 8, paddingTop: 10, borderTop: "2px solid #404040", fontSize: 40, fontWeight: 700 }}>
        {total === 0 ? "No price data" : formatCoins(total)}
      </div>
    </div>
  );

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
          padding: "48px 56px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: "#a3a3a3" }}>
          <span style={{ color: "#fafafa", fontWeight: 700 }}>{SITE_NAME}</span>
          <span>{game.shortName} trade check</span>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 48, marginTop: 24 }}>
          {side("YOU GIVE", giveItems, v.giveTotal)}
          {side("YOU GET", getItems, v.getTotal)}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 220,
                height: 220,
                borderRadius: 40,
                fontSize: 170,
                fontWeight: 900,
                background: v.verdict ? COLORS[v.verdict] : "#404040",
                color: v.verdict === "F" ? "#0a0a0a" : "#ffffff",
              }}
            >
              {v.verdict ?? "?"}
            </div>
            <div style={{ fontSize: 40, fontWeight: 700 }}>{v.verdict ? VERDICT_WORD[v.verdict] : "No verdict"}</div>
            {v.diff !== null && <div style={{ fontSize: 32, color: "#d4d4d4" }}>{formatDiff(v.diff)}</div>}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: "#a3a3a3" }}>
          <span>
            {v.unpriced.length > 0 ? `${v.unpriced.length} item${v.unpriced.length === 1 ? "" : "s"} without a price not counted` : "Values: in-game average auction sale (RAP)"}
          </span>
          <span>{OFFICIAL_DOMAIN}</span>
        </div>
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
