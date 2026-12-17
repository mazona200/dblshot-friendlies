import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log in · Dblshot Friendlies" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "" } = await searchParams;
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "";
  const u = await getCurrentUser();
  if (u) redirect(u.mustChangePassword ? "/change-password" : safeNext || "/");
  return (
    <AuthShell
      label="Team login"
      title="Welcome back"
      foot={
        <>
          <p>New here? <Link prefetch={false} href="/signup" className="btn link">Create an account</Link></p>
          <p className="muted">Forgot your password? Ask an admin to reset it.</p>
          <p className="muted"><span className="web-only"><Link prefetch={false} href="/download" className="btn link">Get the phone app</Link> · </span><Link prefetch={false} href="/privacy" className="btn link">Privacy</Link></p>
        </>
      }
    >
      <LoginForm next={safeNext} />
    </AuthShell>
  );
}
