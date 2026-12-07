import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
type DbTarget =
  | { kind: "pglite-memory" }
  | { kind: "pglite-file"; dir: string }
  | { kind: "postgres"; url: string; migrateUrl: string };
export type OwnerSettings = typeof schema.ownerSettings.$inferSelect;

const migrationsFolder = path.join(process.cwd(), "drizzle");

export function dbTargetFromEnv(env: Record<string, string | undefined>): DbTarget {
  if (env.DEMO_MODE === "1") return { kind: "pglite-memory" };
  // Neon sets DATABASE_URL (pooled, for queries) and DATABASE_URL_UNPOOLED (direct, for migrations).
  if (env.DATABASE_URL) return { kind: "postgres", url: env.DATABASE_URL, migrateUrl: env.DATABASE_URL_UNPOOLED || env.DATABASE_URL };
  return { kind: "pglite-file", dir: path.join(process.cwd(), ".data", "pglite") };
}

export async function openDb(target: DbTarget): Promise<Db> {
  if (target.kind === "postgres") {
    const migrator = postgres(target.migrateUrl, { max: 1 });
    try {
      await migratePostgres(drizzlePostgres(migrator), { migrationsFolder });
    } finally {
      await migrator.end();
    }
    return drizzlePostgres(postgres(target.url, { max: 1 }), { schema });
  }
  if (target.kind === "pglite-file") mkdirSync(path.dirname(target.dir), { recursive: true });
  const client = new PGlite(target.kind === "pglite-file" ? target.dir : undefined);
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder });
  return db;
}

const cache = globalThis as unknown as { __castawayWorldDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  cache.__castawayWorldDb ??= openDb(dbTargetFromEnv(process.env))
    .then(async (db) => {
      if (process.env.DEMO_MODE === "1") {
        const { seed, SEED_DAY } = await import("./seed");
        // DEMO_DAY moves the demo story to another day (1 to 180, or 181 for the first Keeper season), for looking at the world later in the story.
        const target = Math.round(Number(process.env.DEMO_DAY));
        await seed(db, new Date(), target >= 1 && target <= 181 ? target : SEED_DAY);
      }
      return db;
    })
    .catch((error: unknown) => {
    cache.__castawayWorldDb = undefined;
    throw error;
  });
  return cache.__castawayWorldDb;
}

export async function getSettings(db: Db): Promise<OwnerSettings> {
  await db.insert(schema.ownerSettings).values({ id: 1 }).onConflictDoNothing();
  const [row] = await db.select().from(schema.ownerSettings).where(eq(schema.ownerSettings.id, 1));
  return row;
}
