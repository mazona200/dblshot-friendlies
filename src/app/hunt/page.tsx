import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/Brand";
import { getCurrentUser } from "@/lib/auth";
import { HuntClaim } from "./HuntClaim";

export const metadata: Metadata = { title: "Office hunt · Dblshot Friendlies" };

export default async function HuntPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c = "" } = await searchParams;
  const u = await getCurrentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(`/hunt?c=${c}`)}`);
  if (u.mustChangePassword) redirect("/change-password");
  return (
    <div className="auth-wrap">
      <div className="auth">
        <Brand />
        <HuntClaim code={c} />
      </div>
    </div>
  );
}
