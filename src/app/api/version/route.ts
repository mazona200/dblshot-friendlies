/** The live deployment's id, so an app left open can tell it's running old code. */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ id: process.env.VERCEL_DEPLOYMENT_ID ?? "dev" }, { headers: { "Cache-Control": "no-store" } });
}
