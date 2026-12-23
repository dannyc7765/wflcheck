# WFLCheck

[![CI](https://github.com/dannyc7765/wflcheck/actions/workflows/ci.yml/badge.svg)](https://github.com/dannyc7765/wflcheck/actions/workflows/ci.yml)

**Paste a Roblox trade post from Discord, get Win / Fair / Lose in a second. Free, no login.**

Live: **[wflcheck.com](https://wflcheck.com)** (first game: NFL Universe Football, 720 items)

<img src="docs/images/paste-checker.png" alt="The homepage on a phone after checking a trade: a huge green W, Win +33%, both totals, and the first item as a ruby-red card" width="320">

## Architecture
- **Next.js 16 + TypeScript on Vercel.** Every public read is a `"use cache"` function. Pages are prerendered and served from Vercel's CDN, so a Discord traffic spike mostly never reaches the database ([#4](docs/DECISIONS.md#4-cache-everything-public-at-the-cdn-use-cache--tags)).
- **Neon Postgres + Drizzle.** Prices are append-only history, and migrations only ever add columns ([#19](docs/DECISIONS.md)).
- **The parser runs in the browser.** It's a pure function: text pasted on the site never leaves the device. It does exact names first, then prefix and typo matching, and asks the user when several items fit ([#21](docs/DECISIONS.md)).
- **Discord bot without a bot server.** Discord posts `/wfl` and `/value` to a signed HTTP endpoint in this app, which reuses the same parser and verdict code ([#46](docs/DECISIONS.md), [setup](docs/BOT.md)).
- **No accounts.** One admin token for imports and stats ([#7](docs/DECISIONS.md)). Security headers include a static CSP, kept static so the CDN caching still works ([#34](docs/DECISIONS.md)).

## How verdicts work
- **Value = RAP**, the game's own average auction sale in coins, transcribed from in-game screenshots. It's neutral and anyone can check it in-game. Community asking prices were too thin to trust ([#18](docs/DECISIONS.md)).
- **Unknown is never 0.** Items with no sales are left out and named. Low-confidence prices are marked "approx." ([#17](docs/DECISIONS.md)).
- **Fair** means the bigger side is worth at most **10%** more. It's measured bigger ÷ smaller, so both traders get the same answer ([#20](docs/DECISIONS.md)). Lopsided trades read "4.6x", not "+360%" ([#33](docs/DECISIONS.md)).

## Testing
- **345 unit tests** (Vitest) cover the parser, search, verdicts, page titles, sitemap, catalog build, import diff and Discord bot. Many run against the real 720-item catalog, so a data change that breaks a real Discord post fails CI.
- **End-to-end** (Playwright, WebKit at 375px) against a local production build and a throwaway Postgres. Any CSP violation or failed script fails the test.
- **GitHub Actions** runs lint → typecheck → unit → e2e on every push.

## Performance
Lighthouse 13.9.1, mobile, one run per page against the live site on Dec 22, 2026:

| Page | Performance | Accessibility | Best Practices | SEO |
|---|---|---|---|---|
| [Homepage](https://wflcheck.com) | 98 | 100 | 100 | 100 |
| [Item page](https://wflcheck.com/nflu/items/moon) | 99 | 100 | 100 | 100 |

Load test the same day (autocannon, 20 connections, 5,000 requests each to the value list and an item page): all 10,000 answered 200 with `x-vercel-cache: HIT`.

## Key decisions
Every choice is logged with its alternatives and tradeoffs in [docs/DECISIONS.md](docs/DECISIONS.md). Good starting points:
- RAP over community values (#18)
- the 10% symmetric fair band (#20)
- caching everything public (#4)
- why there's no nonce CSP (#34)
- removing a fake item that came from Discord slang (#29)

## What's next
1. **Trade reports**: anonymous "I did this trade" reports, rate-limited and reviewed.
2. **Valuation engine**: blends trade data into RAP on a daily cron.
3. **Community estimates**: labeled coin ranges for popular items with no auction sales, never mixed into RAP ([#32](docs/DECISIONS.md)).
4. **Game #2**: categories and branding already live in per-game config ([#9](docs/DECISIONS.md), [#13](docs/DECISIONS.md)).

Running it locally, importing data and changing the schema: [docs/OPERATIONS.md](docs/OPERATIONS.md). Product plan: [PLAN.md](PLAN.md).
