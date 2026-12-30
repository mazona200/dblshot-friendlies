"use client";

import { deleteAnnouncement, postAnnouncement, toggleAnnouncementPin } from "@/app/actions";
import { ActionForm, Submit } from "./forms";

/** HR / CEO / admins: write a new announcement. */
export function AnnouncementComposer() {
  return (
    <details className="card block ann-new">
    <summary><h2>New announcement</h2></summary>
    <ActionForm action={postAnnouncement} className="ann-compose" resetOnOk>
      <label className="field"><span>Title</span><input type="text" name="title" required maxLength={120} placeholder="e.g. Office closed on Thursday" /></label>
      <label className="field"><span>Message</span><textarea name="body" required maxLength={4000} rows={4} placeholder="What does everyone need to know?" /></label>
      <div className="toggles">
        <label className="toggle"><input type="checkbox" name="notify" defaultChecked /><span><b>Notify everyone</b><small>Sends it to everyone&apos;s notifications and phones</small></span></label>
        <label className="toggle"><input type="checkbox" name="pinned" /><span><b>Pin to the top</b><small>Stays first until you unpin it</small></span></label>
      </div>
      <div><Submit pendingText="Posting…">Post announcement <span className="arr" aria-hidden="true">→</span></Submit></div>
    </ActionForm>
    </details>
  );
}

/** Pin / delete controls on one announcement. */
export function AnnouncementTools({ id, pinned }: { id: number; pinned: boolean }) {
  return (
    <div className="row-wrap ann-tools">
      <ActionForm action={toggleAnnouncementPin} inlineError={false}>
        <input type="hidden" name="id" value={id} />
        <Submit className="btn sm" pendingText="…">{pinned ? "Unpin" : "Pin"}</Submit>
      </ActionForm>
      <ActionForm action={deleteAnnouncement} inlineError={false}>
        <input type="hidden" name="id" value={id} />
        <Submit className="btn sm bad" pendingText="Deleting…">Delete</Submit>
      </ActionForm>
    </div>
  );
}
