import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/Brand";
import { getCurrentUser } from "@/lib/auth";
import { DeleteAccountForm } from "./DeleteAccountForm";

export const metadata: Metadata = { title: "Delete account · Dblshot Friendlies" };

export default async function DeleteAccountPage() {
  const u = await getCurrentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent("/account/delete")}`);
  return (
    <div className="auth-wrap">
      <div className="auth">
        <Brand />
        <div className="slip">
          <div className="slip-head">
            <span className="label">Account</span>
            <h2>Delete my account</h2>
            <p className="muted">This permanently removes {u.email ?? "your account"} and your requests, punches, notifications and points. It can&apos;t be undone.</p>
          </div>
          <DeleteAccountForm />
        </div>
        <p className="muted" style={{ textAlign: "center", fontSize: ".9rem" }}><Link prefetch={false} href="/" className="btn link">Keep my account</Link></p>
      </div>
    </div>
  );
}
