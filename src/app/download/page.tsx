import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { DownloadChoice } from "./DownloadChoice";

export const metadata: Metadata = { title: "Get the app · Dblshot Friendlies" };

/** Public download page for the phone app. */
export default function DownloadPage() {
  return (
    <div className="auth-wrap">
      <div className="auth dl">
        <Brand />
        <div className="slip">
          <div className="slip-head">
            <span className="label">Phone app</span>
            <h2>Get Friendlies</h2>
          </div>
          <DownloadChoice />
        </div>
        <p className="muted" style={{ textAlign: "center", fontSize: ".9rem" }}>
          <Link prefetch={false} href="/login" className="btn link">Back to login</Link>
        </p>
      </div>
    </div>
  );
}
