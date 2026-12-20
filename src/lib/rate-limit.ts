/**
 * Fixed-window rate limiter held in memory (DECISIONS.md #24).
 * Used by the usage-counter route: at most LIMIT events per IP per window, per server
 * instance. Nothing is written anywhere; an IP lives in RAM for at most one window.
 */
export class FixedWindowLimiter {
  private windows = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 10_000, // memory bound: a flood of fake IPs can't grow this forever
  ) {}

  /** Records one hit. Returns false when the key is over its limit for the current window. */
  hit(key: string, now = Date.now()): boolean {
    const w = this.windows.get(key);
    if (!w || now - w.start >= this.windowMs) {
      if (this.windows.size >= this.maxKeys) this.prune(now);
      this.windows.set(key, { start: now, count: 1 });
      return true;
    }
    w.count++;
    return w.count <= this.limit;
  }

  get size(): number {
    return this.windows.size;
  }

  private prune(now: number) {
    for (const [k, w] of this.windows) if (now - w.start >= this.windowMs) this.windows.delete(k);
    // Still full of live windows: drop them all rather than grow. Worst case, a few
    // callers get a fresh window early, which only makes the limit briefly looser.
    if (this.windows.size >= this.maxKeys) this.windows.clear();
  }
}

/**
 * The caller's IP. On Vercel, x-real-ip and x-forwarded-for are set by the platform's
 * edge (a client can't spoof them there). Locally they're absent, so every request
 * shares one "unknown" bucket, which is fine for development.
 */
export function clientIp(headers: Headers): string {
  return headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}
