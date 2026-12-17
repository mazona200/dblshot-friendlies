import { mkdirSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export type DB = NeonHttpDatabase<typeof schema>;

type Holder = { promise?: Promise<DB> };
const g = globalThis as unknown as { __friendliesDb?: Holder };
const holder: Holder = (g.__friendliesDb ??= {});

/**
 * Production: Postgres (Neon). FRA_DATABASE_URL is the Frankfurt database (close to Egypt);
 * DATABASE_URL is the older US one, used only if the Frankfurt one isn't set.
 * Local development without DATABASE_URL: an embedded Postgres (PGlite) stored in ./.data,
 * migrated automatically on first use.
 */
async function connect(): Promise<DB> {
  const url = process.env.FRA_DATABASE_URL || process.env.DATABASE_URL;
  if (url) return drizzleNeon({ client: neon(url), schema });

  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is not set. Connect a Postgres database (Neon) to this Vercel project.");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = path.join(process.cwd(), ".data", "pglite");
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db as unknown as DB;
}

export function getDb(): Promise<DB> {
  holder.promise ??= connect().catch((e) => {
    holder.promise = undefined;
    throw e;
  });
  return holder.promise;
}

export { schema };
