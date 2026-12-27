import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite ships WASM + data files; keep it as a plain Node dependency instead of bundling it.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Migrations are read from disk at startup; make sure they ship with every serverless function.
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*"] },
  // The "Allow this app?" page must never be framed by another site.
  headers: async () => [
    {
      source: "/oauth/authorize",
      headers: [
        { key: "content-security-policy", value: "frame-ancestors 'none'" },
        { key: "x-frame-options", value: "DENY" },
        { key: "referrer-policy", value: "no-referrer" },
      ],
    },
  ],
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
