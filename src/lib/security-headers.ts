/**
 * Security headers for every response (wired up in next.config.ts).
 *
 * The CSP is static, with no per-request nonce: a nonce forces every page to render
 * per request, which would break the prerendered, CDN-cached pages (DECISIONS.md #4).
 * The cost is 'unsafe-inline' for scripts, which Next.js needs for its inline bootstrap
 * scripts. Everything else is locked to this origin: no third-party scripts, frames,
 * plugins or form targets. See DECISIONS.md #34.
 */
export function securityHeaders(dev: boolean): { key: string; value: string }[] {
  const csp = [
    "default-src 'self'",
    // Vercel Analytics serves its script from this origin in production; dev loads a debug copy.
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval' https://va.vercel-scripts.com" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws: https://va.vercel-scripts.com" : ""}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    // No upgrade-insecure-requests: Vercel's HSTS already forces HTTPS, and on a plain
    // http://localhost production build (the e2e suite) it rewrote every script to https
    // and broke hydration. Caught by CI.
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Frame-Options", value: "DENY" }, // for old browsers that ignore frame-ancestors
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  ];
}
