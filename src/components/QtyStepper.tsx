import { MAX_QTY } from "@/lib/share";

const btn =
  "flex size-11 items-center justify-center rounded-lg border-2 border-line bg-raised text-lg font-bold disabled:opacity-40";

/** − 2 + with 44px buttons (Apple's minimum comfortable tap target). */
export function QtyStepper({ qty, onChange, label }: { qty: number; onChange: (q: number) => void; label: string }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <button type="button" className={btn} onClick={() => onChange(qty - 1)} disabled={qty <= 1} aria-label={`One less ${label}`}>
        −
      </button>
      <span className="w-6 text-center tabular-nums" aria-label={`Quantity ${qty}`}>
        {qty}
      </span>
      <button type="button" className={btn} onClick={() => onChange(qty + 1)} disabled={qty >= MAX_QTY} aria-label={`One more ${label}`}>
        +
      </button>
    </span>
  );
}
