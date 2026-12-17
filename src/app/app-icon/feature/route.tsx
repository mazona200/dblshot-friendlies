import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

/** Google Play "feature graphic" (1024×500): navy banner with the Dblshot mark and app name. */
export async function GET() {
  const mark = await readFile(path.join(process.cwd(), "public", "brand", "mark-512.png"));
  const word = await readFile(path.join(process.cwd(), "public", "brand", "word-white.png"));
  const m = `data:image/png;base64,${mark.toString("base64")}`;
  const w = `data:image/png;base64,${word.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 48, background: "linear-gradient(135deg, #22397A 0%, #1F3465 55%, #142246 100%)" }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={m} width={210} height={210} />
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={w} width={330} height={80} />
          <div style={{ display: "flex", fontSize: 64, fontWeight: 800, color: "#FCB912", letterSpacing: -2 }}>Friendlies</div>
          <div style={{ display: "flex", fontSize: 28, color: "#C9D1E6" }}>Attendance · Time off · Approvals</div>
        </div>
      </div>
    ),
    { width: 1024, height: 500 },
  );
}
