"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { savePrefs } from "@/app/actions";
import { syncStatusBar } from "@/lib/native";
import { normalizePrefs, type Prefs } from "@/lib/prefs";

type Ctx = { prefs: Prefs; update: (patch: Partial<Prefs>) => void; reset: () => void };
const PrefsContext = createContext<Ctx | null>(null);
export const usePrefs = () => {
  const c = useContext(PrefsContext);
  if (!c) throw new Error("usePrefs outside PrefsProvider");
  return c;
};

/** Holds the person's look + layout, applies it to the whole app, and saves changes a moment after they stop. */
export function PrefsProvider({ initial, children }: { initial: Prefs; children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persist = useCallback((next: Prefs) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { savePrefs(next).catch(() => {}); }, 600);
  }, []);
  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((p) => { const next = normalizePrefs({ ...p, ...patch }); persist(next); return next; });
  }, [persist]);
  const reset = useCallback(() => { const next = normalizePrefs({}); setPrefs(next); persist(next); }, [persist]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  useEffect(() => { void syncStatusBar(); }, [prefs.theme]);

  return (
    <PrefsContext.Provider value={{ prefs, update, reset }}>
      <div
        className="app-shell"
        data-theme={prefs.theme}
        data-accent={prefs.accent}
        data-bg={prefs.bg}
        data-text={prefs.text}
        data-density={prefs.density}
        data-motion={prefs.motion}
        data-radius={prefs.radius}
      >
        {children}
      </div>
    </PrefsContext.Provider>
  );
}
