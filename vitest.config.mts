import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "node",
    env: { PGLITE_MEMORY: "1", DATABASE_URL: "", SIM_SECONDS_PER_MINUTE: "5" },
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    include: ["tests/**/*.test.ts"],
  },
});
