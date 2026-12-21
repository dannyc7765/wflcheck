import type { CSSProperties } from "react";
import type { Verdict } from "@/lib/verdict";

const TILE = {
  W: "bg-win text-background",
  F: "bg-fair text-background",
  L: "bg-lose text-white",
};

/**
 * Confetti pieces: fixed directions, spread evenly around the tile. Not random, so the
 * server and the browser render the same HTML (share pages are prerendered).
 */
const CONFETTI = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * 2 * Math.PI;
  const distance = 105 + (i % 3) * 22;
  return {
    "--x": `${Math.round(Math.cos(angle) * distance)}px`,
    "--y": `${Math.round(Math.sin(angle) * distance * 0.8)}px`,
    "--r": `${(i % 2 ? 1 : -1) * (200 + i * 25)}deg`,
    background: `var(--color-${["win", "fair", "diamond", "amethyst", "ruby"][i % 5]})`,
  } as CSSProperties;
});

/**
 * The reveal: a huge W, F or L that pops in, with a little confetti on a W only.
 * Plain CSS animations, so there is no library and nothing for the CSP to allow. With
 * "reduce motion" on, the tile just appears and the confetti is never drawn (globals.css).
 * The `key` restarts the animation only when the letter changes, not on every edit.
 * Decorative for screen readers: the word next to it says the same thing.
 */
export function VerdictTile({ verdict }: { verdict: Verdict["verdict"] }) {
  return (
    <div key={verdict} aria-hidden data-testid="verdict-tile" className="relative mx-auto size-44">
      {verdict === "W" && CONFETTI.map((style, i) => <span key={i} className="confetti" style={style} />)}
      <div
        className={`font-display relative flex size-full items-center justify-center rounded-3xl text-[9rem] leading-none font-bold motion-safe:animate-pop ${verdict ? TILE[verdict] : "bg-raised text-muted"}`}
      >
        {verdict ?? "?"}
      </div>
    </div>
  );
}
