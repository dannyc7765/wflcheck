/**
 * Turns any item name or alias into a canonical lookup form:
 * lowercase, accents removed, every run of non-alphanumerics collapsed to one space.
 * "Olympus Wings!" -> "olympus wings", "PB&J" -> "pb j".
 *
 * Why: one normalizer used everywhere (DB aliases, search, later the paste parser)
 * means a name typed by a user and a name stored in the DB compare equal.
 */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // strip accent marks left by NFKD
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** URL-safe slug: "Grey Evil Beanie" -> "grey-evil-beanie". */
export function slugify(text: string): string {
  return normalize(text).replace(/ /g, "-");
}
