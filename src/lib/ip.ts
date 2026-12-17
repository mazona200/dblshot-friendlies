import { headers } from "next/headers";
import type { Settings } from "@/db/schema";

/** The public internet address the current request came from (set by Vercel's proxy). */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0];
  return ip?.trim() || null;
}

/** True when this request comes from one of the office's saved network addresses. */
export async function onOfficeNetwork(s: Pick<Settings, "officeIps">): Promise<boolean> {
  if (!s.officeIps?.length) return false;
  const ip = await clientIp();
  return !!ip && s.officeIps.includes(ip);
}
