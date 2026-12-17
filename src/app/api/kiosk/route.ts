import { getSettings } from "@/lib/data";
import { currentQrToken, QR_WINDOW_MS } from "@/lib/qr";

/** Gives the office QR screen its current code. Needs the screen's key, not a login. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const key = url.searchParams.get("k") ?? "";
  const s = await getSettings();
  if (!s.kioskKey || !s.kioskSecret || key !== s.kioskKey) return Response.json({ error: "This QR screen link is no longer valid." }, { status: 403 });
  const token = currentQrToken(s.kioskSecret);
  const next = QR_WINDOW_MS - (Date.now() % QR_WINDOW_MS);
  return Response.json(
    { url: `${url.origin}/scan?t=${encodeURIComponent(token)}`, refreshInMs: next },
    { headers: { "Cache-Control": "no-store" } },
  );
}
