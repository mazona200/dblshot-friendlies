// Creates the first admin account (or resets an existing one's password).
// Usage: npm run create-admin -- <you@dblshot.co> "<Full Name>"
// Prints a temporary password; the person picks their own on first login.
import { eq, or } from "drizzle-orm";
import { getDb, schema } from "../src/db";
import { hashPassword, normalizeEmail, tempPassword, usernameFromEmail, validWorkEmail } from "../src/lib/auth-core";

async function main() {
  const [rawEmail, ...nameParts] = process.argv.slice(2);
  const email = normalizeEmail(rawEmail ?? "");
  const username = usernameFromEmail(email);
  const name = nameParts.join(" ").trim();
  if (!validWorkEmail(email) || !name) {
    console.error('Usage: npm run create-admin -- <you@dblshot.co> "<Full Name>"');
    process.exit(1);
  }
  const db = await getDb();
  const pw = tempPassword();
  const hash = await hashPassword(pw);
  const existing = await db.select().from(schema.users).where(or(eq(schema.users.email, email), eq(schema.users.username, username))).limit(1);
  if (existing[0]) {
    await db.update(schema.users).set({ email, passwordHash: hash, isAdmin: true, approved: true, active: true, mustChangePassword: true, failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, existing[0].id));
    console.log(`Reset ${email} and made them an admin.`);
  } else {
    await db.insert(schema.users).values({ username, email, name, passwordHash: hash, isAdmin: true, mustChangePassword: true });
    console.log(`Created admin ${email} (${name}).`);
  }
  console.log(`Temporary password: ${pw}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
