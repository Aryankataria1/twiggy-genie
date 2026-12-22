import path from "node:path";
import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { seedCatalog } from "./seed";

export type DB = PostgresJsDatabase<typeof schema>;

/**
 * One database handle per process.
 * - DATABASE_URL set → Postgres (Neon / Supabase / local) via postgres-js.
 * - otherwise → embedded PGlite (real Postgres compiled to WASM), stored in .data/pglite,
 *   or in memory when PGLITE_MEMORY=1 (tests and evals).
 * Migrations run and the catalogue is seeded on first use, so a fresh deploy needs no manual step.
 */
const g = globalThis as unknown as { __twiggyDb?: Promise<DB> };

async function open(): Promise<DB> {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  let db: DB;
  if (process.env.DATABASE_URL) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(process.env.DATABASE_URL, { max: 5, prepare: false, onnotice: () => {} });
    db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder });
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const dataDir =
      process.env.PGLITE_MEMORY === "1" ? undefined : path.join(process.cwd(), ".data", "pglite");
    if (dataDir) {
      const fs = await import("node:fs");
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const client = new PGlite(dataDir);
    const pg = drizzle(client, { schema });
    await migrate(pg, { migrationsFolder });
    db = pg as unknown as DB;
  }
  await seedCatalog(db);
  return db;
}

export function getDb(): Promise<DB> {
  if (!g.__twiggyDb) {
    g.__twiggyDb = open().catch((err) => {
      g.__twiggyDb = undefined;
      throw err;
    });
  }
  return g.__twiggyDb;
}

export async function pingDb(): Promise<boolean> {
  const db = await getDb();
  await db.execute(sql`select 1`);
  return true;
}

export { schema };
