import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/Brand";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { ScanPunch } from "./ScanPunch";

export const metadata: Metadata = { title: "Punch · Dblshot Friendlies" };

export default async function ScanPage({ searchParams }: { searchParams: Promise<{ t?: string; f?: string }> }) {
  const { t = "", f = "" } = await searchParams;
  const u = await getCurrentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(f ? `/scan?f=${f}` : `/scan?t=${t}`)}`);
  if (u.mustChangePassword) redirect("/change-password");
  const s = await getSettings();
  return (
    <div className="auth-wrap">
      <div className="auth">
        <Brand />
        <ScanPunch token={t} fixed={f} name={u.name.split(" ")[0]} needLocation={s.enforceLocation} />
      </div>
    </div>
  );
}
