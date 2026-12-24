"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isNativeApp, syncStatusBar, nativePlatform, nativePushAvailable, nativePushOs, nativePushPermission, registerNativePush, rememberNativeToken, savedNativeToken } from "@/lib/native";
import { saveNativePushToken } from "@/app/actions";

const HOST = "dblshot-friendlies.vercel.app";

/**
 * Runs once inside the phone app:
 * - marks the page so web-only bits (like "Get the app") hide,
 * - opens links like the office QR (/scan?f=…) on the right screen when the phone camera hands them to the app,
 * - gets Google's QR scanner ready on Android so the first scan is instant.
 */
export function NativeSetup() {
  const router = useRouter();
  useEffect(() => {
    if (!isNativeApp()) return;
    const el = document.documentElement;
    el.classList.add("native");
    el.dataset.platform = nativePlatform();
    void syncStatusBar();

    const open = (url?: string) => {
      if (!url) return;
      try {
        const u = new URL(url);
        if (u.hostname !== HOST && u.origin !== location.origin) return;
        const path = u.pathname + u.search;
        if (path !== location.pathname + location.search) router.push(path);
      } catch {}
    };

    let remove: (() => void) | undefined;
    (async () => {
      try {
        const { App } = await import("@capacitor/app");
        // The launch link stays the same for the whole app session, so open it only once
        // (a reload must never punch again).
        const launch = (await App.getLaunchUrl())?.url;
        let seen: string | null = null;
        try { seen = sessionStorage.getItem("launch-url"); } catch {}
        if (launch && launch !== seen) {
          try { sessionStorage.setItem("launch-url", launch); } catch {}
          open(launch);
        }
        const h = await App.addListener("appUrlOpen", (e) => open(e.url));
        remove = () => h.remove();
      } catch {}
      if (nativePushAvailable()) {
        try {
          const { PushNotifications } = await import("@capacitor/push-notifications");
          // Tapping a notification opens the page it is about.
          const tap = await PushNotifications.addListener("pushNotificationActionPerformed", (e) => {
            const href = (e.notification.data as { href?: unknown } | undefined)?.href;
            if (typeof href === "string" && href.startsWith("/")) router.push(href);
          });
          const prev = remove;
          remove = () => { prev?.(); tap.remove(); };
          // Tokens can change; if notifications are on, quietly re-register and save the current one.
          if (savedNativeToken() && (await nativePushPermission()) === "granted") {
            const r = await registerNativePush(false);
            if ("token" in r && r.token !== savedNativeToken()) {
              const saved = await saveNativePushToken(r.token, `${nativePlatform()} app`, nativePushOs());
              if (!saved?.error) rememberNativeToken(r.token);
            }
          }
        } catch {}
      }
      if (nativePlatform() === "android") {
        try {
          const { BarcodeScanner } = await import("@capacitor-mlkit/barcode-scanning");
          const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
          if (!available) await BarcodeScanner.installGoogleBarcodeScannerModule();
        } catch {}
      }
    })();
    return () => remove?.();
  }, [router]);
  return null;
}
