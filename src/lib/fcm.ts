import { createSign } from "node:crypto";

// Firebase Cloud Messaging (HTTP v1) for the Android app. The phone app runs inside a WebView,
// which can't receive web push, so the app registers with Firebase and we send through Google.
//
// Env: FIREBASE_SERVICE_ACCOUNT = the service-account JSON from Firebase (raw JSON or base64).

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

let account: ServiceAccount | null | undefined;
function getAccount(): ServiceAccount | null {
  if (account !== undefined) return account;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  account = null;
  if (!raw) return null;
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const a = JSON.parse(json) as ServiceAccount;
    if (a.project_id && a.client_email && a.private_key) account = { ...a, private_key: a.private_key.replace(/\\n/g, "\n") };
  } catch (e) {
    console.error("fcm: FIREBASE_SERVICE_ACCOUNT is not valid JSON", (e as Error).message);
  }
  return account;
}
export const fcmEnabled = () => getAccount() !== null;

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

let cached: { token: string; exp: number } | null = null;
async function accessToken(a: ServiceAccount) {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: a.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const signature = createSign("RSA-SHA256").update(`${header}.${claims}`).sign(a.private_key).toString("base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claims}.${signature}` }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`fcm auth ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: now + j.expires_in };
  return j.access_token;
}

export type FcmResult = "sent" | "gone" | "failed";

/** Sends one notification to one Android device token. "gone" means forget this token. */
export async function sendFcm(token: string, p: { title: string; body?: string; href?: string; tag?: string }): Promise<FcmResult> {
  const a = getAccount();
  if (!a) return "failed";
  try {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken(a)}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: p.title, ...(p.body ? { body: p.body } : {}) },
          data: { href: p.href ?? "/notifications" },
          android: {
            priority: "high",
            ttl: "86400s",
            notification: { channel_id: "updates", icon: "ic_stat_friendlies", color: "#1F3465", ...(p.tag ? { tag: p.tag } : {}) },
          },
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return "sent";
    const text = await res.text();
    if (res.status === 404 || /UNREGISTERED|registration-token-not-registered|INVALID_ARGUMENT.*token/i.test(text)) return "gone";
    console.error(`fcm send ${res.status}: ${text.slice(0, 300)}`);
    return "failed";
  } catch (e) {
    console.error("fcm error", (e as Error).message);
    return "failed";
  }
}
