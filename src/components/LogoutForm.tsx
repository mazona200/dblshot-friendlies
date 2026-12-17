"use client";

import { logout } from "@/app/actions";
import { nativePushPrefix, rememberNativeToken, savedNativeToken } from "@/lib/native";

/** Log out; in the phone app this also stops this phone getting the person's notifications. */
export function LogoutForm() {
  return (
    <form
      action={logout}
      onSubmit={(e) => {
        const token = savedNativeToken();
        const input = e.currentTarget.elements.namedItem("device") as HTMLInputElement | null;
        if (input) input.value = token ? nativePushPrefix() + token : "";
        rememberNativeToken(null);
      }}
    >
      <input type="hidden" name="device" defaultValue="" />
      <button type="submit">Log out</button>
    </form>
  );
}
