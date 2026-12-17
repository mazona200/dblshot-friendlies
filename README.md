# Dblshot Friendlies

Dblshot's time-off, work-from-home and attendance desk. Every employee has their own username and password.

- **Employees** punch in/out (with an optional office-location check), request annual, casual, sick, unpaid, WFH or other days, and see their balance, punches and request history.
- **Managers** approve their direct reports first. Approved requests then go to the **CEO** for final approval. The CEO can also decide any request directly.
- **HR** (e.g. Abdullah and Nour) see every request, everyone's attendance and payroll, view only. They can also add a missing punch-out time.
- **Admins** create accounts, reset passwords, set managers and roles, and edit the leave policy, holidays, work hours and office location.

- **Everyone** gets in-app notifications (bell / Alerts tab), a team calendar of who's off or working from home, a this-week hours strip, upcoming holidays, and can ask HR to fix a missed punch. On phones there's a bottom tab bar, and the site can be added to the home screen as an app.

Stack: Next.js 16 (App Router, server actions), Postgres via Drizzle ORM, bcrypt passwords with database sessions. Local development uses an embedded Postgres (PGlite) in `.data/`, so no database setup is needed.

## Run locally

```bash
npm install
npm run create-admin -- you@dblshot.co "Mazen Yasser"   # prints a temporary password
npm run dev
```

Open http://localhost:3000, log in with the temporary password, and pick a new one. Then go to **People** to add everyone. Stop `npm run dev` before running `create-admin` again, since the local database allows one process at a time.

## Deploy to Vercel with Neon Postgres

```bash
vercel link                          # create or pick the Vercel project
vercel integration add neon          # provisions Postgres and sets DATABASE_URL
vercel env pull .env.local --yes     # pulls DATABASE_URL locally
npx tsx --env-file=.env.local scripts/migrate.ts                               # creates the tables
npx tsx --env-file=.env.local scripts/create-admin.ts you@dblshot.co "Mazen Yasser"   # first admin
vercel deploy --prod
```

Every build runs the migrations first (`npm run build`), so schema changes deploy themselves.

## First-time setup checklist

1. **People:** create every account. Tick **CEO** on the CEO, **HR** on Abdullah and Nour, and set each person's manager.
2. **Settings:** check annual days (21), the casual cap (6), the weekend (Fri/Sat), work start time and grace minutes, and add this year's public holidays.
3. **Settings → Office location:** stand in the office and tap "Use my current location", then save.
4. Hand each person their username and temporary password. They set their own password on first login.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server (embedded database in `.data/`) |
| `npm run create-admin -- <you@dblshot.co> "<Name>"` | Creates the first admin, or resets an admin's password |
| `npm run db:generate` | Generates a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Applies migrations to `DATABASE_URL` |
| `npm run typecheck` | TypeScript check |

## Phone apps (Android and iOS)

`mobile/` is a Capacitor shell that opens https://dblshot-friendlies.vercel.app, so every web deploy reaches the apps instantly. App id: `co.dblshot.friendlies`.

- **Android:** `mobile/dist/Friendlies-android.apk` is a ready-to-install test build. To rebuild:
  `cd mobile && npx cap sync && cd android && JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home ./gradlew assembleDebug`
  For Google Play you need a signed release build (`./gradlew bundleRelease` with a keystore) and a Play Console account ($25 once).
- **iOS:** the Xcode project is in `mobile/ios`. Install Xcode from the App Store, then `cd mobile && npx cap open ios`, pick your Apple Developer team ($99/year) under Signing, and run it on a phone or upload to TestFlight.
- Icons and splash screens come from `mobile/assets/logo.png` (`npx @capacitor/assets generate`).
