import type { NextConfig } from "next";
import { legacyHostRedirects } from "./src/lib/legacy-redirect";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // Caching model: data functions marked "use cache" are baked into prerendered pages.
  cacheComponents: true,
  // Off on purpose: with it on, an unknown URL (/nflu/items/typo) gets the page shell
  // with status 200 before the 404 is known, so search engines would index junk pages.
  // Off, the first visit to a URL waits for the full render, so the status is correct.
  // Tested: true -> 200 for unknown items, false -> real 404. See docs/DECISIONS.md #15.
  partialPrefetching: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Old nfl-values.vercel.app links go to the custom domain once NEXT_PUBLIC_SITE_URL is set.
  async redirects() {
    return legacyHostRedirects(process.env.NEXT_PUBLIC_SITE_URL);
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NODE_ENV === "development") }];
  },
};

export default nextConfig;
