// iPhone universal links: lets the office QR open the Friendlies app straight on the punch screen.
// Needs APPLE_TEAM_ID (10 characters, from developer.apple.com → Membership).
export const dynamic = "force-static";

export function GET() {
  const team = process.env.APPLE_TEAM_ID?.trim();
  if (!team) return new Response("Not configured", { status: 404 });
  const appID = `${team}.co.dblshot.friendlies`;
  return Response.json({
    applinks: { details: [{ appIDs: [appID], components: [{ "/": "/scan*" }, { "/": "/hunt*" }] }] },
  });
}
