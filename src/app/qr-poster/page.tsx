import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";

export const metadata: Metadata = { title: "Punch-in QR · Dblshot Friendlies" };

/** Printable A4 punch-in poster: logo, one line, the code. Admins only. */
export default async function QrPoster() {
  const u = await requireUser();
  if (!u.isAdmin) redirect("/");
  const s = await getSettings();
  if (!s.fixedQrCode) redirect("/settings");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const svg = await QRCode.toString(`${origin}/scan?f=${encodeURIComponent(s.fixedQrCode)}`, { type: "svg", margin: 0, errorCorrectionLevel: "H", color: { dark: "#1F3465", light: "#FFFFFF" } });
  return (
    <div className="poster-page">
      <div className="poster-tools no-print">
        <span>Print on A4, or download the code to use in your own design.</span>
        <a className="btn sm" href="/qr-poster/download?format=png">Download PNG</a>
        <a className="btn sm" href="/qr-poster/download?format=svg">Download SVG</a>
      </div>
      <main className="poster">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="poster-logo" src="/brand/word-navy.png" alt="Dblshot" />
        <div className="poster-rule" aria-hidden="true" />
        <p className="poster-title">Attendance</p>
        <div className="poster-qr" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="poster-caption">Scan to punch in or out</p>
      </main>
    </div>
  );
}
