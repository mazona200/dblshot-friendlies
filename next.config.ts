import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Baked into the page code so an app left open can notice a newer deploy and reload.
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_DEPLOYMENT_ID ?? "dev" },
  // Embedded Postgres used for local development only.
  // Lets the Android emulator (10.0.2.2) load the dev server when testing the phone app.
  allowedDevOrigins: ["10.0.2.2"],
  serverExternalPackages: ["@electric-sql/pglite", "web-push"],
  // Profile photos and sick-note uploads go through server actions; Vercel caps a request at 4.5 MB.
  // Pages just visited show at once when you go back or switch tabs (30 s); prefetched tabs stay 2 min.
  // Anything you change (punch, request…) refreshes them right away.
  experimental: { serverActions: { bodySizeLimit: "4mb" }, staleTimes: { dynamic: 30, static: 120 } },
  // PGlite (26 MB) only runs on a laptop without DATABASE_URL. Keep it out of the live server bundle so cold starts are quicker.
  outputFileTracingExcludes: { "/*": ["./node_modules/@electric-sql/pglite/**/*", "./.data/**/*", "./mobile/**/*"] },
  // The home-screen icon route reads the logo from disk.
  outputFileTracingIncludes: { "/api/letter/[id]": ["./public/brand/word-navy.png"], "/app-icon/[size]": ["./public/brand/mark-512.png"], "/app-icon/feature": ["./public/brand/mark-512.png", "./public/brand/word-white.png"] },
  // Serve the Android app file so phones recognise and install it.
  async headers() {
    return [{
      source: "/downloads/:file*.apk",
      headers: [
        { key: "Content-Type", value: "application/vnd.android.package-archive" },
        { key: "Content-Disposition", value: 'attachment; filename="dblshot-friendlies.apk"' },
      ],
    }];
  },
};

export default nextConfig;
