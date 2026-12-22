import { createPublicKey, verify } from "node:crypto";
import { tradeFromPhrases } from "./checker";
import { formatCoins } from "./coins";
import { categoryLabel } from "./game-config";
import { normalize } from "./normalize";
import { buildIndex, parseTrade, TOO_MANY_NOTICE } from "./parser";
import { filterItems, matchScore, type ListItem } from "./search";
import { discordText, MAX_QTY, sideItems, tradePath } from "./share";
import type { UsageEvent } from "./usage-events";
import { computeVerdict } from "./verdict";
import { z } from "./zod";

/**
 * The Discord bot as pure functions (DECISIONS.md #46): signature check, payload parsing
 * and the two replies. The route (src/app/api/discord/interactions) only adds data and counting.
 */

const STRING_OPTION = 3;
const MAX_TRADE_LENGTH = 500;
/** Discord rejects longer messages. */
const MAX_MESSAGE = 2000;

/** What scripts/register-discord-commands.ts sends to Discord. */
export const COMMANDS = [
  {
    name: "wfl",
    description: "Is this trade a W, F or L? Paste the trade post.",
    options: [
      {
        type: STRING_OPTION,
        name: "trade",
        description: "For example: grey evil for neighborly hang",
        required: true,
        max_length: MAX_TRADE_LENGTH,
      },
    ],
  },
  {
    name: "value",
    description: "Look up one item's value (RAP).",
    options: [{ type: STRING_OPTION, name: "item", description: "Item name, for example: moon", required: true, max_length: 100 }],
  },
].map((c) => ({
  ...c,
  type: 1, // slash command
  integration_types: [0, 1], // installable to a server or to one user's account
  contexts: [0, 1, 2], // servers, DMs with the bot, other DMs
}));

export function isPublicKey(key: string | undefined): key is string {
  return /^[0-9a-f]{64}$/i.test(key ?? "");
}

/** Ed25519 over timestamp + raw body, as Discord signs it. Any malformed input is just "not valid". */
export function verifySignature(publicKey: string, signature: string | null, timestamp: string | null, body: string): boolean {
  if (!isPublicKey(publicKey) || !timestamp || !/^[0-9a-f]{128}$/i.test(signature ?? "")) return false;
  try {
    const x = Buffer.from(publicKey, "hex").toString("base64url");
    const key = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" });
    return verify(null, Buffer.from(timestamp + body), key, Buffer.from(signature!, "hex"));
  } catch {
    return false;
  }
}

const interactionSchema = z.object({
  type: z.number(),
  data: z
    .object({
      name: z.string(),
      options: z.array(z.object({ name: z.string(), value: z.unknown() })).optional(),
    })
    .optional(),
});

export type Interaction = { kind: "ping" } | { kind: "command"; name: string; input: string };

/** Null for anything that isn't a ping or a slash command. Who sent it is never read. */
export function parseInteraction(body: string): Interaction | null {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return null;
  }
  const result = interactionSchema.safeParse(json);
  if (!result.success) return null;
  const { type, data } = result.data;
  if (type === 1) return { kind: "ping" };
  if (type !== 2 || !data) return null;
  const value = data.options?.[0]?.value;
  return { kind: "command", name: data.name, input: typeof value === "string" ? value : "" };
}

export type Reply = {
  content: string;
  ephemeral: boolean; // only the person who typed the command sees it
  event: UsageEvent | null; // what to count; null = the command got no answer
};

export function messageResponse(reply: Reply) {
  return {
    type: 4, // reply with a message
    data: {
      content: reply.content.slice(0, MAX_MESSAGE),
      allowed_mentions: { parse: [] }, // the reply can never ping anyone
      ...(reply.ephemeral ? { flags: 64 } : {}),
    },
  };
}

const price = (i: ListItem) => (i.value === null ? "no price data yet" : `${formatCoins(i.value)}${i.approx ? " approx." : ""}`);
const priceLine = (i: ListItem) => `\u2022 ${i.name}: ${price(i)}`;

/**
 * /wfl: the site's parser and verdict on a pasted trade. Like the site, it gives no verdict
 * while a phrase fits several items. Problems are shown only to the sender; the public answer
 * never repeats words it didn't recognise, so the bot can't be made to say things.
 */
