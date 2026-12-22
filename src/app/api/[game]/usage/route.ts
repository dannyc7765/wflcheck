import { incrementItemChecks, incrementUsage } from "@/db/usage";
import { clientIp, FixedWindowLimiter } from "@/lib/rate-limit";
import { parseUsageBody, utcDay, utcHour } from "@/lib/usage";

/**
 * A real visitor sends a handful of events per minute at most (one calculator_use per
 * session, one per paste check, one per copy). 20 leaves room for a busy user and
 * stops a script from hammering the database with writes. See DECISIONS.md #24.
 */
const USAGE_LIMIT_PER_MINUTE = 20;
const limiter = new FixedWindowLimiter(USAGE_LIMIT_PER_MINUTE, 60_000);

/**
 * POST /api/nflu/usage with body {"event":"calculator_use"} adds 1 to today's counter.
 * A paste check can also name the matched items, for "Most checked today".
 * Nothing about the visitor is stored. The IP is only used, in memory, for the rate limit.
 * Anyone could still inflate these numbers slowly. That can push a real item
 * up "Most checked today" and raise the homepage's "N trades checked" (DECISIONS.md #41, #45).
 * They're never used in values or verdicts.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/[game]/usage">) {
  if (!limiter.hit(clientIp(request.headers))) {
    return new Response("Too many requests", { status: 429, headers: { "Retry-After": "60" } });
  }
  const { game } = await ctx.params;
  const body = parseUsageBody(await request.text());
  if (!body) return new Response("Bad request", { status: 400 });

  const now = new Date();
  const found = await incrementUsage(game, body.event, utcDay(now));
  if (found && body.items) await incrementItemChecks(game, [...new Set(body.items)], utcHour(now));
  return new Response(null, { status: found ? 204 : 404 });
}
