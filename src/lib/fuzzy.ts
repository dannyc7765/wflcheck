/**
 * Edit distance where a swap of two neighbouring letters counts as one edit
 * (optimal string alignment variant of Damerau-Levenshtein).
 * "olympis" -> "olympus" = 1 (substitution), "invsible" -> "invisible" = 1 (insertion),
 * "sturyd" -> "sturdy" = 1 (swap).
 *
 * Why this and not plain Levenshtein: on phones, swapped letters are one of the
 * most common typos, and plain Levenshtein charges 2 for them.
 * Reused by the paste-trade parser in milestone 3.
 */
export function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(
        d[i - 1][j] + 1, // delete
        d[i][j - 1] + 1, // insert
        d[i - 1][j - 1] + cost, // substitute
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); // swap neighbours
      }
    }
  }
  return d[a.length][b.length];
}

/**
 * How many typos a typed word may contain. Short words get none, because with
 * 3 letters one edit turns "hat" into "cat" and every search would match junk.
 */
export function allowedTypos(word: string): number {
  if (word.length >= 8) return 2;
  if (word.length >= 4) return 1;
  return 0;
}

const foldEnding = (word: string) => word.replace(/(ie|ey)$/, "y");

/**
 * Does a typed word match a word in an item name, allowing a few typos?
 * It's checked against the whole word ("olympis" ~ "olympus") and against the
 * word's start, so typo + abbreviation also works ("olimp" ~ "olymp|us").
 */
export function fuzzyWordMatch(typed: string, word: string): boolean {
  const max = allowedTypos(typed);
  if (max === 0) return false;
  // "griddie" = "griddy", "floatie" = "floaty": one sound, but two edits.
  if (foldEnding(typed) === foldEnding(word)) return true;
  return (
    editDistance(typed, word) <= max ||
    editDistance(typed, word.slice(0, typed.length)) <= max
  );
}
