"use client";
/* eslint-disable @next/next/no-img-element */

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removeAvatar, saveAvatar } from "@/app/actions";
import { emitToast } from "./toast";
import { initials } from "./Brand";

/** Crop the middle square of a picture and shrink it to 320 px, so uploads are tiny. */
async function squareThumb(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const size = 320;
    const c = document.createElement("canvas");
    c.width = size; c.height = size;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    const webp = await new Promise<Blob | null>((res) => c.toBlob(res, "image/webp", 0.85));
    if (webp && webp.type === "image/webp") return webp;
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.85));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoUpload({ name, photo }: { name: string; photo: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const shown = preview ?? photo;

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) { emitToast({ error: "Pick a photo (JPG, PNG or HEIC)." }); return; }
    let blob: Blob;
    try { blob = await squareThumb(f); } catch { emitToast({ error: "Couldn't read that photo. Try another one." }); return; }
    setPreview(URL.createObjectURL(blob));
    const fd = new FormData();
    fd.set("photo", new File([blob], blob.type === "image/webp" ? "photo.webp" : "photo.jpg", { type: blob.type }));
    start(async () => {
      const r = await saveAvatar(fd);
      emitToast(r);
      if (r?.ok) router.refresh(); else setPreview(null);
    });
  }

  return (
    <div className="photo-up">
      <button type="button" className="photo-big" onClick={() => input.current?.click()} aria-label="Change profile photo" disabled={pending}>
        {shown ? <img src={shown} alt="" /> : <span>{initials(name)}</span>}
        <span className="photo-cam" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18"><path d="M9 4 7.5 6H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-2.5L15 4H9Zm3 5a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" fill="currentColor" /></svg>
        </span>
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={onPick} />
      <div className="row-wrap" style={{ justifyContent: "center" }}>
        <button type="button" className="btn primary" onClick={() => input.current?.click()} disabled={pending}>{pending ? "Saving…" : shown ? "Change photo" : "Add a photo"}</button>
        {photo ? (
          <button type="button" className="btn" disabled={pending} onClick={() => start(async () => { const r = await removeAvatar(); emitToast(r); setPreview(null); router.refresh(); })}>Remove</button>
        ) : null}
      </div>
      <p className="hint" style={{ textAlign: "center" }}>Shown next to your name around Friendlies. We keep a small square version.</p>
    </div>
  );
}
