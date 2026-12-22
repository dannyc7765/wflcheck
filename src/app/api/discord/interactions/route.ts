import { after } from "next/server";
import { getGames, getListItems } from "@/db/queries";
import { incrementUsage } from "@/db/usage";
import { isPublicKey, messageResponse, parseInteraction, valueReply, verifySignature, wflReply } from "@/lib/discord";
import { siteUrl } from "@/lib/site";
import { utcDay } from "@/lib/usage";

const REPLIES = new Map([
  ["wfl", wflReply],
  ["value", valueReply],
]);

/**
 * Discord calls this for every slash command (DECISIONS.md #46, setup in docs/BOT.md).
 * No bot process: Discord posts, we answer in the response. It must arrive within 3 seconds,
 * so items come from the cache and counting happens after the reply is sent.
 */
export async function POST(request: Request) {
  const publicKey = process.env.DISCORD_PUBLIC_KEY?.trim();
  if (!isPublicKey(publicKey)) return new Response("Discord bot not configured", { status: 503 });

  // The signature covers the exact bytes sent, so read the body as text before parsing it.
  const body = await request.text();
  const { headers } = request;
  if (!verifySignature(publicKey, headers.get("x-signature-ed25519"), headers.get("x-signature-timestamp"), body)) {
    return new Response("Invalid request signature", { status: 401 });
  }

  const interaction = parseInteraction(body);
  if (!interaction) return new Response("Bad request", { status: 400 });
  if (interaction.kind === "ping") return Response.json({ type: 1 });

  const makeReply = REPLIES.get(interaction.name);
  if (!makeReply) return new Response("Unknown command", { status: 400 });

  // One game for now, like the homepage (DECISIONS.md #37).
  const [game] = await getGames();
  if (!game) return new Response("No games yet", { status: 503 });
  const reply = makeReply(interaction.input, { slug: game.slug, items: await getListItems(game.slug) }, siteUrl());

  const { event } = reply;
  if (event) {
    after(async () => {
      try {
        await incrementUsage(game.slug, event, utcDay(new Date()));
      } catch (err) {
        console.error("Counting a Discord command failed", err); // the reply is already sent
      }
    });
  }
  return Response.json(messageResponse(reply));
}
