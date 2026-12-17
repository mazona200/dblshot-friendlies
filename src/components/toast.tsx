"use client";

import { useActionState, useEffect, useState } from "react";
import type { ActionState } from "@/app/actions";

type Msg = { id: number; text: string; bad: boolean };
const listeners = new Set<(m: Msg) => void>();
let seq = 0;

export function emitToast(state: ActionState) {
  const text = state?.error ?? state?.ok;
  if (!text) return;
  const m = { id: ++seq, text, bad: !!state?.error };
  listeners.forEach((l) => l(m));
}

/** One toast area for the whole app, so messages survive the form that sent them disappearing. */
export function ToastHost() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  useEffect(() => {
    const on = (m: Msg) => {
      setMsgs((xs) => [...xs.slice(-2), m]);
      // Long, warm messages need time to read: about a third of a second per word (4–12 s).
      const ms = Math.min(12000, Math.max(4200, m.text.split(/\s+/).length * 330 + 1200));
      setTimeout(() => setMsgs((xs) => xs.filter((x) => x.id !== m.id)), ms);
    };
    listeners.add(on);
    return () => { listeners.delete(on); };
  }, []);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {msgs.map((m) => (
        <div key={m.id} className={"toast" + (m.bad ? " bad" : "") + (m.text.length > 70 ? " long" : "")} onClick={() => setMsgs((xs) => xs.filter((x) => x.id !== m.id))}>
          {/* Each line gets its own direction, so an Arabic line reads right to left next to English. */}
          <span className="toast-text">{m.text.split("\n").map((line, i) => <span key={i} dir="auto" className="toast-line">{line}</span>)}</span>
        </div>
      ))}
    </div>
  );
}

type Action = (s: ActionState, fd: FormData) => Promise<ActionState>;

/** useActionState that also shows the result as a toast. */
export function useToastAction(action: Action) {
  return useActionState(async (prev: ActionState, fd: FormData) => {
    const r = await action(prev, fd);
    emitToast(r);
    return r;
  }, null);
}
