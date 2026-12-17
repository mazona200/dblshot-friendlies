"use client";

import { addOfficeNetwork, removeOfficeNetwork } from "@/app/actions";
import { ActionForm, Submit } from "./forms";
import { useToastAction } from "./toast";

/** Settings card: office internet addresses. A punch from one counts as at the office when the phone can't share its location. */
export function OfficeNetworkCard({ ips, current }: { ips: string[]; current: string | null }) {
  const [, add] = useToastAction(addOfficeNetwork);
  const here = !!current && ips.includes(current);
  return (
    <div className="card block">
      <div className="block-head"><h2>Office Wi-Fi backup</h2>{ips.length ? <span className="pill s-approved">On</span> : <span className="pill s-withdrawn">Off</span>}</div>
      <p className="muted">
        When someone&apos;s phone won&apos;t share its location, a punch from the office internet connection still counts as at the office.
        Open this page on a device connected to the office Wi-Fi and tap the button.
      </p>
      <p className="hint">This device&apos;s network: <b>{current ?? "unknown"}</b>{here ? " (saved as office)" : ""}</p>
      {!here ? (
        <form action={add}><Submit className="btn" pendingText="Saving…">Use this network as the office</Submit></form>
      ) : null}
      {ips.length ? (
        <ul className="list">
          {ips.map((ip) => (
            <li key={ip} className="row-wrap" style={{ justifyContent: "space-between" }}>
              <code>{ip}</code>
              <ActionForm action={removeOfficeNetwork} inlineError={false}>
                <input type="hidden" name="ip" value={ip} />
                <Submit className="btn sm" pendingText="…">Remove</Submit>
              </ActionForm>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="hint">If the office internet provider changes your address, punches will fall back to location again. Save the new one here.</p>
    </div>
  );
}
