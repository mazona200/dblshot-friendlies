import type { Metadata } from "next";
import { Brand } from "@/components/Brand";
import { getSettings } from "@/lib/data";
import { KioskScreen } from "./KioskScreen";

export const metadata: Metadata = { title: "Punch in · Dblshot Friendlies" };

export default async function KioskPage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const { k = "" } = await searchParams;
  const s = await getSettings();
  const valid = !!s.kioskKey && k === s.kioskKey;
  return (
    <div className="kiosk">
      <Brand />
      {valid ? (
        <KioskScreen kioskKey={k} />
      ) : (
        <div className="card block" style={{ maxWidth: 460, textAlign: "center" }}>
          <h2>This QR screen link isn&apos;t valid</h2>
          <p className="muted">An admin can open a fresh link from Settings → Office QR screen.</p>
        </div>
      )}
    </div>
  );
}
