import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Constant-time token check. Hashing both sides first makes them equal length,
 * which timingSafeEqual requires, without leaking the real token's length.
 */
export function isValidToken(given: string): boolean {
  const expected = process.env.ADMIN_TOKEN;
  if (!expected || expected.length < 16) return false; // refuse to run with a weak/missing token
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
