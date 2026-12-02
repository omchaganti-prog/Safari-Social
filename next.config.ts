import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Loaded from node_modules at runtime so its bundled FFmpeg binary path stays valid.
  serverExternalPackages: ["ffmpeg-static"],
  partialPrefetching: true,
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
