import type { NextConfig } from "next";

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
};

export default nextConfig;
