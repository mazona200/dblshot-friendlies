// Applies database migrations. Runs before every build on Vercel (DATABASE_URL set).
// Locally without DATABASE_URL the app migrates its embedded database on first use, so this is a no-op.
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

async function main() {
  const url = process.env.FRA_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) {
    console.log("migrate: DATABASE_URL not set, skipping (local embedded database migrates itself).");
    return;
  }
  await migrate(drizzle({ client: neon(url) }), { migrationsFolder: "./drizzle" });
  console.log("migrate: database is up to date.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
