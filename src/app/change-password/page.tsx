import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { requireUser } from "@/lib/auth";
import { ChangePasswordForm } from "./ChangePasswordForm";

export const metadata: Metadata = { title: "Change password · Dblshot Friendlies" };

export default async function ChangePasswordPage() {
  const u = await requireUser({ allowMustChange: true });
  return (
    <div className="auth-wrap">
      <div className="auth">
        <Brand />
        <div className="slip">
          <div className="slip-head">
            <span className="label">{u.mustChangePassword ? "First login" : "Account"}</span>
            <h2>{u.mustChangePassword ? `Hi ${u.name.split(" ")[0]}, pick your password` : "Change your password"}</h2>
            <p className="muted">
              {u.mustChangePassword
                ? "Replace the temporary password HR gave you with one only you know."
                : "At least 8 characters, with letters and numbers."}
            </p>
          </div>
          <ChangePasswordForm first={u.mustChangePassword} />
        </div>
        {!u.mustChangePassword ? (
          <p style={{ textAlign: "center" }}><Link prefetch={false} href="/" className="btn link">Back to Friendlies</Link></p>
        ) : null}
      </div>
    </div>
  );
}
