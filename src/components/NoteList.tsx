"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type NoteItem = { id: number; title: string; body: string | null; href: string | null; tone: string; unread: boolean; iso: string; when: string };

/** The notifications list. Tapping one opens it in full in a pop-up. */
export function NoteList({ notes }: { notes: NoteItem[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<NoteItem | null>(null);

  // Close when tapping the dimmed backdrop.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClick = (e: MouseEvent) => { if (e.target === d) d.close(); };
    d.addEventListener("click", onClick);
    return () => d.removeEventListener("click", onClick);
  }, []);

  const close = () => ref.current?.close();
  const lines = open?.body?.split("\n").filter((l) => l.trim()) ?? [];
  return (
    <>
      <ul className="notes">
        {notes.map((n) => (
          <li key={n.id}>
            <button type="button" aria-haspopup="dialog" className={`note ${n.tone}${n.unread ? " unread" : ""}`} onClick={() => { setOpen(n); ref.current?.showModal(); }}>
              <span className="dotc" aria-hidden="true" />
              <strong>{n.title}</strong>
              <time dateTime={n.iso}>{n.when}</time>
              {n.body ? <span className="note-body">{n.body}</span> : null}
            </button>
          </li>
        ))}
      </ul>
      <dialog ref={ref} className="sheet note-pop" aria-labelledby="note-pop-title">
        <div className="sheet-grip" aria-hidden="true" />
        <button type="button" className="sheet-close" onClick={close} aria-label="Close">×</button>
        {open ? (
          <div className="note-pop-in">
            <time dateTime={open.iso}>{open.when}</time>
            <h2 id="note-pop-title" dir="auto">{open.title}</h2>
            {lines.map((l, i) => <p key={i} dir="auto">{l}</p>)}
            {/* "/" only means "somewhere in the app", so there's nothing more to show there. */}
            {open.href && open.href !== "/" ? <Link prefetch={false} className="btn primary" href={open.href} onClick={close}>Open <span className="arr" aria-hidden="true">→</span></Link> : null}
          </div>
        ) : null}
      </dialog>
    </>
  );
}
