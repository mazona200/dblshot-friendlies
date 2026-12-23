"use client";

import { saveMyBirthday } from "@/app/social-actions";
import { ActionForm, Submit } from "./forms";

/** Profile: set your own birthday. */
export function BirthdayForm({ value }: { value: string | null }) {
  return (
    <ActionForm action={saveMyBirthday} className="row-wrap birthday-form">
      <label className="field"><span>Birthday <span className="opt">(the team gets a reminder on the day)</span></span><input type="date" name="birthday" defaultValue={value ?? ""} /></label>
      <div style={{ alignSelf: "end" }}><Submit className="btn" pendingText="Saving…">Save</Submit></div>
    </ActionForm>
  );
}
