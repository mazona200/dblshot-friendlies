"use client";

import { useToastAction } from "./toast";
import { useEffect, useState } from "react";
import { cancelRequest } from "@/app/actions";

export function CancelRequest({ id }: { id: number }) {
  const [, action, pending] = useToastAction(cancelRequest);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <form action={action} style={{ display: "inline" }}>
      <input type="hidden" name="id" value={id} />
      {armed ? (
        <button type="submit" className="btn sm bad" disabled={pending}>{pending ? "Cancelling…" : "Tap again to cancel"}</button>
      ) : (
        <button type="button" className="btn sm" onClick={() => setArmed(true)}>Cancel request</button>
      )}
    </form>
  );
}
