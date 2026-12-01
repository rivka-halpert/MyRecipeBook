import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // node:sqlite and sharp are server-only Node modules; keep them out of the bundle.
  serverExternalPackages: ["sharp"],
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
