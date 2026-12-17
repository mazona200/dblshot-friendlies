import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

export const hashPassword = (pw: string) => bcrypt.hash(pw, 11);
export const checkPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);
// Compared against when the username doesn't exist, so timing doesn't reveal valid usernames.
let dummyHash: string | null = null;
export async function dummyCheck(pw: string) {
  dummyHash ??= await bcrypt.hash("no-such-user-placeholder", 11);
  await bcrypt.compare(pw, dummyHash);
  return false;
}

export function normalizeUsername(u: string) {
  return u.trim().toLowerCase();
}
export function validUsername(u: string) {
  return /^[a-z0-9._-]{3,32}$/.test(u);
}
export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "Use at least 8 characters.";
  if (pw.length > 100) return "That password is too long.";
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return "Mix letters and numbers.";
  return null;
}
export function tempPassword() {
  const words = ["shot", "brew", "gold", "navy", "spark", "nile", "dune", "lime", "mint", "orbit"];
  const w = words[randomBytes(1)[0] % words.length];
  const n = 1000 + (randomBytes(2).readUInt16BE() % 9000);
  const tail = randomBytes(3).toString("base64url").replace(/[^a-zA-Z]/g, "x").slice(0, 3);
  return `${w}-${n}-${tail}`;
}


export const WORK_DOMAIN = "dblshot.co";
export function normalizeEmail(e: string) {
  return e.trim().toLowerCase();
}
/** Only Dblshot work emails, e.g. nour.ahmed@dblshot.co */
export function validWorkEmail(e: string) {
  return /^[a-z0-9._%+-]+@dblshot\.co$/.test(e) && e.length <= 120;
}
/** A username made from the part before the @, e.g. "nour.ahmed". */
export function usernameFromEmail(e: string) {
  return e.split("@")[0].replace(/[^a-z0-9._-]/g, "").slice(0, 28) || "user";
}
