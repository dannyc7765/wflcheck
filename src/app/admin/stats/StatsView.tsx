"use client";

import { useActionState, useState } from "react";
import { statsLine } from "@/lib/stats";
import type { UsageEvent } from "@/lib/usage-events";
import { statsAction, type StatsState } from "./actions";

const LABELS: Record<UsageEvent, string> = {
  calculator_use: "Calculator uses",
  paste_check: "Paste checks",
  share: "Shares",
  discord_wfl: "Discord /wfl",
  discord_value: "Discord /value",
};

const num = (n: number) => n.toLocaleString("en-US");
const th = "p-2 text-right font-semibold text-muted first:text-left";
const td = "border-t border-line p-2 text-right tabular-nums first:text-left";

function Table({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl bg-surface p-2">
      <table className="w-full text-sm">
        <caption className="font-display p-2 text-left text-2xl font-bold">{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              {r.map((c, i) => (
                <td key={i} className={td}>
                  {typeof c === "number" ? num(c) : c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StatsView({ gameSlugs }: { gameSlugs: string[] }) {
  const [state, formAction, pending] = useActionState<StatsState, FormData>(statsAction, null);
  const [copied, setCopied] = useState<string | null>(null);

  return (
    <>
      <form action={formAction} className="space-y-4">
        <label className="block space-y-1">
          <span className="text-sm font-medium">Admin token</span>
          <input name="token" type="password" required autoComplete="off" className="field" />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Game</span>
          <select name="game" className="field">
            {gameSlugs.map((slug) => (
              <option key={slug}>{slug}</option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={pending} className="btn btn-action disabled:opacity-50">
          {pending ? "Loading…" : "Show stats"}
        </button>
      </form>

      {state && "error" in state && (
        <p role="alert" className="rounded-lg bg-raised p-3 text-sm text-danger">
          {state.error}
        </p>
      )}
      {state && "stats" in state && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Selectable text, so it can still be copied by hand if the clipboard is blocked. */}
            <p className="text-lg font-bold">{statsLine(state.stats)}</p>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const line = statsLine(state.stats);
                try {
                  await navigator.clipboard.writeText(line);
                  setCopied(line);
                } catch {
                  setCopied(null);
                }
              }}
            >
              {copied === statsLine(state.stats) ? "Copied ✓" : "Copy line"}
            </button>
          </div>
          <Table
            caption="Uses"
            head={["Event", "Today", "7 days", "All time"]}
            rows={state.stats.events.map((e) => [LABELS[e.event], e.today, e.week, e.total])}
          />
          <Table
            caption="Last 7 days"
            head={["Day (UTC)", "Calc", "Paste", "Shares", "Bot"]}
            rows={state.stats.days.map(({ day, counts: c }) => [
              day.slice(5),
              c.calculator_use ?? 0,
              c.paste_check ?? 0,
              c.share ?? 0,
              (c.discord_wfl ?? 0) + (c.discord_value ?? 0),
            ])}
          />
          {state.topItems.length > 0 ? (
            <Table
              caption="Top items by paste checks"
              head={["Item", "7 days", "All time"]}
              rows={state.topItems.map((i) => [i.name, i.week, i.total])}
            />
          ) : (
            <p className="text-sm text-muted">No item checks counted yet.</p>
          )}
        </div>
      )}
    </>
  );
}
