import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite ships WASM + data files; keep it as a plain Node dependency instead of bundling it.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Migrations are read from disk at startup; make sure they ship with every serverless function.
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*"] },
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
