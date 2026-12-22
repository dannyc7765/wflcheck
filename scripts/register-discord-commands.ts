/**
 * Registers the slash commands (/wfl and /value) with Discord. Run it once, and again
 * whenever COMMANDS in src/lib/discord.ts changes. It replaces the app's whole command list.
 *
 *   npm run bot:register -- --dry-run    prints what would be sent, needs no keys
 *   npm run bot:register                 needs DISCORD_APPLICATION_ID and DISCORD_BOT_TOKEN in .env
 */
import "dotenv/config";
import { COMMANDS } from "@/lib/discord";
import { siteUrl } from "@/lib/site";

async function main() {
  if (process.argv.includes("--dry-run")) {
    console.log(JSON.stringify(COMMANDS, null, 2));
    return;
  }
  const appId = process.env.DISCORD_APPLICATION_ID?.trim();
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  if (!appId || !/^\d+$/.test(appId) || !token) {
    throw new Error("Set DISCORD_APPLICATION_ID (digits) and DISCORD_BOT_TOKEN in .env. See docs/BOT.md.");
  }
  const res = await fetch(`https://discord.com/api/v10/applications/${appId}/commands`, {
    method: "PUT",
    headers: {
      Authorization: `Bot ${token}`,
      "Content-Type": "application/json",
      "User-Agent": `DiscordBot (${siteUrl()}, 1.0)`, // Discord blocks requests without this format
    },
    body: JSON.stringify(COMMANDS),
  });
  if (!res.ok) throw new Error(`Discord answered ${res.status}: ${await res.text()}`);
  const registered = (await res.json()) as { name: string }[];
  console.log(`Registered: ${registered.map((c) => `/${c.name}`).join(", ")}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
