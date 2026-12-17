@AGENTS.md

# Dblshot Friendlies (Dblshot's own app)

This folder is **Dblshot's live HR app** at https://dblshot-friendlies.vercel.app, used by Dblshot employees.
The subscription product for other companies lives in a separate folder: `~/Documents/friendlies-saas`. Don't build product (multi-company, billing) work here.

## Rules
- Never deploy without the user's explicit "Yes, deploy it". Ask first, every time.
- Deploy only with `npm run deploy`. It uses this folder's own Vercel login in `.vercel-cli/` (the account Friendlies is on, team "dblshot's projects"). Never use a plain `vercel` command here: the global login is the user's personal account.
- The live database holds real employee data. Read-only queries are fine; ask before changing or deleting data.
- Commit with a clear message after each change; push to `origin main` (github.com/mazona200/dblshot-friendlies).

## Checks
- `npx tsc --noEmit -p . && npx eslint src --quiet`
- Migrations: `npx drizzle-kit generate --name <name>`; they run on deploy (scripts/migrate.ts). Local dev uses PGlite in `./.data`.