export function wflReply(text: string, game: { slug: string; items: ListItem[] }, baseUrl: string): Reply {
  if (text.length > MAX_TRADE_LENGTH) {
    return { content: `That's too long. Keep the trade under ${MAX_TRADE_LENGTH} characters.`, ephemeral: true, event: null };
  }
  const { phrases, notices } = parseTrade(text, buildIndex(game.items));
  const bySlug = new Map(game.items.map((i) => [i.slug, i]));
  const unmatched = phrases.filter((p) => p.kind === "none");
  const unclear = phrases.filter((p) => p.kind === "ambiguous");

  if (unclear.length > 0) {
    const questions = unclear.slice(0, 3).map((p) => {
      const options = p.candidates.slice(0, 5).flatMap((s) => bySlug.get(s) ?? []);
      return `\u201C${p.text}\u201D could be:\n${options.map(priceLine).join("\n")}`;
    });
    return { content: [...questions, "Send /wfl again with the full name."].join("\n"), ephemeral: true, event: null };
  }

  // The site has a stepper to correct a number. Here a wrong count would just be a wrong public verdict.
  const copies = (p: (typeof phrases)[number]) =>
    phrases.reduce((n, q) => (q.side === p.side && q.slug === p.slug ? n + q.qty : n), 0);
  if (notices.includes(TOO_MANY_NOTICE) || phrases.some((p) => p.slug && copies(p) > MAX_QTY)) {
    return { content: `I can only count up to ${MAX_QTY} of one item per side.`, ephemeral: true, event: null };
  }

  const trade = tradeFromPhrases(phrases);
  const give = sideItems(trade.give, bySlug);
  const get = sideItems(trade.get, bySlug);
  if (give.length === 0 || get.length === 0) {
    const lines = [...notices];
    if (unmatched.length > 0) lines.push(`Not recognised: ${unmatched.map((p) => `\u201C${p.text}\u201D`).join(", ")}`);
    return { content: lines.join("\n"), ephemeral: true, event: null };
  }

  const verdict = computeVerdict(give, get);
  const lines = [discordText(verdict, give, get)];
  if (verdict.approxCount > 0) lines.push(verdict.warnings.at(-1)!);
  lines.push(...notices);
  if (unmatched.length > 0) {
    lines.push(`${unmatched.length} ${unmatched.length === 1 ? "phrase wasn't" : "phrases weren't"} recognised, so not counted.`);
  }
  const summary = lines.join("\n");
  const path = tradePath(game.slug, trade);
  // Many copies of long names make a link that no longer fits: the site's front page instead.
  const link = path && summary.length + baseUrl.length + path.length < MAX_MESSAGE ? `${baseUrl}${path}` : baseUrl;
  return { content: `${summary.slice(0, MAX_MESSAGE - link.length - 1)}\n${link}`, ephemeral: false, event: "discord_wfl" };
}

/** /value: one item by name, alias or close spelling, with the site's own search. */
export function valueReply(query: string, game: { slug: string; items: ListItem[] }, baseUrl: string): Reply {
  const q = normalize(query);
  const found = q ? filterItems(game.items, { query: q }) : [];
  const exact = found.filter((i) => matchScore(i, q) === 4);
  const matches = exact.length > 0 ? exact : found;
  if (matches.length === 0) {
    return { content: `No item found with that name. All values: ${baseUrl}/${game.slug}`, ephemeral: true, event: null };
  }
  if (matches.length > 1) {
    const more = matches.length > 5 ? `\n\u2026and ${matches.length - 5} more: ${baseUrl}/${game.slug}` : "";
    return {
      content: `${matches.length} items match. Send /value again with the full name:\n${matches.slice(0, 5).map(priceLine).join("\n")}${more}`,
      ephemeral: true,
      event: null,
    };
  }
  const [item] = matches;
  return {
    content: [
      `${item.name}: ${price(item)}`,
      [item.rarity, categoryLabel(item.category), "RAP = average auction sale"].filter(Boolean).join(" \u00B7 "),
      `${baseUrl}/${game.slug}/items/${item.slug}`,
    ].join("\n"),
    ephemeral: false,
    event: "discord_value",
  };
}
