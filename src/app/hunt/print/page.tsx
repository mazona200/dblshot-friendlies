import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Hunt sticker · Dblshot Friendlies" };

/** A printable QR sticker for one hunt item. */
export default async function HuntPrint({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const u = await requireUser();
  if (!u.isAdmin && !u.isHr) redirect("/break");
  const id = Number((await searchParams).id);
  const db = await getDb();
  const [it] = Number.isFinite(id) ? await db.select().from(schema.huntItems).where(eq(schema.huntItems.id, id)).limit(1) : [];
  if (!it) redirect("/break");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const svg = await QRCode.toString(`${origin}/hunt?c=${encodeURIComponent(it.code)}`, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#1A1F33", light: "#FFFFFF" } });
  return (
    <div className="sticker-page">
      <div className="sticker">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mark.png" alt="" width={40} height={40} />
        <b>You found something! 🔎</b>
        <div className="sticker-qr" dangerouslySetInnerHTML={{ __html: svg }} />
        <span>Scan with your phone camera</span>
        <small>Dblshot Friendlies · Office hunt · round {it.round}</small>
      </div>
      <p className="hint no-print">Print this page (Cmd/Ctrl + P), cut out the sticker and tape it to the {it.name}. Starting a new round makes this sticker stop working.</p>
    </div>
  );
}
