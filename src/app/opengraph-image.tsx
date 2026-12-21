import { ImageResponse } from "next/og";
import { OG_SIZE, ogFonts, OgTile, OgWordmark } from "@/lib/og";
import { LOGIN_PROMISE, OFFICIAL_DOMAIN } from "@/lib/site";
import { RARITIES, rarityColor, THEME } from "@/lib/theme";

/** The preview card for every page without its own (a shared trade has one, see [game]/t). */
export const alt = "WFLCheck: W, F or L? Find out in 1 second.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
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
          fontFamily: "Oswald",
        }}
      >
        <div style={{ display: "flex", height: 14 }}>
          {RARITIES.map((r) => (
            <div key={r} style={{ flex: 1, background: rarityColor(r) }} />
          ))}
        </div>
        <div style={{ display: "flex", flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "space-between", padding: "26px 48px 30px" }}>
          <OgWordmark />
          <div style={{ display: "flex", gap: 36 }}>
            <OgTile letter="W" size={300} />
            <OgTile letter="F" size={300} />
            <OgTile letter="L" size={300} />
          </div>
          <div style={{ display: "flex", fontSize: 56 }}>Find out in 1 second</div>
          <div style={{ display: "flex", fontSize: 28, color: THEME.muted }}>{`${LOGIN_PROMISE} · ${OFFICIAL_DOMAIN}`}</div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: await ogFonts(),
      // Rendered on demand (it reads a file), so let the CDN keep it. It only changes on a deploy.
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    },
  );
}
