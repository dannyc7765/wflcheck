import { MAX_QTY } from "@/lib/share";

const btn =
  "flex size-11 items-center justify-center rounded-lg border border-black/20 text-lg font-bold disabled:opacity-30 dark:border-white/25";

/** − 2 + with 44px buttons (Apple's minimum comfortable tap target). */
export function QtyStepper({ qty, onChange, label }: { qty: number; onChange: (q: number) => void; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <button type="button" className={btn} onClick={() => onChange(qty - 1)} disabled={qty <= 1} aria-label={`One less ${label}`}>
        −
      </button>
      <span className="w-7 text-center tabular-nums" aria-label={`Quantity ${qty}`}>
        {qty}
      </span>
      <button type="button" className={btn} onClick={() => onChange(qty + 1)} disabled={qty >= MAX_QTY} aria-label={`One more ${label}`}>
        +
      </button>
    </span>
  );
}
