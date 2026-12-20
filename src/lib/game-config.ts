import { z } from "./zod";

/**
 * Everything that differs between games lives in this config (stored as JSON in
 * the games table). Adding a second game = a new JSON file + an item CSV, no code.
 * Later milestones add fields here (fair-band %, decay half-life, trade lingo).
 */
export const gameConfigSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1), // "NFL Universe Football"
  shortName: z.string().min(1), // "NFLU"
  categories: z.array(z.string().regex(/^[a-z0-9-]+$/)).min(1),
});

export type GameConfig = z.infer<typeof gameConfigSchema>;

/** "visors" -> "Visors" for display. */
export function categoryLabel(category: string): string {
  return category.charAt(0).toUpperCase() + category.slice(1).replace(/-/g, " ");
}
