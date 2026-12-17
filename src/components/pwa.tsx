"use client";

import { useEffect, useState } from "react";
import { removePushSubscription, saveNativePushToken, savePushSubscription, sendTestPush, syncPushSubscription } from "@/app/actions";
import { isNativeApp, nativePushAvailable, nativePushPermission, nativePushOs, nativePushPrefix, registerNativePush, rememberNativeToken, savedNativeToken, unregisterNativePush } from "@/lib/native";
import { emitToast } from "./toast";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

/** Registers the service worker once per page load. */
export function PwaSetup() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // In development the worker would cache changing files, so it's opt-in with ?sw=1.
    if (process.env.NODE_ENV !== "production") {
      try { if (location.search.includes("sw=1")) sessionStorage.setItem("sw", "1"); if (!sessionStorage.getItem("sw")) return; } catch { return; }
    }
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);

  // Apps left open in the background keep the old code. When the app comes back
  // to the front and a newer version is live, reload it (unless the person is typing).
  useEffect(() => {
    const mine = process.env.NEXT_PUBLIC_BUILD;
    if (!mine || mine === "dev") return;
    let last = 0;
    const check = async () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 60_000) return;
      last = Date.now();
      try {
        const { id } = await (await fetch("/api/version", { cache: "no-store" })).json();
        const typing = document.activeElement?.matches("input, textarea, select");
        if (id && id !== "dev" && id !== mine && !typing) location.reload();
      } catch { /* offline: try next time */ }
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => { document.removeEventListener("visibilitychange", check); window.removeEventListener("focus", check); };
  }, []);
  return null;
}

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Device";
  const br = /Edg\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${os} · ${br}`;
}

export type PushState = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on" | "busy" | "no-key" | "app-update";

export function usePush() {
  const [state, setState] = useState<PushState>("loading");
  useEffect(() => {
    let live = true;
    (async () => {
      let next: PushState;
      if (isNativeApp()) {
        // Inside the phone app: native notifications through Firebase.
        if (!nativePushAvailable()) next = "app-update";
        else {
          const perm = await nativePushPermission().catch(() => "prompt" as const);
          next = perm === "denied" ? "denied" : perm === "granted" && savedNativeToken() ? "on" : "off";
        }
      } else if (!VAPID) next = "no-key";
      else if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) next = isIos() && !isStandalone() ? "ios-install" : "unsupported";
      else if (Notification.permission === "denied") next = "denied";
      else {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        next = sub ? "on" : "off";
        // Make sure the server still has this device (it drops dead ones, and the browser can rotate it).
        if (sub) syncPushSubscription(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }, deviceLabel()).catch(() => {});
      }
      if (live) setState(next);
    })();
    return () => { live = false; };
  }, []);

  async function enable() {
    setState("busy");
    if (isNativeApp()) {
      try {
        const r = await registerNativePush(true);
        if ("error" in r) {
          if (r.error === "denied") { setState("denied"); return; }
          console.error("native push registration failed", r.detail);
          emitToast({ error: "Couldn't turn on notifications. Check your connection and try again." });
          setState("off");
          return;
        }
        const saved = await saveNativePushToken(r.token, deviceLabel(), nativePushOs());
        if (!saved?.error) rememberNativeToken(r.token);
        emitToast(saved);
        setState(saved?.error ? "off" : "on");
      } catch {
        emitToast({ error: "Couldn't turn on notifications. Try again." });
        setState("off");
      }
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID) }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const r = await savePushSubscription(json, deviceLabel());
      emitToast(r);
      setState(r?.error ? "off" : "on");
    } catch {
      emitToast({ error: "Couldn't turn on notifications on this device. Try again, or use another browser." });
      setState("off");
    }
  }
  async function disable() {
    setState("busy");
    if (isNativeApp()) {
      const token = savedNativeToken();
      if (token) await removePushSubscription(nativePushPrefix() + token).catch(() => {});
      await unregisterNativePush();
      rememberNativeToken(null);
      emitToast({ ok: "Notifications are off for this phone." });
      setState("off");
      return;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
      emitToast({ ok: "Notifications are off for this device." });
    } finally {
      setState("off");
    }
  }
  return { state, enable, disable };
}

/** Settings-style card for the Notifications page. */
export function PushCard() {
  const { state, enable, disable } = usePush();
  const msg: Record<PushState, string> = {
    loading: "Checking this device…",
    "no-key": "Phone notifications aren't set up on the server yet.",
    unsupported: "This browser can't show notifications. Try Chrome, Edge, Firefox or Safari.",
    "ios-install": "On iPhone, add Friendlies to your Home Screen first: tap the Share button, then “Add to Home Screen”. Open it from there and turn notifications on.",
    denied: "Notifications are blocked for this site. Allow them in your browser or phone settings, then come back.",
    off: "Get a notification on this device when a request is approved, declined, or needs your decision.",
    on: "This device gets a notification when a request moves or needs you.",
    busy: "One moment…",
    "app-update": "Notifications aren't in this version of the app yet. They're coming in the next update.",
  };
  return (
    <div className="card block">
      <div className="block-head">
        <h2>Phone notifications</h2>
        {state === "on" ? <span className="pill s-approved">On for this device</span> : state === "off" ? <span className="pill s-withdrawn">Off</span> : null}
      </div>
      <p className="muted">{msg[state]}</p>
      {state === "off" || state === "busy" ? (
        <div><button type="button" className="btn primary" onClick={enable} disabled={state === "busy"}>Turn on notifications <span className="arr" aria-hidden="true">→</span></button></div>
      ) : null}
      {state === "on" ? (
        <div className="row-wrap">
          <button type="button" className="btn ok sm" onClick={async () => emitToast(await sendTestPush())}>Send test notification</button>
          <button type="button" className="btn sm" onClick={disable}>Turn off on this device</button>
        </div>
      ) : null}
      <p className="hint">Turn it on separately on each phone or computer you use.</p>
    </div>
  );
}

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Home-page nudge: install the app, then turn on notifications. Dismissible. */
export function AppBanner() {
  const { state, enable } = usePush();
  const [install, setInstall] = useState<BIP | null>(null);
  const [mode, setMode] = useState<"none" | "install-ios" | "install" | "push">("none");
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const onBip = (e: Event) => { e.preventDefault(); setInstall(e as BIP); };
    window.addEventListener("beforeinstallprompt", onBip);
    let dismissed = false;
    try { dismissed = localStorage.getItem("banner-dismissed") === "1"; } catch {}
    const t = setTimeout(() => setHidden(dismissed), 0);
    return () => { window.removeEventListener("beforeinstallprompt", onBip); clearTimeout(t); };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      if (isNativeApp()) setMode(state === "off" ? "push" : "none");
      else if (!isStandalone() && install) setMode("install");
      else if (!isStandalone() && isIos()) setMode("install-ios");
      else if (state === "off") setMode("push");
      else setMode("none");
    }, 0);
    return () => clearTimeout(t);
  }, [install, state]);

  if (hidden || mode === "none") return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem("banner-dismissed", "1"); } catch {} };

  return (
    <div className="app-banner" data-mode={mode}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/app-icon/192" alt="" width={44} height={44} />
      <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
        <strong>{mode === "push" ? "Get notified on this device" : "Put Friendlies on your home screen"}</strong>
        <span className="muted">
          {mode === "push"
            ? "Hear the moment a request is approved or needs you."
            : mode === "install-ios"
              ? "Tap Share, then “Add to Home Screen”. Then turn on notifications inside the app."
              : "Opens like an app, one tap to punch in."}
        </span>
      </div>
      <div className="row-wrap" style={{ gap: 6, justifyContent: "flex-end" }}>
        {mode === "install" ? (
          <button type="button" className="btn ok sm" onClick={async () => { await install?.prompt(); setInstall(null); }}>Install</button>
        ) : mode === "push" ? (
          <button type="button" className="btn ok sm" onClick={enable}>Turn on</button>
        ) : null}
        <button type="button" className="btn sm" onClick={dismiss} aria-label="Dismiss">Not now</button>
      </div>
    </div>
  );
}

/**
 * On Home: keeps this device registered, and asks people who get no notifications anywhere to turn them on.
 * Hidden once they're on, or for a week after "Not now".
 */
export function PushNudge({ hasDevice }: { hasDevice: boolean }) {
  const { state, enable } = usePush();
  // Snoozed for a week after "Not now". Nothing renders until the device check finishes, so server and client agree.
  const [hidden, setHidden] = useState(() => {
    try { return typeof window !== "undefined" && Number(localStorage.getItem("push-nudge") ?? 0) > Date.now(); } catch { return false; }
  });
  if (hasDevice || hidden || !["off", "ios-install", "denied", "busy"].includes(state)) return null;
  const later = () => { try { localStorage.setItem("push-nudge", String(Date.now() + 7 * 86_400_000)); } catch {} setHidden(true); };
  const text =
    state === "ios-install" ? "On iPhone: tap Share, then “Add to Home Screen”. Open Friendlies from the new icon and turn notifications on there."
    : state === "denied" ? "Notifications are blocked for Friendlies. Allow them in your phone or browser settings, then come back."
    : "You'll miss approvals, reminders and punch-in alerts without them.";
  return (
    <div className="push-nudge" role="status">
      <span className="push-nudge-ico" aria-hidden="true">🔔</span>
      <span className="push-nudge-txt"><strong>Turn on notifications</strong><small>{text}</small></span>
      <span className="push-nudge-act">
        {state === "off" || state === "busy" ? <button type="button" className="btn primary sm" onClick={enable} disabled={state === "busy"}>{state === "busy" ? "…" : "Turn on"}</button> : null}
        <button type="button" className="btn sm ghost" onClick={later}>Not now</button>
      </span>
    </div>
  );
}
