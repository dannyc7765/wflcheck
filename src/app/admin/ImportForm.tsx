"use client";

import { useActionState } from "react";
import { importCsvAction, type ImportState } from "./actions";

export function ImportForm({ gameSlugs }: { gameSlugs: string[] }) {
  const [state, formAction, pending] = useActionState<ImportState, FormData>(importCsvAction, null);
  const inputClass = "w-full rounded-lg border border-black/20 bg-transparent px-3 py-2 dark:border-white/25";

  return (
    <form action={formAction} className="space-y-4">
      <label className="block space-y-1">
        <span className="text-sm font-medium">Admin token</span>
        <input name="token" type="password" required autoComplete="off" className={inputClass} />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Game</span>
        <select name="game" className={inputClass}>
          {gameSlugs.map((slug) => (
            <option key={slug}>{slug}</option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Items CSV</span>
        <input name="file" type="file" accept=".csv,text/csv" required className="block w-full text-sm" />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-foreground px-5 py-2 font-semibold text-background disabled:opacity-50"
      >
        {pending ? "Importing…" : "Import"}
      </button>

      {state && (
        <div
          role="status"
          className={`rounded-lg p-3 text-sm ${state.ok ? "bg-green-600/15" : "bg-red-600/15"}`}
        >
          {state.messages.map((m, i) => (
            <p key={i}>{m}</p>
          ))}
        </div>
      )}
    </form>
  );
}
