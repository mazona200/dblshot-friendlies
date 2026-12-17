import { connect } from "node:http2";
import { createPrivateKey, sign } from "node:crypto";

// Apple Push Notification service for the iPhone app (no Firebase needed).
//
// Env (from developer.apple.com → Keys → a key with "Apple Push Notifications service"):
//   APNS_KEY     the .p8 file contents (raw PEM or base64)
//   APNS_KEY_ID  the 10-character Key ID
//   APNS_TEAM_ID the 10-character Team ID
//   APNS_BUNDLE_ID (optional) defaults to co.dblshot.friendlies

type Cfg = { key: ReturnType<typeof createPrivateKey>; keyId: string; teamId: string; topic: string };

let cfg: Cfg | null | undefined;
function getCfg(): Cfg | null {
  if (cfg !== undefined) return cfg;
  cfg = null;
  const raw = process.env.APNS_KEY?.trim();
  const keyId = process.env.APNS_KEY_ID?.trim();
  const teamId = process.env.APNS_TEAM_ID?.trim();
  if (!raw || !keyId || !teamId) return null;
  try {
    const pem = raw.includes("BEGIN PRIVATE KEY") ? raw.replace(/\\n/g, "\n") : Buffer.from(raw, "base64").toString("utf8");
    cfg = { key: createPrivateKey(pem), keyId, teamId, topic: process.env.APNS_BUNDLE_ID?.trim() || "co.dblshot.friendlies" };
  } catch (e) {
    console.error("apns: APNS_KEY is not a valid .p8 key", (e as Error).message);
  }
  return cfg;
}
export const apnsEnabled = () => getCfg() !== null;

// Apple wants the same token reused for up to an hour (and not refreshed more than every 20 minutes).
let jwt: { token: string; iat: number } | null = null;
function providerToken(c: Cfg) {
  const now = Math.floor(Date.now() / 1000);
  if (jwt && now - jwt.iat < 40 * 60) return jwt.token;
  const header = Buffer.from(JSON.stringify({ alg: "ES256", kid: c.keyId })).toString("base64url");
  const claims = Buffer.from(JSON.stringify({ iss: c.teamId, iat: now })).toString("base64url");
  const sig = sign("sha256", Buffer.from(`${header}.${claims}`), { key: c.key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  jwt = { token: `${header}.${claims}.${sig}`, iat: now };
  return jwt.token;
}

function post(host: string, deviceToken: string, c: Cfg, body: string): Promise<{ status: number; reason?: string }> {
  return new Promise((resolve) => {
    const client = connect(`https://${host}`);
    const finish = (r: { status: number; reason?: string }) => { client.close(); resolve(r); };
    client.on("error", (e) => finish({ status: 0, reason: e.message }));
    const req = client.request({
      ":method": "POST",
      ":path": `/3/device/${deviceToken}`,
      authorization: `bearer ${providerToken(c)}`,
      "apns-topic": c.topic,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(Math.floor(Date.now() / 1000) + 86400),
      "content-type": "application/json",
    });
    let status = 0, data = "";
    req.setTimeout(8000, () => { req.close(); finish({ status: 0, reason: "timeout" }); });
    req.on("response", (h) => { status = Number(h[":status"]); });
    req.on("data", (d) => { data += d; });
    req.on("end", () => {
      let reason: string | undefined;
      try { reason = data ? (JSON.parse(data) as { reason?: string }).reason : undefined; } catch {}
      finish({ status, reason });
    });
    req.on("error", (e) => finish({ status: 0, reason: e.message }));
    req.end(body);
  });
}

export type ApnsResult = "sent" | "gone" | "failed";

/** Sends one notification to one iPhone. "gone" means forget this token. */
export async function sendApns(deviceToken: string, p: { title: string; body?: string; href?: string; tag?: string }): Promise<ApnsResult> {
  const c = getCfg();
  if (!c) return "failed";
  const body = JSON.stringify({
    aps: { alert: { title: p.title, ...(p.body ? { body: p.body } : {}) }, sound: "default", ...(p.tag ? { "thread-id": p.tag } : {}) },
    href: p.href ?? "/notifications",
  });
  // App Store/TestFlight builds use production; builds run straight from Xcode use the sandbox.
  let r = await post("api.push.apple.com", deviceToken, c, body);
  if (r.status === 400 && r.reason === "BadDeviceToken") r = await post("api.sandbox.push.apple.com", deviceToken, c, body);
  if (r.status === 200) return "sent";
  if (r.status === 410 || r.reason === "Unregistered" || r.reason === "BadDeviceToken") return "gone";
  console.error(`apns send ${r.status}: ${r.reason ?? ""}`);
  return "failed";
}
