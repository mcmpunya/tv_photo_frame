import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output is only needed by the sandbox production harness
  // (`npm run build` sets STANDALONE=1). Self-hosting uses
  // `npm run host:build` + `npm run host:start` (plain `next start`).
  output: process.env.STANDALONE ? "standalone" : undefined,
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
