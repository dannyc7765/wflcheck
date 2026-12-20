import { incrementUsage } from "@/db/usage";
import { clientIp, FixedWindowLimiter } from "@/lib/rate-limit";
import { parseUsageBody, utcDay } from "@/lib/usage";

/**
 * A real visitor sends a handful of events per minute at most (one calculator_use per
 * session, one per paste check, one per copy). 20 leaves room for a busy user and
 * stops a script from hammering the database with writes. See DECISIONS.md #24.
 */
const USAGE_LIMIT_PER_MINUTE = 20;
const limiter = new FixedWindowLimiter(USAGE_LIMIT_PER_MINUTE, 60_000);

/**
 * POST /api/nflu/usage with body {"event":"calculator_use"} adds 1 to today's counter.
 * Nothing about the visitor is stored. The IP is only used, in memory, for the rate limit.
 * Anyone could still inflate these numbers slowly, which is acceptable: they are private
 * stats, never shown on the site and never used in values.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/[game]/usage">) {
  if (!limiter.hit(clientIp(request.headers))) {
    return new Response("Too many requests", { status: 429, headers: { "Retry-After": "60" } });
  }
  const { game } = await ctx.params;
  const event = parseUsageBody(await request.text());
  if (!event) return new Response("Bad request", { status: 400 });

  const found = await incrementUsage(game, event, utcDay(new Date()));
  return new Response(null, { status: found ? 204 : 404 });
}
