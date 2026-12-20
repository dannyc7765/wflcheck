import type { NextConfig } from "next";
import { legacyHostRedirects } from "./src/lib/legacy-redirect";

const nextConfig: NextConfig = {
  // Caching model: data functions marked "use cache" are baked into prerendered pages.
  cacheComponents: true,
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
};

export default nextConfig;
