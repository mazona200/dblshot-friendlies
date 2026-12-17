"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

function cairoClock() {
  return new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date());
}
function cairoDay() {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "long" }).format(new Date());
}

/** Full-screen rotating QR for the office tablet or TV. */
export function KioskScreen({ kioskKey }: { kioskKey: string }) {
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");
  const [clock, setClock] = useState("");
  const [day, setDay] = useState("");
  const [left, setLeft] = useState(30);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/kiosk?k=${encodeURIComponent(kioskKey)}`, { cache: "no-store" });
        const data = await res.json();
        if (!alive) return;
        if (!res.ok) { setError(data.error ?? "This screen can't load a code."); return; }
        setError("");
        setSvg(await QRCode.toString(data.url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#1A1F33", light: "#FFFFFF" } }));
        setLeft(Math.round(data.refreshInMs / 1000));
        timer = setTimeout(load, Math.max(1000, data.refreshInMs + 300));
      } catch {
        if (!alive) return;
        setError("No internet connection. Retrying…");
        timer = setTimeout(load, 5000);
      }
    };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [kioskKey]);

  useEffect(() => {
    const tick = () => { setClock(cairoClock()); setDay(cairoDay()); setLeft((n) => (n > 0 ? n - 1 : 0)); };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // Keep a tablet awake while the QR is on screen.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const get = () => nav.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {});
    get();
    const onVis = () => { if (document.visibilityState === "visible") get(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { document.removeEventListener("visibilitychange", onVis); lock?.release().catch(() => {}); };
  }, []);

  return (
    <div className="kiosk-body">
      <div className="kiosk-text">
        <span className="label">{day}</span>
        <div className="kiosk-clock num" suppressHydrationWarning>{clock}</div>
        <h1 className="kiosk-title">Scan to punch in or out</h1>
        <ol className="kiosk-steps">
          <li>Open your phone&apos;s camera</li>
          <li>Point it at the code</li>
          <li>Tap the link — you&apos;re in</li>
        </ol>
      </div>
      <div className="kiosk-qr-wrap">
        {error ? <p className="msg bad">{error}</p> : null}
        <div className="kiosk-qr" aria-label="Punch-in QR code" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="kiosk-timer"><span style={{ width: `${(left / 30) * 100}%` }} /></div>
        <p className="muted" style={{ fontSize: ".9rem" }}>New code in {left}s · a photo of this code stops working within minutes</p>
      </div>
    </div>
  );
}
