"use client";

import { useRef, useState } from "react";
import { attachRequestDocument, removeRequestDocument } from "@/app/actions";
import { useToastAction } from "./toast";

const MAX = 3.5 * 1024 * 1024;

/** Big phone photos are shrunk (longest side 2000 px, JPEG) so they upload fast; PDFs go as they are. */
export async function prepareDocument(file: File): Promise<File | { error: string }> {
  if (file.type === "application/pdf") return file.size > MAX ? { error: "That PDF is over 3.5 MB. Try a smaller scan or a photo." } : file;
  if (!file.type.startsWith("image/")) return { error: "Use a photo or a PDF." };
  if (file.size <= 1.5 * 1024 * 1024 && file.type !== "image/heic" && file.type !== "image/heif") return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.82));
    if (!blob) return { error: "Couldn't read that photo." };
    if (blob.size > MAX) return { error: "That photo is still too big. Try a closer, simpler shot." };
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return { error: "Couldn't read that file. Try a JPG, PNG or PDF." };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** File field inside the request form (name="document"). Optional. */
export function DocField({ label = "Doctor's note", hint = "Optional. A photo or PDF, up to 3.5 MB. Only you, HR, the CEO and admins can open it." }: { label?: string; hint?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    setErr(null);
    const f = e.target.files?.[0];
    if (!f) { setName(null); return; }
    const ready = await prepareDocument(f);
    if ("error" in ready) { setErr(ready.error); e.target.value = ""; setName(null); return; }
    if (ready !== f) { const dt = new DataTransfer(); dt.items.add(ready); e.target.files = dt.files; }
    setName(`${ready.name} · ${Math.max(1, Math.round(ready.size / 1024))} KB`);
  }
  return (
    <div className="field doc-field">
      <span>{label} <span className="opt">(optional)</span></span>
      <label className="doc-drop">
        <input ref={ref} type="file" name="document" accept="image/*,application/pdf" onChange={onPick} />
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M16.5 6.5 9 14a2 2 0 1 0 2.8 2.8l7.8-7.7a4 4 0 0 0-5.6-5.7L6 11.3a6 6 0 1 0 8.5 8.5l6.3-6.3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        <span>{name ?? "Attach a photo or PDF"}</span>
        {name ? <button type="button" className="btn sm" onClick={(e) => { e.preventDefault(); if (ref.current) ref.current.value = ""; setName(null); }}>Remove</button> : null}
      </label>
      {err ? <p className="msg bad" role="alert">{err}</p> : <p className="hint">{hint}</p>}
    </div>
  );
}

/** On a request you already sent: view, replace or remove its document, or add one. */
export function RequestDoc({ id, doc, canEdit, sick }: { id: number; doc: { filename: string; size: number } | null; canEdit: boolean; sick: boolean }) {
  const [, attach] = useToastAction(attachRequestDocument);
  const [, remove] = useToastAction(removeRequestDocument);
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const ready = await prepareDocument(f);
    if ("error" in ready) { e.target.value = ""; alert(ready.error); return; }
    const fd = new FormData();
    fd.set("id", String(id));
    fd.set("document", ready);
    setBusy(true);
    await attach(fd);
    setBusy(false);
    e.target.value = "";
  }

  if (!doc && (!canEdit || !sick)) return null;
  return (
    <div className="req-doc">
      {doc ? (
        <>
          <a className="doc-chip" href={`/api/doc/${id}`} target="_blank" rel="noreferrer">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm7 1.5V9h5.5L13 3.5Z" fill="currentColor" /></svg>
            {doc.filename} <small>· {Math.max(1, Math.round(doc.size / 1024))} KB</small>
          </a>
          {canEdit ? (
            <form ref={form} action={remove}>
              <input type="hidden" name="id" value={id} />
              <button type="submit" className="btn sm">Remove</button>
            </form>
          ) : null}
        </>
      ) : (
        <label className={"btn sm doc-add" + (busy ? " busy" : "")}>
          <input type="file" accept="image/*,application/pdf" hidden onChange={onPick} disabled={busy} />
          {busy ? "Uploading…" : "📎 Add doctor's note"}
        </label>
      )}
    </div>
  );
}
