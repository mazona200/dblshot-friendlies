import * as webpush from "web-push";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { fcmEnabled, sendFcm } from "./fcm";
import { apnsEnabled, sendApns } from "./apns";

/** Phone-app devices are stored with these endpoint prefixes: Android (Firebase) and iPhone (Apple). */
export const FCM_PREFIX = "fcm:";
export const APNS_PREFIX = "apns:";

let configured: boolean | null = null;
function configure() {
  if (configured !== null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "https://dblshot-friendlies.vercel.app";
  configured = !!(pub && priv);
  if (configured) webpush.setVapidDetails(subject, pub!, priv!);
  return configured;
}
export const pushEnabled = () => configure();

export type PushPayload = { title: string; body?: string; href?: string; tag?: string };

/** Sends a push to every device these people turned notifications on for. Never throws. */
export async function sendPush(userIds: number[], payload: PushPayload) {
  if (!userIds.length) return;
  const web = configure();
  if (!web) console.error("push: VAPID keys are not configured");
  try {
    const db = await getDb();
    const subs = await db.select().from(schema.pushSubscriptions).where(inArray(schema.pushSubscriptions.userId, userIds));
    const body = JSON.stringify(payload);
    let ok = 0;
    await Promise.allSettled(
      subs.map(async (s) => {
        if (s.endpoint.startsWith(FCM_PREFIX)) {
          if (!fcmEnabled()) { console.error("push: FIREBASE_SERVICE_ACCOUNT is not configured"); return; }
          const r = await sendFcm(s.endpoint.slice(FCM_PREFIX.length), payload);
          if (r === "sent") ok++;
          else if (r === "gone") await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.id, s.id));
          return;
        }
        if (s.endpoint.startsWith(APNS_PREFIX)) {
          if (!apnsEnabled()) { console.error("push: APNS_KEY / APNS_KEY_ID / APNS_TEAM_ID are not configured"); return; }
          const r = await sendApns(s.endpoint.slice(APNS_PREFIX.length), payload);
          if (r === "sent") ok++;
          else if (r === "gone") await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.id, s.id));
          return;
        }
        if (!web) return;
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 60 * 60 * 24, timeout: 6000, urgency: "high" });
          ok++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          // The browser dropped this subscription (uninstalled, permission revoked): forget it.
          if (code === 404 || code === 410) await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.id, s.id));
          console.error(`push failed for user ${s.userId} (${s.device ?? "device"}):`, code ?? (e as Error).message);
        }
      }),
    );
    console.log(`push: "${payload.title}" sent to ${ok} of ${subs.length} device(s) for users ${userIds.join(",")}`);
  } catch (e) {
    console.error("push error", e);
  }
}
