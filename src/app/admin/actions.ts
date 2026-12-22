"use server";

import { eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { getDb } from "@/db";
import { importItems } from "@/db/import-items";
import { gameTag } from "@/db/queries";
import { games } from "@/db/schema";
import { isValidToken } from "@/lib/admin-token";
import { parseItemCsv } from "@/lib/item-import";

export type ImportState = { ok: boolean; messages: string[] } | null;

export async function importCsvAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  // No accounts: the token is sent with each import. A 64-hex-char random token
  // can't be brute-forced, so no session or login system is needed for one admin.
  if (!isValidToken(String(formData.get("token") ?? ""))) {
    return { ok: false, messages: ["Wrong admin token."] };
  }

  const gameSlug = String(formData.get("game") ?? "");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, messages: ["Choose a CSV file."] };
  }

  const [game] = await getDb().select().from(games).where(eq(games.slug, gameSlug));
  if (!game) return { ok: false, messages: [`Unknown game "${gameSlug}".`] };

  const parsed = parseItemCsv(await file.text(), game.config.categories);
  if (!parsed.ok) return { ok: false, messages: ["Nothing imported. Fix these lines:", ...parsed.errors] };

  try {
    const summary = await importItems(gameSlug, parsed.rows);
    updateTag(gameTag(gameSlug)); // live pages show the new values on the next visit
    updateTag("games"); // and any config change from `npm run db:setup` (e.g. new categories)
    return {
      ok: true,
      messages: [
        `Imported ${parsed.rows.length} items: ${summary.created} new, ${summary.updated} updated, ${summary.valuesChanged} values changed.`,
      ],
    };
  } catch (err) {
    // Typically an alias already owned by an item that isn't in this file.
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, messages: ["Import failed, nothing was changed.", message] };
  }
}
