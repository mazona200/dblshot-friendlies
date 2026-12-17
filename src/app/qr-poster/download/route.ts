import QRCode from "qrcode";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";

/** Downloads the fixed punch-in QR as a print-quality PNG or an SVG. Admins only. */
export async function GET(req: Request) {
  const u = await getCurrentUser();
  if (!u || !u.isAdmin) return new Response("Not allowed", { status: 403 });
  const s = await getSettings();
  if (!s.fixedQrCode) return new Response("Create the QR poster in Settings first.", { status: 404 });
  const url = new URL(req.url);
  const target = `${url.origin}/scan?f=${encodeURIComponent(s.fixedQrCode)}`;
  const opts = { margin: 2, errorCorrectionLevel: "H" as const, color: { dark: "#1F3465", light: "#FFFFFF" } };
  const headers = { "Cache-Control": "no-store" };

  if (url.searchParams.get("format") === "svg") {
    const svg = await QRCode.toString(target, { ...opts, type: "svg" });
    return new Response(svg, { headers: { ...headers, "Content-Type": "image/svg+xml", "Content-Disposition": 'attachment; filename="dblshot-punch-in-qr.svg"' } });
  }
  const png = await QRCode.toBuffer(target, { ...opts, type: "png", width: 2048 });
  return new Response(new Uint8Array(png), { headers: { ...headers, "Content-Type": "image/png", "Content-Disposition": 'attachment; filename="dblshot-punch-in-qr.png"' } });
}
