import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** The office QR changes every 30 seconds; a code stays valid for 3 minutes so a slow login still works. */
export const QR_WINDOW_MS = 30_000;
const MAX_AGE_WINDOWS = 6;

export const newKioskKey = () => randomBytes(18).toString("base64url");
export const newKioskSecret = () => randomBytes(32).toString("base64url");

function sign(secret: string, window: number) {
  return createHmac("sha256", secret).update(`friendlies-punch:${window}`).digest("base64url").slice(0, 24);
}

export function currentQrToken(secret: string, now = Date.now()) {
  const w = Math.floor(now / QR_WINDOW_MS);
  return `${w.toString(36)}.${sign(secret, w)}`;
}

export function verifyQrToken(secret: string, token: string, now = Date.now()): boolean {
  const [ws, sig] = token.split(".");
  if (!ws || !sig) return false;
  const w = parseInt(ws, 36);
  if (!Number.isFinite(w)) return false;
  const nowW = Math.floor(now / QR_WINDOW_MS);
  if (w > nowW + 1 || nowW - w > MAX_AGE_WINDOWS) return false;
  const expected = Buffer.from(sign(secret, w));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
