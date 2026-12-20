import { incrementUsage } from "@/db/usage";
import { parseUsageBody, utcDay } from "@/lib/usage";

/**
 * POST /api/nflu/usage with body {"event":"calculator_use"} adds 1 to today's counter.
 * Nothing about the visitor is read or stored. Anyone could inflate these numbers,
 * which is acceptable: they are private stats for us, never shown on the site and
 * never used in values.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/[game]/usage">) {
  const { game } = await ctx.params;
  const event = parseUsageBody(await request.text());
  if (!event) return new Response("Bad request", { status: 400 });

  const found = await incrementUsage(game, event, utcDay(new Date()));
  return new Response(null, { status: found ? 204 : 404 });
}
