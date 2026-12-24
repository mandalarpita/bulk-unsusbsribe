import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The security policy in src/proxy.ts uses a fresh nonce per request, which
  // needs pages rendered per request. Do not turn on cacheComponents here.
  poweredByHeader: false,
  devIndicators: false,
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
