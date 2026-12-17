"use client";

import { useEffect, useRef } from "react";
import { markNotificationsRead } from "@/app/actions";

/** Marks notifications as read a moment after the page is seen. */
export function MarkRead() {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const t = setTimeout(() => { markNotificationsRead(); }, 1500);
    return () => clearTimeout(t);
  }, []);
  return null;
}
