import { z } from "zod";

/**
 * Zod with its eval-based fast path turned off. Zod v4 probes `Function("")` to see
 * whether it may compile validators; under our CSP (no 'unsafe-eval', DECISIONS.md #34)
 * that probe is caught but still logs a CSP violation on every page view. Our schemas
 * are tiny, so the non-eval path costs nothing. Import z from here, not from "zod".
 */
z.config({ jitless: true });

export { z };
