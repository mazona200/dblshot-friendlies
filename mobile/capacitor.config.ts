import type { CapacitorConfig } from "@capacitor/cli";

// The app is a native shell around the live site, so every web deploy
// reaches the phone app immediately with no store update.
const config: CapacitorConfig = {
  appId: "co.dblshot.friendlies",
  appName: "Friendlies",
  webDir: "www", // offline fallback only
  server: {
    // CAP_SERVER_URL=http://10.0.2.2:3000 points a test build at the local dev server.
    url: process.env.CAP_SERVER_URL || "https://dblshot-friendlies.vercel.app",
    cleartext: Boolean(process.env.CAP_SERVER_URL),
    errorPath: "index.html",
  },
  backgroundColor: "#F4F5EF",
  android: {
    backgroundColor: "#F4F5EF",
    // Android scans with Google's scanner (ML Kit); the official scanner is only for iPhone.
    includePlugins: ["@capacitor/app", "@capacitor/haptics", "@capacitor/splash-screen", "@capacitor/push-notifications", "@capacitor-mlkit/barcode-scanning"],
    allowMixedContent: false,
  },
  plugins: {
    PushNotifications: { presentationOptions: ["badge", "sound", "alert"] },
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      launchFadeOutDuration: 250,
      backgroundColor: "#F4F5EF",
      showSpinner: false,
      androidScaleType: "CENTER_INSIDE",
      splashFullScreen: false,
      splashImmersive: false,
    },
    // Dark status-bar icons over the light cream app; the site already handles safe areas.
    SystemBars: { style: "LIGHT", insetsHandling: "css", initialViewportFitValueHint: "cover" },
  },
  ios: {
    backgroundColor: "#F4F5EF",
    includePlugins: ["@capacitor/app", "@capacitor/haptics", "@capacitor/splash-screen", "@capacitor/push-notifications", "@capacitor/barcode-scanner"],
    contentInset: "never",
    limitsNavigationsToAppBoundDomains: false,
  },
};

export default config;
