import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { getCurrentUser } from "@/lib/auth";
import { SignUpForm } from "./SignUpForm";

export const metadata: Metadata = { title: "Create account · Dblshot Friendlies" };

export default async function SignUpPage() {
  if (await getCurrentUser()) redirect("/");
  return (
    <AuthShell foot={<p>Already have an account? <Link prefetch={false} href="/login" className="btn link">Log in</Link></p>}>
      <SignUpForm />
    </AuthShell>
  );
}
