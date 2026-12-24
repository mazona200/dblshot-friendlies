"use client";

// Bridges to the phone app (Capacitor). Everything here is a no-op in a normal browser,
// and the plugin code is only downloaded when running inside the app.

type CapWindow = { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } };

export function isNativeApp() {
  if (typeof window === "undefined") return false;
  return (window as unknown as CapWindow).Capacitor?.isNativePlatform?.() === true;
}

export function nativePlatform(): "android" | "ios" | "web" {
  if (!isNativeApp()) return "web";
  const p = (window as unknown as CapWindow).Capacitor?.getPlatform?.();
  return p === "ios" ? "ios" : p === "android" ? "android" : "web";
}

/** White clock and battery icons over the dark look, dark ones when someone picked the light theme. */
export async function syncStatusBar() {
  if (!isNativeApp()) return;
  const theme = document.querySelector<HTMLElement>(".app-shell")?.dataset.theme ?? "dark";
  const light = theme === "light" || (theme === "auto" && window.matchMedia("(prefers-color-scheme: light)").matches);
  try {
    const { SystemBars, SystemBarsStyle } = await import("@capacitor/core");
    await SystemBars.setStyle({ style: light ? SystemBarsStyle.Light : SystemBarsStyle.Dark });
  } catch {}
}

/** A short buzz: "success" after a punch, "error" when something failed, "tap" for a light tick. */
export async function buzz(kind: "success" | "error" | "tap" = "tap") {
  if (!isNativeApp()) {
    try { navigator.vibrate?.(kind === "error" ? [40, 60, 40] : 25); } catch {}
    return;
  }
  try {
    const { Haptics, NotificationType, ImpactStyle } = await import("@capacitor/haptics");
    if (kind === "tap") await Haptics.impact({ style: ImpactStyle.Light });
    else await Haptics.notification({ type: kind === "success" ? NotificationType.Success : NotificationType.Error });
  } catch {}
}

export type ScanOutcome = { ok: true; path: string } | { ok: false; error: string } | { ok: false; cancelled: true };

/** Opens the phone's QR scanner and turns an office QR into an in-app path like /scan?f=…. */
export async function scanOfficeQr(): Promise<ScanOutcome> {
  if (nativePlatform() === "ios") {
    // iPhone: Capacitor's official scanner (full-screen camera with a cancel button).
    try {
      const { CapacitorBarcodeScanner, CapacitorBarcodeScannerTypeHint } = await import("@capacitor/barcode-scanner");
      const r = await CapacitorBarcodeScanner.scanBarcode({ hint: CapacitorBarcodeScannerTypeHint.QR_CODE, scanInstructions: "Point at the office QR code", scanButton: false });
      if (!r?.ScanResult) return { ok: false, cancelled: true };
      return toPath(r.ScanResult);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/cancel/i.test(msg)) return { ok: false, cancelled: true };
      if (/permission|denied|authori[sz]/i.test(msg)) return { ok: false, error: "Allow camera access for Friendlies in Settings to scan the office QR." };
      return { ok: false, error: "Couldn't open the scanner. Try again." };
    }
  }
  try {
    const { BarcodeScanner, BarcodeFormat } = await import("@capacitor-mlkit/barcode-scanning");
    if (nativePlatform() === "android") {
      // Google's scanner needs no camera permission, but may need a one-time download.
      const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
      if (!available) {
        await BarcodeScanner.installGoogleBarcodeScannerModule();
        return { ok: false, error: "The scanner is being set up. Try again in a few seconds." };
      }
    } else {
      const { camera } = await BarcodeScanner.requestPermissions();
      if (camera !== "granted" && camera !== "limited") return { ok: false, error: "Allow camera access for Friendlies in Settings to scan the office QR." };
    }
    const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.QrCode] });
    const raw = barcodes[0]?.rawValue ?? "";
    if (!raw) return { ok: false, cancelled: true };
    return toPath(raw);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/cancel/i.test(msg)) return { ok: false, cancelled: true };
    return { ok: false, error: "Couldn't open the scanner. Try again." };
  }
}

function toPath(raw: string): ScanOutcome {
  try {
    const u = new URL(raw, location.origin);
    const sameSite = u.origin === location.origin || u.hostname === "dblshot-friendlies.vercel.app";
    if (sameSite && (u.pathname === "/scan" || u.pathname.startsWith("/hunt"))) return { ok: true, path: u.pathname + u.search };
  } catch {}
  return { ok: false, error: "That isn't the office QR code." };
}

// ---------------- notifications in the phone app (Firebase) ----------------

/** Same prefixes the server uses for app devices (src/lib/push.ts): Apple on iPhone, Firebase on Android. */
export const nativePushPrefix = () => (nativePlatform() === "ios" ? "apns:" : "fcm:");
export const nativePushOs = (): "ios" | "android" => (nativePlatform() === "ios" ? "ios" : "android");
const TOKEN_KEY = "fcm-token";

type CapPlugins = { Capacitor?: { isPluginAvailable?: (name: string) => boolean } };

/** False in the browser, and in app versions built before notifications were added. */
export function nativePushAvailable() {
  return isNativeApp() && (window as unknown as CapPlugins).Capacitor?.isPluginAvailable?.("PushNotifications") === true;
}

export function savedNativeToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function rememberNativeToken(token: string | null) {
  try { if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY); } catch {}
}

export async function nativePushPermission(): Promise<"granted" | "denied" | "prompt"> {
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const { receive } = await PushNotifications.checkPermissions();
  return receive === "granted" ? "granted" : receive === "denied" ? "denied" : "prompt";
}

/** Asks for permission if needed and returns this phone's Firebase token. */
export async function registerNativePush(ask: boolean): Promise<{ token: string } | { error: "denied" | "failed"; detail?: string }> {
  const { PushNotifications } = await import("@capacitor/push-notifications");
  let { receive } = await PushNotifications.checkPermissions();
  if (receive !== "granted" && ask) receive = (await PushNotifications.requestPermissions()).receive;
  if (receive !== "granted") return { error: "denied" };
  if (nativePlatform() === "android") {
    await PushNotifications.createChannel({ id: "updates", name: "Requests and approvals", description: "When a request is approved, declined or needs you", importance: 4, visibility: 1, vibration: true }).catch(() => {});
  }
  return new Promise((resolve) => {
    const handles: { remove: () => Promise<void> }[] = [];
    const done = (r: { token: string } | { error: "denied" | "failed"; detail?: string }) => { clearTimeout(timer); handles.forEach((h) => h.remove()); resolve(r); };
    const timer = setTimeout(() => done({ error: "failed", detail: "timeout" }), 20000);
    (async () => {
      handles.push(await PushNotifications.addListener("registration", (t) => done({ token: t.value })));
      handles.push(await PushNotifications.addListener("registrationError", (e) => done({ error: "failed", detail: e.error })));
      try { await PushNotifications.register(); } catch (e) { done({ error: "failed", detail: e instanceof Error ? e.message : String(e) }); }
    })();
  });
}

export async function unregisterNativePush() {
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    await PushNotifications.unregister();
  } catch {}
}
