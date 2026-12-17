"use client";

import { useEffect, useRef, useState } from "react";
import { saveSettings } from "@/app/actions";
import { Submit } from "./forms";
import { useToastAction } from "./toast";

/**
 * The settings form with a save bar that knows about unsaved changes:
 * "Discard" puts every field back, and leaving the page with unsaved edits asks first.
 */
export function SettingsForm({ children }: { children: React.ReactNode }) {
  const [state, formAction] = useToastAction(saveSettings);
  const [dirty, setDirty] = useState(false);
  // Bumping the key remounts the fields with their saved values.
  const [version, setVersion] = useState(0);
  const savedAt = useRef<unknown>(null);

  // A successful save clears the unsaved state.
  useEffect(() => {
    if (state?.ok && state !== savedAt.current) {
      savedAt.current = state;
      setDirty(false);
    }
  }, [state]);

  // Warn before leaving with unsaved edits: closing the tab, or following an in-app link.
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (!window.confirm("You have unsaved changes. Leave without saving?")) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => { window.removeEventListener("beforeunload", onUnload); document.removeEventListener("click", onClick, true); };
  }, [dirty]);

  return (
    <form action={formAction} className="settings-form" onInput={() => setDirty(true)} onChange={() => setDirty(true)}>
      <div className="settings-grid" key={version}>{children}</div>
      <div className={"save-bar" + (dirty ? " is-dirty" : "")}>
        <span className="save-state" role="status">
          {state?.error ? <span className="msg bad">{state.error}</span> : dirty ? "You have unsaved changes" : "All changes saved"}
        </span>
        <div className="row-wrap">
          {dirty ? <button type="button" className="btn" onClick={() => { setVersion((v) => v + 1); setDirty(false); }}>Discard</button> : null}
          <Submit pendingText="Saving…">Save settings</Submit>
        </div>
      </div>
    </form>
  );
}

/** Minutes stored, hours shown: "2" instead of "120". */
export function HoursField({ name, label, minutes, max }: { name: string; label: string; minutes: number; max: number }) {
  const [h, setH] = useState(String(Math.round((minutes / 60) * 100) / 100));
  const n = parseFloat(h);
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" min={0} max={max} step={0.25} inputMode="decimal" value={h} onChange={(e) => setH(e.target.value)} />
      <input type="hidden" name={name} value={Number.isFinite(n) ? Math.round(n * 60) : ""} />
    </label>
  );
}
