import { runAlerts } from "@/lib/alerts";

/** Called by the Vercel schedule every 15 minutes. Only the scheduler knows CRON_SECRET. */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  try {
    return Response.json(await runAlerts());
  } catch (e) {
    console.error("alerts:", e);
    return new Response("Failed", { status: 500 });
  }
}
export const GET = handle;
export const POST = handle;
