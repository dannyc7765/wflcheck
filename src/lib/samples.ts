/**
 * Every sample trade the site shows a user: the "Try:" buttons, the page descriptions
 * and the parser's hints. Kept in one place
 * so one test (checker.test.ts) can make sure each of them ends in a real verdict.
 * Samples use only priced items; a sample ending in "No verdict yet" teaches
 * users the tool doesn't work.
 */

/** The "Try:" buttons. One typo fix; the pick-one case stays last (the e2e test taps it). */
export const EXAMPLES = [
  "W/L my lava and dont care skate for his moon",
  "grey evil 4 neighbourly hang",
  "ts zeus thunder + muscles lf moon",
];

/** The sample quoted in the page descriptions and "No items found" hint. */
export const SAMPLE_TRADE = EXAMPLES[0];

/** The short sample in the "Only found one side" hint. */
export const ONE_SIDE_SAMPLE = "moon for hang";

/**
 * The empty paste box. An instruction, never a sample trade: a sample in grey looks like
 * text that's already filled in, and repeats the example chips right below it.
 */
export const PASTE_PLACEHOLDER = "Paste a trade post here\u2026";

export const USER_FACING_TRADES = [...EXAMPLES, ONE_SIDE_SAMPLE];
