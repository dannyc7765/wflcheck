# Decision log

One entry per meaningful technical choice. Each says what was decided, what else was considered, why, and what it costs. Newest at the bottom. Reversed decisions stay in the log, marked "Superseded by #N".

---

## 1. Next.js (App Router) + TypeScript on Vercel
*Milestone 1*

- **Decision:** one Next.js 16 app in TypeScript, deployed on Vercel's free Hobby plan.
- **Alternatives:**
  - a separate React SPA plus an Express or FastAPI backend
  - SvelteKit or Astro
  - a static site generated from a spreadsheet
- **Why:**
  - Item pages must be indexable ("Moon value NFLU" on Google), so pages are rendered on the server.
  - One language and one deploy for pages, the admin import and the future report API.
  - Vercel gives a global CDN and push-to-deploy for free.
- **Tradeoffs:**
  - Next's caching model is complex, and I must understand it to defend it (see #4).
  - Hobby is non-commercial only (no ads) and runs cron at most once a day.
  - Some lock-in to Vercel features (`"use cache"` tags, Analytics).

## 2. Neon Postgres + Drizzle ORM
*Milestone 1*

- **Decision:** a relational Postgres database (Neon free tier), with the schema written in TypeScript using Drizzle, plus generated SQL migrations.
- **Alternatives:**
  - Supabase
  - Firebase/Firestore (a document database)
  - SQLite or Turso
  - raw SQL with no ORM
  - Prisma
- **Why:**
  - The data is relational: games → items → aliases, seed values, and later trade reports that link items on two sides.
  - Unique constraints enforce the business rules in the database itself; for example, one alias can never point to two items.
  - Drizzle is thin over SQL, typed, and has no heavy runtime engine (unlike Prisma's).
- **Tradeoffs:**
  - Neon's free compute sleeps when idle, so the first query after a quiet spell is slower. This rarely matters because public reads are cached (#4).
  - Drizzle is one more tool to learn.

## 3. postgres.js driver (not Neon's serverless HTTP driver)
*Milestone 1*

- **Decision:** connect with the standard `postgres` (postgres.js) TCP driver, with `max: 1` and `prepare: false`.
- **Alternatives:** `@neondatabase/serverless`, which sends queries over HTTP or WebSockets and is built for serverless.
- **Why:**
  - It speaks plain Postgres, so the same code runs against Neon in production and a throwaway local Postgres in development and tests. No vendor-specific code path.
  - `max: 1`: each serverless function instance holds one connection.
  - `prepare: false`: Neon's pooled connection string goes through PgBouncer, which doesn't support prepared statements.
- **Tradeoffs:**
  - A cold function pays for a TCP and TLS handshake, which the HTTP driver avoids.
  - Acceptable because almost all reads come from the cache, not the database.
  - If write traffic grows (trade reports), I'll revisit this.

## 4. Cache everything public at the CDN ("use cache" + tags)
*Milestone 1*

- **Decision:**
  - All public reads go through functions marked `"use cache"`, with `cacheLife("days")` and a per-game `cacheTag`.
  - Pages are prerendered and served from Vercel's CDN.
  - An admin import calls `updateTag("game-<slug>")`, so new values appear on the next visit.
- **Alternatives:**
  - query the database on every request
  - time-based ISR only (for example, rebuild every 10 minutes)
  - a Redis cache
- **Why:**
  - Traffic will be spiky: one Discord post means thousands of visits within minutes.
  - With CDN caching, a spike becomes CDN hits, not database connections, which keeps the free tiers safe.
  - Tags give instant updates after an import without rebuilding constantly.
  - Verified live: `X-Vercel-Cache: HIT` on `/`, `/nflu` and `/safety`.
- **Tradeoffs:**
  - Caching bugs show stale data. I have to remember to call `updateTag` after every write that changes public data.
  - Without an import, values can be up to a day old.

## 5. Search runs in the browser
*Milestone 1*

- **Decision:**
  - The full item list (names, aliases, values) is embedded in the cached `/nflu` page.
  - Search and filters run in JavaScript on the device.
- **Alternatives:**
  - a search API route that queries Postgres (`ILIKE` or full-text search)
  - a hosted search service (Algolia)
  - Fuse.js in the browser
- **Why:**
  - A few hundred items is tens of KB, small enough to ship whole.
  - Results update on every keystroke with no network round trip, which matters on phones.
  - Search costs the server nothing.
  - Privacy: what people type never leaves their device, which the privacy page can promise.
  - The same item index will feed the calculator and the paste checker.
- **Tradeoffs:**
  - This stops scaling at many thousands of items; then I'd move to a separate cached JSON file or server search.
  - The plan described a separate `items.json` endpoint. Embedding the list in the page was simpler for milestone 1, so that endpoint was deferred.

## 6. Append-only seed values
*Milestone 1*

- **Decision:**
  - Hand-set values live in `seed_values`, one row per change.
  - The newest row is the current value.
  - An import adds a row only when the value actually changed.
- **Alternatives:** a `value` column on `items` that each import overwrites.
- **Why:**
  - An audit trail for free: "Moon went from 10 to 12 on Dec 19". This matters when people dispute values.
  - It enables a value-history chart later.
  - The valuation engine (release 2) needs each item's seed separately from its computed value.
- **Tradeoffs:**
  - Reading the current value means "latest row per item" instead of a single column.
  - Fine at a few hundred items; with much more data I'd add a view or a cached current-value column.

## 7. One admin token instead of accounts
*Milestone 1*

- **Decision:**
  - `/admin` is a public page, but each import must include `ADMIN_TOKEN` (64 random hex characters from an environment variable).
  - The server hashes both tokens with SHA-256 and compares them with `timingSafeEqual`.
  - It refuses to run at all if the token is missing or shorter than 16 characters.
  - The page is `noindex` and disallowed in `robots.txt`.
- **Alternatives:**
  - an auth provider (Clerk, Auth.js)
  - Vercel password protection
  - HTTP basic auth
- **Why:**
  - There is exactly one admin, and the project rules say no auth unless truly needed.
  - A 256-bit random token can't be brute-forced.
  - Comparing hashes makes both sides the same length, which `timingSafeEqual` requires, and doesn't leak the real token's length.
  - The constant-time comparison stops timing attacks from guessing the token one character at a time.
- **Tradeoffs:**
  - The token is pasted on every import; there is no session.
  - Multiple admins would have to share one secret.
  - There is no rate limit yet, so the token's length is the defence.

## 8. Fuzzy search thresholds
*Milestone 1, after the search fix*

> **Superseded in part by #26:** typo matches (rank 1) are no longer listed when any item matches at rank 2 or above.

- **Decision:**
  - Every word you type must match the start of some word in an item's name or alias.
  - Typos are measured with optimal-string-alignment Damerau-Levenshtein distance, where swapping two neighbouring letters counts as one edit.
  - Allowed typos per typed word: 0 for 1–3 letters, 1 for 4–7, and 2 for 8 or more.
  - Ranking:
    - 4: exact match
    - 3: whole name starts with the query
    - 2: every word is a prefix match
    - 1: same, but at least one word needed a typo
  - Ties are broken by value, then by name.
- **Alternatives:**
  - Fuse.js
  - a fixed similarity ratio (for example ≥ 0.8)
  - plain substring matching
  - Postgres `pg_trgm`
- **Why:**
  - Short words get no typo allowance because one edit turns "hat" into "cat", so short queries would match junk. They still match as prefixes ("han" finds Hang).
  - Longer words have more room for slips ("olympis" finds Olympus, "invsible" finds Invisible).
  - About 50 lines of code I can test and explain line by line; Fuse.js's scoring is harder to reason about.
  - The milestone 3 paste parser reuses the same file (`src/lib/fuzzy.ts`).
- **Tradeoffs:**
  - Two-edit typos in 7-letter words don't match ("olympia" doesn't find "olympus").
  - Matching is per word, so a typo that merges two words ("olympuswings") won't match.
  - Both are fixable by adding an alias.

## 9. Categories live in the game config
*Milestone 1, applied when adding hats and accessories*

- **Decision:**
  - The category list lives in `data/games/<game>.json`, stored in `games.config`.
  - The CSV import rejects any category that isn't in the list.
- **Alternatives:**
  - a TypeScript enum
  - a Postgres enum type
  - free-text categories
- **Why:**
  - Adding a second game, or a category such as `hats`, is a data change (`npm run db:setup`), not a code change. This is a hard product rule.
  - Validating on import catches typos like "emote" vs "emotes".
- **Tradeoffs:**
  - Renaming a category means re-importing the affected items.
  - The database doesn't enforce the category itself; the import does.

## 10. Server-side usage counters instead of analytics custom events
*Before milestone 2*

> **Superseded in part by #41:** paste checks also count the matched items, and those counts are shown on the site.

- **Decision:**
  - A `usage_counts` table with one row per game, event and UTC day, holding a count.
  - `POST /api/<game>/usage` with `{"event": "calculator_use" | "paste_check" | "share"}` adds 1 in a single atomic upsert (`ON CONFLICT DO UPDATE SET count = count + 1`).
  - No IP address, user agent, id or free text is stored.
- **Alternatives:**
  - Vercel Analytics custom events: [Pro and Enterprise only](https://vercel.com/docs/analytics/custom-events), not available on Hobby.
  - Plausible or Umami: paid, or one more service to host.
  - Logging each event as its own row.
- **Why:**
  - There is nothing per-person in the table, so there is nothing to leak and nothing for COPPA to cover.
  - A daily counter is enough to answer "is the calculator used? Do people share?"
  - The atomic upsert means two requests at the same moment can't lose a count. Verified locally: 3 increments fired at once gave 3.
  - The event allowlist (zod `enum` + `.strict()`) means no one can write arbitrary names or text into the database.
- **Tradeoffs:**
  - Anyone can inflate the numbers with `curl`. This is acceptable because they are private stats, never shown on the site and never used in values.
  - There is no "unique users" metric, by design.
  - Each counted action costs one function call and one database write. Fine at this scale.

## 11. Launch after the calculator and paste checker; reports and the engine come after
*Planning change*

> **Superseded in part by #18:** the release split still stands, but launch values are no longer hand-set community numbers. They are RAP from the game.

- **Decision:**
  - **Release 1 (public launch):** value list, W/F/L calculator, paste checker, share links.
  - **Release 2:** trade reports and the valuation engine.
- **Alternatives:**
  - launch with everything (the original M1–M5 order)
  - launch with only the value list
- **Why:**
  - The calculator and the checker are what people would actually come back for.
  - Hand-set values are enough to power them.
  - Reports and the engine need real traffic to be worth anything, so launching first collects that audience sooner.
  - Shipping in two releases is less risky than one big launch.
- **Tradeoffs:**
  - At launch, every value is hand-set (labelled "Seeded"), so value quality depends on me and the reviewers.
  - The checker's "report this trade" button arrives later.

## 12. Shareable verdict links: item slugs in the path, plus a generated Open Graph image
*Milestone 2. Built as planned; the build details are in #22.*

- **Decision:**
  - **URL format:** `/nflu/t/moon+griddy/hang`. Each side is a list of item slugs joined by `+`, and a repeated slug means quantity.
  - **Server-rendered page:** computes the verdict from current values.
  - **Preview image:** an `opengraph-image.tsx` route (`ImageResponse` from `next/og`) draws both sides and the W/F/L badge, so Discord shows a preview card.
- **Alternatives:**
  - query-string links (`?give=…&get=…`)
  - short links stored in the database
  - encoded or compressed state in the URL
- **Why:**
  - Nothing personal can get into the URL: only known item slugs. No usernames, no pasted text, and nothing stored per share.
  - Readable links look less like a scam in Discord.
  - Next's `opengraph-image` file convention receives path params, not query params, so the trade goes in the path.
  - Sides are sorted so one trade always has one URL, which means better cache hits.
- **Tradeoffs:**
  - Long trades make long URLs (capped at 8 items per side).
  - Discord caches previews, so an old link can show the verdict as it was when first shared. The page itself always shows current values, with an "as of" date.

## 13. Game-agnostic brand: WFLCheck at wflcheck.com
*Before launch*

> **Superseded in part by #37:** the homepage is no longer a hub of games. The brand and the `/<game>/...` URLs still stand.

- **Decision:**
  - The site is called WFLCheck, after the community's own word for a trade check ("W/F/L?").
  - The homepage is a hub that lists the games from the database and links to `/<game>`.
  - Game names appear in page titles, not in the brand: "Moon value (NFLU) | WFLCheck".
- **Alternatives:**
  - a game-specific name such as "NFLU Values", with a separate site per game
  - a name that includes "Roblox"
- **Why:**
  - The product rules require multi-game support from day one, and Steal a Brainrot comes next. With one brand, a new game is a new card on the hub and a new URL prefix, not a new domain, deploy or reputation to build.
  - Keeping "NFL" and "Roblox" out of the name and domain avoids trademark trouble. Game names are used only to describe what's on a page.
  - "W/F/L" is what players already type in Discord, so the name says what the site does.
  - Game-first page titles keep search rankings specific: people search "moon value nflu", not the brand.
- **Tradeoffs:**
  - The brand doesn't say which game it's for, so the hub and the page titles must.
  - The footer disclaimer currently names NFLU's parties (Roblox, Voldex, the NFL). It will need extending when a second game is added.

## 14. Redirect the old vercel.app address in code
*Before launch*

- **Decision:**
  - `next.config.ts` redirects every path on `nfl-values.vercel.app` to the same path on the domain in `NEXT_PUBLIC_SITE_URL`, with a 308 permanent redirect.
  - The redirect switches on only when that variable names a different host.
- **Alternatives:**
  - the Vercel dashboard's "Redirect to" setting. It covers domains added to the project, and Vercel's docs don't say it works for the default `.vercel.app` address.
  - a middleware/proxy check
  - no redirect at all
- **Why:**
  - Links already shared on the old address keep working, and search engines move their index to the new domain.
  - The redirect lives in version control and is tested.
  - Tying it to `NEXT_PUBLIC_SITE_URL` makes the order of steps safe: it can't turn on before the new domain works.
  - It matches the exact host only, so preview deployments still load.
- **Tradeoffs:**
  - The old host name is hard-coded.
  - Changing `NEXT_PUBLIC_SITE_URL` takes a redeploy to take effect, because Next reads redirects at build time.

## 15. Partial Prefetching explicitly off
*Before launch, fixing a build warning*

- **Decision:** set `partialPrefetching: false` next to `cacheComponents: true`.
- **Alternatives:**
  - `true`, which Next recommends for new apps and plans to make the default
  - leaving it unset, which behaves like `false` but logs a warning on every build
- **Why:**
  - With it on, Next serves the page shell for any matching URL before the real render finishes.
  - Tested locally: `/nflu/items/does-not-exist` and `/nope` returned **200** instead of 404. Search engines would index typo URLs as real pages ("soft 404s"), and broken links would look fine.
  - With it off, the first visit to a URL waits for the full render, so the status code is right: 404 for unknown items, 200 for real ones.
- **Tradeoffs:**
  - The first visit to an item added after the last build waits for one full render instead of showing a shell instantly. After that the page is cached.
  - Link prefetching works the older, per-link way.
  - Next says it will turn this on everywhere in the next major version. Before upgrading, we'll need another way to send real 404s.

## 16. Build warnings: override ESLint peer ranges, accept drizzle-kit's old esbuild
*Before launch, fixing install warnings*

- **Decision:**
  - Keep ESLint 10.
  - In `package.json` `overrides`, tell npm that `eslint-plugin-import`, `eslint-plugin-jsx-a11y` and `eslint-plugin-react` should use the project's ESLint.
  - Leave the `@esbuild-kit` deprecation notices and the `npm audit` esbuild advisory as they are.
- **Alternatives:**
  - downgrading to ESLint 9: tried, but npm marks it "no longer supported", so it swaps three warnings for an unsupported tool
  - `npm audit fix --force`, which would downgrade drizzle-kit from 0.31 to 0.18 and break migrations
  - an override that forces a newer esbuild into drizzle-kit's loader
- **Why:**
  - **ESLint:** `eslint-config-next` 16.5.3 accepts ESLint 9 or later. Its three plugins haven't added v10 to their declared peer range yet, even in their latest versions, but lint runs cleanly on v10. The override records that choice instead of hiding it.
  - **esbuild:** the advisory (GHSA-67mh-4wv8-2f99) is about esbuild's development server. The old esbuild only arrives through `drizzle-kit`, a command-line tool I run locally for migrations. It never serves requests and isn't part of the deployed site, and the newest drizzle-kit still depends on it.
- **Tradeoffs:**
  - If one of those plugins truly breaks on ESLint 10, npm won't warn us; we'd find out when `npm run lint` fails.
  - Two deprecation lines and "4 moderate vulnerabilities" stay in the install log until drizzle-kit drops `@esbuild-kit`. Remove the overrides once the plugins declare ESLint 10.

## 17. Research catalog: two value scales side by side, built from transcribed observations
*Before the real-data import*

> **Superseded in part by #19:** the database schema now has the catalog columns, and the importer reads this CSV.

- **Decision:**
  - Transcribe screenshots and Discord posts into three username-free input files in `data/`:
    - `nflu-rap-observations.csv`: one row per item card seen
    - `nflu-item-meta.csv`: event, type, aliases and exist counts
    - `nflu-community-quotes.csv`: Discord asking prices, posters anonymised as `poster-1`
  - `npm run catalog:build` (pure functions in `src/lib/catalog.ts`, tested) merges them into `data/nflu-items.csv` and a report.
  - Each item gets **two separate values**:
    - `rap_coins`, the in-game average auction sale
    - `community_value`, the Discord "Lava Scene 20-22" scale
  - Unknown values are left empty, and a `flags` column records how much to trust each field.
  - The database schema is **unchanged** for now. Mapping these columns into the site happens at import time, after review.
- **Alternatives:**
  - converting RAP into community units with one ratio and storing a single value
  - extending the `items` table and the importer now
  - typing the final CSV by hand
- **Why:**
  - **Two columns, not one converted value:** the two scales don't convert cleanly. On the 5 items that have both, the coins-per-unit ratio ranges from about 317K to 2.4M. A single ratio would hide that and invent precision.
  - **Observations kept as rows:** RAP changes over time and the same card appears in several screenshots. Keeping every observation gives a RAP history and makes the "most common, then latest" rule testable. Reposts in the same snapshot count once.
  - **Unknown stays unknown:** a RAP of 0 means "no sales yet" (every Christmas event item shows 0), so it's stored empty, never as 0. Exactly 500 or under 500 is flagged as a likely floor.
  - **No schema change yet:** only 9 items have a community value, so the site's single `value` column can't be filled from this data yet. Changing the schema before you approve the import would be work "for later".
  - **Script, not hand-edited output:** fixing a transcription means editing one input row and rebuilding. The script also checks that no alias points to two items and that every labeled-trade item exists.
- **Tradeoffs:**
  - There are three input files to keep in step instead of one.
  - The `creator` column stores Roblox creator names. They are public credits printed on each item card, not traders, and no trader, owner or leaderboard names are stored.
  - The `type` column comes from words in the official name (for example "...Backplate"), or is marked `type_from_picture`. 183 items stay `type_unknown` rather than being guessed.
  - In `nflu-labeled-trades.csv`, `label` is from the point of view of whoever gives the `give` items (W = they win). Most labels rest on one poll or one reply, so treat them as weak test cases.

## 18. RAP is the primary value for launch; community values are shown but not used
*Before the real-data import. Supersedes the hand-set community values in #11.*

- **Decision:**
  - The W/F/L verdict and the value list use **RAP**, the game's own average auction sale in coins.
  - Community values appear only where they exist, labelled "community asking price (limited data)". They are never used in a verdict.
  - Items with no recorded sales are left out of the verdict totals, with a warning that names them.
  - Community values will be built from release-2 trade reports.
- **Alternatives:**
  - the original plan: hand-set community-scale values ("Moon 12")
  - converting RAP to the community scale with one ratio
  - counting unpriced items as 0
  - hiding unpriced items
- **Why:**
  - **Community data is too thin:** the transcription found community values for 9 of 512 items, all from one seller's reposted asking prices. Asking prices also lean high. A verdict built on that would be wrong for almost every trade.
  - **RAP covers more and is neutral:** it exists for 397 items. It comes from the game's own auction sales, not from anyone with items to sell, and it's verifiable: anyone can check it in-game.
  - **No conversion ratio:** on the 5 overlapping items, coins per community unit range from about 317K to 2.4M. One ratio would invent precision.
  - **Unpriced isn't 0:** a new Christmas item with no sales counted as 0 would make a trade look like a big loss. Leaving it out and saying so is honest, and the user can judge.
- **Tradeoffs:**
  - RAP is what things sold for, not what traders ask. Hyped items may trade above RAP, and the verdict won't know until trade reports exist.
  - RAP comes from screenshots on one date, so it goes stale until the next import. 153 prices are approximate.
  - A trade made mostly of unpriced items gets no verdict.

## 19. Importing the catalog: extend the existing tables, RAP history in seed_values
*Preparing the production import*

- **Decision:**
  - **Migration `0002` only adds columns:**
    - on `items`: `rarity, item_type, creator, community_value, community_range, community_sources, event, obtainable_until, flags`
    - on `seed_values`: `approx, observed_at`
  - `seed_values` now holds RAP in coins, one append-only row per price change. Items with no recorded sales get no row.
  - **"approx." prices:** the low-res collage, the 500 floor, values under 500, and very low prices for an item's rarity (`rap_lowres`, `rap_floor`, `rap_tiny`, `rap_low_for_rarity`).
  - **Exist counts:** imported only when confirmed. Anything flagged `exist_count_unsure` is stored as null and hidden.
  - **Rarity:** `Custom` is a seventh value with its own badge, not ranked above or below the others.
  - **The importer:**
    - always offers `--dry-run`, which reads inside a READ ONLY transaction and prints items added, updated and removed (with "now an alias of …" for merges)
    - `--replace` deletes items missing from the file and clears the old value history; the default never deletes
  - **The old sample items are replaced:**
    - "Hang" becomes an alias of Neighborly Hang, and "Grey Evil Beanie" an alias of Grey Evil
    - Moon, Griddy and Invisible Sturdy are matched by name
    - their old community-scale values are cleared
- **Alternatives:**
  - a new `rap_values` table, or renaming `seed_values`
  - a separate observations table holding every screenshot reading
  - deleting and recreating everything
  - a migration that deletes the old values
- **Why:**
  - **Additive migration:** the site that's live now keeps working after the migration, because it never reads the new columns. The order "migrate → import → deploy" has no broken window, and rollback is just "don't deploy".
  - **Reusing `seed_values`:** with RAP as the launch value, RAP is the seed that the release-2 engine blends trade data into. The table already has the right shape: append-only, newest row wins, and an audit trail. A new table would duplicate it.
  - **Clearing the old values in the import, not the migration:** "12" and "7,080,000" in one history would make a fake price jump. Doing it in an explicit `--replace` import, shown in the dry run first, keeps the deletion visible and reviewed instead of hidden in a migration.
  - **Dry run inside a read-only transaction:** Postgres itself refuses writes, so the preview can't change anything even by mistake. It was tested: an UPDATE in that mode fails.
  - **Hiding unconfirmed exist counts:** a wrong scarcity number ("only 999 exist") moves prices. No number is better than a guess.
- **Tradeoffs:**
  - The name `seed_values` is a little less obvious now, so the schema comment explains it.
  - `items.flags` is a plain text array, not a validated enum. It's for display and review, not logic, except the approx flags, which are read at import.
  - `--replace` is powerful. It's opt-in and always preceded by a dry run.
  - Old item URLs for removed items (`/nflu/items/hang`, `/nflu/items/grey-evil-beanie`) now return 404. That's acceptable before the public launch.


## 20. Fair band: 10%, measured as bigger side / smaller side
*Milestone 2 (calculator)*

- **Decision:**
  - A trade is **Fair** when the bigger side is worth at most 10% more than the smaller side: `max / min − 1 ≤ 0.10`. Otherwise it's a Win for whoever gets the bigger side and a Loss for the other trader.
  - The band is one constant, `FAIR_BAND` in `src/lib/verdict.ts`.
  - The percentage shown to the user is the same symmetric number, signed from their side: "+11%" means you get 11% more than you give, "−11%" means you give 11% more than you get.
  - *Changed while building the UI:* at first the display kept `(get − give) / give`. On a real trade (C$ 7.23M for C$ 6.49M) the page then showed "Lose −10%" next to "within 10% is Fair", which looks contradictory. The verdict and the number now always agree.
- **Alternatives:**
  - 5% or 20%
  - the original rule, `|get − give| / give ≤ 10%`
  - a band per game in the game config
- **Why:**
  - **10%:** RAP is an average of past auction sales, read from screenshots, and 153 prices are approximate, so a few percent either way is noise. At 5% verdicts would flip on that noise. At 20% a clear 1.2x overpay would be called "Fair", but traders in the channel call that a W.
  - **Symmetric:** with the old rule the same trade got two verdicts. Giving 100 for 111 was +11% (W), but the other trader, giving 111 for 100, was −9.9% (F). Dividing by the smaller side gives both traders the same answer (W for one, L for the other).
  - **One constant, not game config yet:** there is one game. Moving it into the config is a one-line change when a second game needs a different band.
- **Tradeoffs:**
  - "Fair" covers up to 10% more for the larger side, which is a little wider than −10% on the get side (−9.1%). That's the price of symmetry.
  - Exactly 10% counts as Fair; a small epsilon absorbs floating-point error (110 / 100 − 1 is 0.10000000000000009 in JS).

## 21. Paste parser: exact names first, then greedy longest match; ambiguity always asks
*Milestone 3 (paste checker)*

- **Decision:**
  - `parseTrade(text, index)` in `src/lib/parser.ts` is a pure function: tokenize, scan, then assign sides.
  - **Scan order at each word:**
    1. The longest exact name or alias starting there (up to 6 words). This runs *before* "and"/"with" are treated as separators, so "Cookies And Cream Gloves" and "Reindeer Nose With Antlers" stay whole.
    2. Trade words: `for`/`4` flip the side, `lf`/`want` set GET, `trading`/`t/s` set GIVE, and `+ , / and & with` separate items.
    3. Quantities: `2x`, `x2`, a leading `3`. A trailing bare number is a value quote ("Moon 12"), not a quantity.
    4. Filler and lingo (`w`, `or`, `l`, `is this`, `adds`...) are skipped.
    5. Otherwise, the longest window of words that matches with `matchScore` from `src/lib/search.ts`, the same word-prefix and typo rules as the value list (#8).
  - **Matches are graded** exact, prefix, typo, ambiguous or none:
    - If more than one item fits at the prefix level, the phrase is **ambiguous** and the UI makes the user pick, even when one candidate scores a little higher. "zeus thunder" fits three Zeus items; "black messy" fits two.
    - With more than 3 typo-only candidates the word is treated as unmatched ("good" is one edit from "gold", but it isn't an item).
  - **Unmatched words are kept as "none" phrases** with up to 3 suggestions, never dropped.
  - **Whose side is whose:** text before `for` is GIVE. "my" and "his/your" swap it when the post says so ("his worm for my hyperglow").
- **Alternatives:**
  - split on separators first, then match each chunk (breaks names containing "and", and fails on "grey evil void spark" with no separator)
  - the plan's similarity thresholds (auto-match at ≥ 0.85, "did you mean" at 0.65–0.85)
  - an NLP library or an LLM call
  - auto-picking the best-scoring candidate
- **Why:**
  - **Exact first** means a real item name can never lose to a separator or a filler word.
  - **Reusing `matchScore`** means search and the parser agree. If "olymp" finds Olympus Wings in the list, it does in a pasted post too. There is one set of typo rules to test and explain.
  - **Asking on ambiguity:** a wrong silent pick gives a confident wrong verdict, which is the worst outcome for a trust-first site. One extra tap is cheap.
  - **No LLM:** it's free, instant, offline on the phone, deterministic and testable, and the pasted text never leaves the device.
- **Tradeoffs:**
  - The direction of "X for Y" is a convention, not a fact. In labeled trade #5 the asker's own items were the ones *after* "for". The tests accept either orientation for posts without "my"/"his", and the UI has a **Swap sides** button.
  - The filler list is hand-maintained. A new slang word shows up as an unmatched phrase (visible, not harmful) until it's added.
  - Greedy left-to-right can in theory pick a long fuzzy window over a better split. Exact matches are tried first at every length, which covers every real post we have.

## 22. Calculator and share page: one client component, the share page is the calculator prefilled
*Milestone 2 (calculator and share links)*

- **Decision:**
  - **`/nflu/calc`:** a client component (`Calculator.tsx`) holds both sides in React state. It computes the verdict with `computeVerdict` on every change, using the item list embedded in the cached page (as for the value list, #5).
  - **`/nflu/t/<give>/<get>`:** the same `Calculator`, prefilled from the URL. The server renders it (so the verdict is in the HTML and in the metadata), and the visitor can edit it straight away.
  - **Shared loader:** `load.ts` next to the page is used by the page, its metadata and its `opengraph-image.tsx`, so the card can never disagree with the page.
  - **Share pages are `noindex, follow`,** with a canonical URL, and a non-canonical slug order gets a 308 redirect to the sorted one.
  - **The OG image is rendered on demand** (any trade is possible, so it can't be prerendered). It sends `Cache-Control: s-maxage=86400, stale-while-revalidate`, so the CDN renders each card at most about once a day.
  - **The share buttons are "Copy link" and "Copy text".** If the clipboard is blocked (some in-app browsers), the text appears in a box to copy by hand.
- **Alternatives:**
  - a separate read-only verdict page with an "Open in calculator" button
  - keeping the calculator state in the URL on every change
  - indexable share pages
  - the Web Share API sheet instead of copy buttons
- **Why:**
  - **One component:** one place for the verdict UI, and someone opening a friend's link can change one item and re-share without starting over. The server still renders the first view, so there's no loading flash and Discord's crawler sees the real title.
  - **No URL syncing:** the link is built only when you press Copy. Rewriting the URL on every tap adds history and router complexity for no user benefit.
  - **noindex:** there are millions of item combinations. Indexing them would flood search results with near-duplicate thin pages and dilute the item pages that should rank.
  - **CDN header on the image:** without it Next sent `max-age=0`, so every Discord unfurl would have run a function and re-drawn the PNG. Verified locally: the header is now `public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800`.
  - **Copy buttons:** they were in the brief, and Discord on desktop is where the links get pasted. The Web Share sheet is a phone-only nicety, worth adding later if people ask.
- **Tradeoffs:**
  - A share page sends the whole item list (about the same size as the value list), not just the few items in the trade. That's the cost of making it editable.
  - A card can be up to a day out of date after an import, on top of Discord's own cache. The page itself always shows current values.
  - `generateStaticParams` returns one sample trade, because Cache Components needs at least one. Every other trade renders on first visit and is then cached.

## 23. Paste checker UI: parse on "Check", one correction dropdown per phrase, ambiguity blocks the verdict
*Milestone 3 (paste checker)*

> **Superseded in part by #40:** the verdict is now above the item rows, not below them, and the page scrolls to it.

- **Decision:**
  - `/nflu/check` parses when the user presses **Check trade** (or taps an example), not on every keystroke.
  - **Every phrase gets a row:** the words as read, a status (Matched, Typo fixed, "3 items fit: pick one", "Not matched: not counted"), and a native `<select>` with the candidates. The select also offers "Search all items…", which opens the calculator's search box for that phrase, and "Not an item".
  - **The verdict is hidden while any ambiguous phrase is unpicked.** Unmatched phrases don't block it; they're listed in a red "Not counted" line above the verdict.
  - A **Swap sides** button fixes posts written the other way round (see #21).
  - "Open in calculator" links to the share URL, which is the calculator prefilled (#22). Only matched item slugs go into it, never the pasted text.
- **Alternatives:**
  - live parsing as you type
  - tappable chips that open a custom picker
  - auto-picking the top candidate and letting the user fix it afterwards
- **Why:**
  - **Parse on submit:** pasting is one action, so a button matches it. Live parsing would flash half-typed matches ("zeus" → 3 items → "zeus thunder" → 3 items) and make the `paste_check` counter meaningless.
  - **Native select:** on phones it opens the OS picker, with big targets, keyboard and screen-reader support for free. The correction is one tap away, and there's no custom popover to build and test.
  - **Blocking on ambiguity:** a verdict computed with a guessed item looks just as confident as a correct one. Making the user choose is the honest behaviour (#21).
- **Tradeoffs:**
  - One extra tap (Check) compared with live parsing.
  - Corrections apply to this check only. Learning new aliases from them is deliberately out of scope (PLAN §2).

## 24. Usage counters wired up; the usage route is rate-limited in memory, not in Postgres
*Launch (counters and rate limit)*

- **Decision:**
  - **What gets counted** (`src/lib/track.ts`, sent with `navigator.sendBeacon`):
    - `calculator_use`: once per browser session, the first time the user's own input produces a verdict. Opening a shared link doesn't count.
    - `paste_check`: each press of "Check trade" that matches at least one item.
    - `share`: each press of "Copy link" or "Copy text".
  - **`POST /api/<game>/usage` allows 20 events per IP per minute.** It then returns `429` with `Retry-After: 60`. The limiter is a fixed window held in memory, per server instance (`src/lib/rate-limit.ts`), capped at 10,000 tracked IPs.
- **Alternatives:**
  - the plan's Postgres `rate_limits` table keyed by `HMAC(FINGERPRINT_SECRET, ip)`
  - Vercel's firewall rate-limit rules
  - Upstash Redis
  - no limit
- **Why:**
  - **The goal is to protect the database from a script.** A Postgres limiter adds a database write to *every* event, doubling writes on exactly the path it's meant to protect.
  - **Privacy:** the IP is held in RAM for at most a minute and never written anywhere, so there's no hashed-IP table to explain on the privacy page and no new secret to manage.
  - **No setup:** no migration, no new environment variable, no extra service. It worked the moment it deployed.
  - **"Good enough" fits the stakes:** these are private stats, never shown or used in values (#10). A limit that's roughly right per instance is enough to stop a `curl` loop.
- **Tradeoffs:**
  - Each server instance keeps its own counts, and a cold start resets them. A determined attacker spread over many instances or IPs gets more than 20/minute. That's acceptable for counters, not for trade reports.
  - **Release 2 trade reports will still use the plan's Postgres limiter plus Turnstile**, because there a precise, shared limit matters.
  - Tested locally: 20 requests returned `204`, the 21st to 23rd returned `429`, and another IP was unaffected.

## 25. Paste-checker state as pure functions; OG card laid out for Discord on phones
*Launch fixes after the first iPhone test*

- **Decision:**
  - The checker's state changes (`runCheck`, `pickItem`, `rowStatus`) live in `src/lib/checker.ts` as pure functions with unit tests. The component only renders them.
  - **Every check rebuilds the rows from the parser and gives them new keys** (`<check number>-<index>`). So no pick survives a new check, and React mounts new `<select>` elements instead of reusing old ones.
  - **Example buttons blur the textarea before filling it.**
  - **Each phrase's dropdown gets its own full-width line**, with the matched item's name and price on a line of their own under it.
  - **OG card:**
    - the bottom-left corner stays empty (Discord draws its "ALT" badge there)
    - less top padding, bigger text and badge
    - prices under the item names
    - at most 3 items per side, then "+N more"
- **Alternatives:**
  - keep the state in the component and fix it there
  - add React Testing Library and jsdom to test the component itself
- **Why:**
  - **Pure functions** let the reported bugs become plain Vitest tests ("a pick never carries over", "an example fills the textarea") with no DOM test stack. That fits the project rule of testing core logic with the tools already here.
  - **New keys per check:** with index keys, React reused the previous check's `<select>`. iOS Safari's native picker can keep a reused element's selection. The report of "zeus thunder" showing "Picked" fits that.
  - **Blur first:** on iOS, a focused textarea can commit pending keyboard input when focus moves, overwriting the value React just set. That fits the empty textarea in the report.
- **Tradeoffs:**
  - I couldn't reproduce the iPhone bugs in Playwright's WebKit. The examples worked there before and after the fix, so these fixes target the most likely iOS causes and need a check on a real iPhone.
  - Cards show at most 3 items per side; longer trades show "+N more". The page itself always lists everything.

## 26. Search: typo matches only when nothing matches properly; one "approx." sentence
*Launch polish. Supersedes part of #8.*

> **Updated by #43:** the value list intro no longer shows the approx. sentence. Item pages and the tappable marker do.

- **Decision:**
  - `filterItems` drops typo-only matches (rank 1) whenever any item matches exactly, by name start or by word prefix (rank 2 or above).
    - "hang" now lists Neighborly Hang (alias) and Ice Cube Hanging Mouthguard (prefix). Zeus Handheld Thunderbolt and the two Vanguard items, which are only one edit away ("hand", "vang"), are no longer listed.
    - "invsible" and "olympis wings" still work, because nothing matches them properly.
  - One sentence explains "approx.", `APPROX_NOTE` in `src/lib/site.ts`. It's shown on item pages and in the value list intro, and it's the tooltip of the one shared `ApproxMark` marker used by the value list, the item picker and the calculator.
  - Tests run against the real catalog in `data/nflu-items.csv`, the file imported into the live site (512 items, 397 priced, 153 approximate).
- **Alternatives:**
  - keep listing typo matches at the bottom (#8)
  - drop typo matches only when there's an exact match (rank 4)
  - a similarity cut-off
- **Why:**
  - **Rank 2 or above, not only exact:** "Ice Cube Hanging Mouthguard" is a real match for "hang". A typo look-alike under a real match is noise, especially on a phone where only about 6 results fit.
  - **Typo matching still works where it's needed:** when the user really did misspell something, nothing matches properly, so the typo results appear.
  - **The parser already worked this way** (#21: prefix candidates beat typo candidates). Now the search box and the paste checker behave the same.
  - **One sentence:** three different explanations of the same marker made people wonder whether they meant different things. A test fails if another hand-written version appears in the UI.
- **Tradeoffs:**
  - If you type the correct start of one item while meaning a misspelled other item, the other item won't show until you type more. That's rare, and typing one more letter fixes it.
  - The tooltip (`title`) doesn't appear on tap on phones. Item pages and the value list intro show the sentence as text, which covers phones.

## 27. "approx." is a tappable button with a popover, not a tooltip
*Launch polish. Builds on #26.*

- **Decision:**
  - `ApproxMark` (`src/components/ApproxMark.tsx`) is a `<button>` with `aria-expanded` and `aria-controls`. Tap, Enter or Space opens a small note showing `APPROX_NOTE`; a second tap, a tap outside or Escape closes it.
  - After opening, the note measures itself and slides sideways to stay 16px inside the screen, so it fits wherever the marker sits (right-aligned prices, the big price on an item page, calculator rows).
  - **The marker never sits inside a link or a button:**
    - value-list rows use a "stretched link": the item name is the `<a>`, and its `::after` overlay covers the row
    - item-search results use a stretched button the same way
    - the marker sits above the overlay (`z-10`), and `z-40` while open
  - Text near the marker is faded with a colour (`text-foreground/80`), not `opacity`.
- **Alternatives:**
  - keep the `title` tooltip
  - a native `<details>` element
  - a popover library (Radix, Floating UI)
  - the HTML `popover` attribute
- **Why:**
  - **Phones:** most visitors are on phones, where `title` never shows. The explanation has to be one tap away.
  - **Button, not `<details>`:** `<details>` can't sit inside a flex row of prices without breaking the layout, and it doesn't close on an outside tap.
  - **No library:** one popover, about 40 lines, with nothing else to position. Floating UI would be a dependency for a single tooltip. The `popover` attribute's light-dismiss is attractive, but anchoring it next to the marker still needs CSS anchor positioning, which isn't in every Safari version yet.
  - **Stretched links:** a `<button>` inside an `<a>` is invalid HTML, React warns about it during hydration, and the tap would open the item page. With the overlay, the whole row stays clickable and the marker stays its own control.
  - **Colour instead of opacity:** `opacity` below 1 creates a stacking context, which trapped the open note under the next row's label in the paste checker. The WebKit test caught it with an `elementFromPoint` check.
- **Tradeoffs:**
  - The small marker is padded to a bigger tap area. It's still smaller than 44px tall, to keep price rows compact.
  - Items inside a native `<select>` (the checker's dropdown) still show the plain word "approx.": an `<option>` can't hold a button. The matched-item line under the dropdown has the tappable marker.
  - The 375px WebKit test (Playwright) lives outside the repo for now: 53 checks across the value list, item page, calculator search, calculator rows and paste checker. Making it a committed end-to-end suite would mean adding Playwright to the project.

## 28. Playwright e2e suite in the repo, run in GitHub Actions against a local production build
*Testing. Brings the 375px WebKit checks noted in #27's tradeoffs into the repo.*

- **Decision:**
  - `@playwright/test` with one project: WebKit, iPhone 13 profile at a 375px viewport. Specs are in `tests/e2e/`, deliberately few and high-value:
    - the three paste-checker example buttons, plus one example replacing another
    - calculator add, swap and clear
    - the approx. marker opening and closing (tap, second tap, outside tap, Enter, Escape)
    - a share page and its OG image returning 200, following the page's own `og:image` tag
    - no horizontal scroll on `/nflu`, `/nflu/calc` and `/nflu/check`
  - Playwright's `webServer` seeds the database (`npm run e2e:seed`: migrate, games, `data/nflu-items.csv`), then runs `next build && next start`.
  - **Database:** the suite reads only `E2E_DATABASE_URL` and throws unless its host is localhost (`tests/e2e/local-db.ts`). It sets `DATABASE_URL` for the build and server itself; real environment variables override `.env`, so the production URL in `.env` is never used.
  - `npm run typecheck` is `next typegen && tsc --noEmit`: the `PageProps`/`LayoutProps` route types are generated into `.next/types` (gitignored), so a clean checkout has to generate them first. The first CI run caught this; locally the types were left over from earlier builds.
  - **CI** (`.github/workflows/ci.yml`): on every push and PR, one job runs lint, typecheck, unit tests, then e2e. A `postgres:18` service container is the database. Browsers are cached by Playwright version. No secrets.
- **Alternatives:**
  - keep the checks as ad-hoc scripts outside the repo
  - run against the live site, or a Vercel preview deploy
  - `next dev` instead of a production build
  - a CSV-backed data layer in the app for tests, instead of a database
  - all three browsers, or several phone sizes
  - separate CI jobs for each step
- **Why:**
  - **In the repo:** the checks caught real bugs (#27's stacking context), so they should run on every change, not only when someone remembers.
  - **Production build:** prerendering, caching and minified client code only exist in a build; a dev server hides bugs in exactly those. The live site would mean testing production data and changing the real usage counters.
  - **Real Postgres seeded from the CSV, not a CSV mode:** the pages, `generateStaticParams` and the usage route all read through Drizzle. A test-only data path would be app code that exists only to be tested, and it would leave the real queries untested. The service container costs a few seconds, and the seed reuses the production setup scripts.
  - **Local-only guard:** `next build` loads `.env`, which holds the production URL. A separate variable, plus a hard host check, makes "ran the tests and wrote to production" impossible rather than unlikely.
  - **WebKit at 375px only:** iPhone Safari is where most visitors are, and the narrowest common screen is where layouts break. More browsers would multiply the run time for bugs we haven't seen.
  - **One job:** the steps must run in order anyway (lint fails fast, e2e is slowest), and one job means one `npm ci`.
- **Tradeoffs:**
  - Tests wait for network idle before tapping. The pages are prerendered, so a tap before hydration is lost; networkidle is slower than waiting for a specific signal, but it needs no test hooks in the app.
  - The seed imports today's CSV, so tests that name items (Moon, Neighborly Hang) break if those items are renamed or removed. That's acceptable: renaming them should be a conscious change anyway.
  - A cache hit still runs `playwright install-deps` (about 30s of apt) because the cache holds the browser, not Ubuntu's libraries.
  - The rate limiter and usage counter run for real against the throwaway database. The suite's few requests are far under the limit.

## 29. December catalog update: keep the no-price marker, official types, "LA" removed, slang by prefix
*Catalog update from 28 more screenshots (inventory C, griddy/valk/"la" searches). Extends #17 and #19.*

- **Decision:**
  - **No-price markers:** the game shows two: `--` and `C$ 0`. Both are stored as unknown (never 0), and the card's marker is kept as a flag: `no_price_dash` or `no_price_zero`. Older rows that were transcribed as a bare `0` get no marker flag, because nobody recorded which one they showed.
  - **Official types:** where the side panel was open, its type wins over the type guessed from the name. Panel names are mapped onto the existing words: Hat → hat, HeadAccessory → head accessory, FirstDownAnimation → first down, FBTexture → football, Cleat → cleats.
  - **"LA" is deleted.** It came only from the Discord text "for la and flow state" (`raw-trade-posts.txt`), added in commit e115553 as a guess. An in-game "la" search lists only names *containing* "la" (Black…, Planting…), and none is called LA. "la" is now unknown slang: the parser shows it as unmatched. Labeled trades 5–7 keep their raw text but are marked `complete=no`.
  - **Slang:** "valk", "gravity beanie" and "olymp" get **no alias**. The prefix matcher already gives the right answers. "valk" asks you to pick from all five Valkyrie items: Sparkle Time Valkyrie, Aurora Valkyrie, Toddler Valkyrie, OG Valk and Blackvalk. "gravity beanie" asks, because two exist (Borealis, Light Blue Y2K). "olymp" finds Olympus Wings.
- **Alternatives:**
  - mapping both markers to one "unknown" with no trace
  - keeping the name-based types
  - keeping "LA" as an unverified item
  - adding the aliases as asked
- **Why:**
  - **Markers:** we don't know yet whether `--` and `C$ 0` mean different things (never sold vs. no recent sale). Throwing the difference away now can't be undone later. Keeping it costs one flag.
  - **"LA":** a matched-but-unpriced fake item is worse than an honest "not matched". It looks like the site knows something it doesn't.
  - **No aliases:** an alias can only point at one item, so "valk" as an alias would silently pick one Valkyrie. An "olymp" alias was tried and **broke "olymp wings"**: exact matching took "olymp" and left "wings" unmatched. Prefix matching already handles both.
- **Tradeoffs:**
  - Two more flag values. They're informational, not approx flags, so no price display changes.
  - "Injured Griddy" (Custom, C$ 0) is a different item from the old "Griddy" entry. "Griddy" stays `name_unverified` until someone sees its card.
  - The "la" search covered one player's inventory, so "no item called LA" is very likely but not proven.

## 30. Importer: `--remove-missing` deletes without resetting price history
*Needed to delete "LA" from production (#29)*

- **Decision:** a new `--remove-missing` flag deletes items that aren't in the file and keeps every `seed_values` row. `--replace` is unchanged: it deletes AND resets the history, for a change of value scale only (#19).
- **Alternatives:**
  - `--replace` again
  - deleting "LA" by hand in SQL
  - leaving it in the database, inactive
- **Why:**
  - `--replace` would throw away the RAP history that the append-only table exists to keep, just to delete one item.
  - Hand SQL skips the dry run and the review.
  - The flag reuses `importItems`' existing `removeMissing` option, so the change is two lines.
- **Tradeoffs:** one more flag to learn. The usage text says which one wipes history.

## 31. Parser: a longer prefix match beats a shorter exact name
*Found by the December catalog: there's now an item called just "Black"*

- **Decision:** exact names still go first (#21), with one exception. If a longer run of words starting at the same place is a **prefix-level** match (every word starts a word of an item), the longer phrase wins. "black messy" now asks Black Messy Wavy / Black Messy Locs / Messy Style In Black. Before, it matched "Black" and left "messy" unmatched. Typo-level matches never beat an exact name.
- **Alternatives:**
  - dropping or renaming the item "Black"
  - a stop-list of one-word names
  - fuzzy before exact
- **Why:**
  - "Black" is a real item (a Ruby by est510, C$ 129K), so dropping it would be wrong.
  - A stop-list needs upkeep every time a one-word item appears (Dreams, Beggin, Boneless are new too).
  - Fuzzy-first would break "Half And Half Football".
  - The rule only fires when the longer phrase fits real items, so a post that says "black" alone still gets the item Black.
- **Tradeoffs:** an extra fuzzy pass after each exact match. That's a few hundred comparisons per post, which isn't noticeable.

## 32. Community estimate for a few top-traded items with no auction sales (accepted, deferred)
*Status: **accepted, deferred to Release 2** (Dec 20, 2026). It needs trade-report data (M4) to source the estimates, so nothing is built yet. Extends #18 without reversing it. The approval answers at the end of this entry override the proposal text where they differ.*

**Problem.** Many of the most-traded items have no RAP at all: Olympus Wings, Smith Knicks, Flow State, Griddy, PBNJ and the Valk items. Today the verdict leaves them out with a warning, so a trade built around them gets no verdict. That is exactly the trade people most want checked.

- **Proposal:**
  - **What it is:** a coin **range** (for example "C$ 1.5M–2.0M"), not a single number. It's set by hand for at most ~10 items, and only items with **no RAP**. When an item gets a real RAP, the estimate is retired automatically and RAP is shown instead.
  - **Where the number comes from:** comparable trades. These are Discord posts or trade reports where the item was swapped for items that *do* have RAP. Example: "Smith Knicks for Void Delicacies + X" implies a value for Smith Knicks. Each source is a row in a new input file, `data/nflu-community-estimates.csv`: item, implied low/high, the evidence (anonymised: `poster-3`, never a username), date.
    - To publish, an estimate needs **2+ sources from different posters within the last 30 days**. The range is the lowest to highest implied value.
    - An estimate older than 30 days is hidden, not shown stale.
  - **Storage:** a separate table, `community_estimates` (item, low, high, sources count, basis text, as_of), append-only like `seed_values`. It is not stored in `seed_values` and not in the existing `community_value` column, which holds Discord units ("20–22"), a different scale.
  - **How it's shown, always visibly different from RAP:**
    - **Value list / item page:** the price slot still says "no auction sales". Under it is a separate badge, "Community est. C$ 1.5M–2.0M", with a dashed outline and its own colour. Tapping it opens a popover with the basis, number of sources and date (the same pattern as the approx. marker, #27).
    - **Calculator / paste checker:** the RAP totals and the W/F/L verdict **don't change**. Items with an estimate are listed under "Not in the RAP total". A second, clearly separated box, **"Including community estimates"**, shows range totals for each side. It only gives a lean ("likely Win") when the whole range agrees, otherwise "too close to call".
    - **Share card (OG image):** RAP only. The shareable number stays verifiable in-game.
  - **Guard rails in code:**
    - The RAP total function takes RAP prices only. Estimates are a different type and field, so summing them in is a type error, not a review comment.
    - A unit test pins that a trade's RAP total is identical with and without estimates present.
- **Alternatives:**
  1. Do nothing until trade reports (M4) exist: honest, but the most-traded items stay unchecked for weeks.
  2. Convert the Discord unit scale to coins with one ratio: rejected in #17/#18. The ratio varies 7.7x across the 5 items that have both.
  3. Put estimates into `seed_values` with a flag: one wrong query or one missed flag mixes them into RAP silently. That's exactly the failure to avoid.
  4. Use estimates in the main verdict when RAP is missing: makes the headline depend on hand-set numbers, and users can't tell which verdicts are "real".
- **Why this one:**
  - It answers the most common question with a number.
  - It keeps every RAP figure and the headline verdict exactly as verifiable as today.
  - A separate table plus a separate type means mixing them would take deliberate work, not a slip.
  - The 2-source / 30-day rule stops one loud seller from setting a price. Asking prices lean high (#18).
- **Tradeoffs:**
  - Hand curation is ongoing work, and someone must collect comparable trades. **Today none of the 6 items meets the 2-source rule** from the data we have. The only community number is PBNJ "3–4", one seller's asking price in units, not coins. So building this first needs sourced trades.
  - Two totals on one screen is more to read. The second box is collapsed when the trade has no estimated items.
  - It needs one additive migration (a new table), on the same migrate → import → deploy order as #19.
- **Open questions for approval:**
  - Which items exactly? "Valk" matches five items (#29). Is it OG Valk, Sparkle Time Valkyrie, or both? "Griddy" may be the old entry or Injured Griddy (Custom).
  - Is 2 sources / 30 days right, or should it be stricter?
  - Should the "Including community estimates" box give a lean at all, or only show the ranges?
- **Approval answers (Dec 20, 2026):**
  1. **Items:** Olympus Wings, Smith Knicks, Flow State, Griddy, PBNJ, OG Valk. The Custom items (Injured Griddy, Sparkle Time Valkyrie) are skipped.
  2. **Source rule:** 2+ different posters within 30 days. **Never use a single seller's claims about their own item.**
  3. **No lean.** The "Including community estimates" box shows the ranges only. The verdict stays RAP-only.

## 33. Lopsided trades show a multiple ("4.6x") instead of a percentage
*Launch readiness. Display only; the verdict rule (#20) is unchanged.*

- **Decision:** when the bigger side is worth more than 2x the smaller, the difference shows as "4.6x" (one decimal, no sign) and the sentence says "you get 4.6x what you give". Up to and including 2x it stays a signed percentage ("+100%"). The threshold is one constant, `MULTIPLE_FROM` in `src/lib/verdict.ts`.
- **Alternatives:**
  - always a percentage
  - always a multiple
  - a signed multiple ("−4.6x")
- **Why:**
  - "+451%" is hard to read and looks like a bug.
  - Traders already say "that's 4x" for lopsided trades.
  - Near the fair band, percentages are clearer: "1.1x" hides the difference between 8% and 12%.
  - No sign, because "−4.6x" reads as a negative multiple, and the Win/Lose word beside it already gives the direction.
- **Tradeoffs:** two formats for one number. The switch happens far from the 10% band, so no verdict sits near it.

## 34. Security headers: a static CSP set in next.config, checked by every e2e test

> **Updated by #48:** `dangerouslySetInnerHTML` is now used in one place, `JsonLd.tsx`, for structured data with `<` escaped.
*Launch readiness*

- **Decision:**
  - Every response gets these headers (`src/lib/security-headers.ts`, wired in `next.config.ts`):
    - a Content-Security-Policy that limits everything to this origin: `frame-ancestors 'none'`, `object-src 'none'`, `form-action 'self'`, `base-uri 'self'`
    - `X-Frame-Options: DENY`
    - `X-Content-Type-Options: nosniff`
    - `Referrer-Policy: strict-origin-when-cross-origin`
    - a Permissions-Policy that turns off camera, microphone, location, payment, USB and topics
  - HSTS is already sent by Vercel.
  - Scripts are allowed with `'unsafe-inline'` and **no nonce**. Dev mode adds `'unsafe-eval'` and websockets for `next dev`.
  - **No `upgrade-insecure-requests`:** the first version had it, and CI caught it breaking hydration. On the http://localhost production build it rewrote every script URL to https. Vercel's HSTS already forces HTTPS, and all assets are same-origin.
  - The e2e helper `open()` records `securitypolicyviolation` events and fails the test if any fire, and one e2e test checks the headers are present.
- **Alternatives:**
  - a nonce-based strict CSP via middleware
  - `Content-Security-Policy-Report-Only` first
  - no CSP, only the simple headers
- **Why:**
  - **No nonce:** Next.js reads a nonce per request, which forces every page to render dynamically. That would break the prerendered, CDN-cached pages (#4) the site relies on for Discord spikes. With no user accounts, no user-generated HTML and no third-party scripts, the remaining XSS surface is small. The rest of the policy still blocks framing (clickjacking), plugins, foreign form posts and loading anything from other origins.
  - **Enforced, tested in CI:** report-only would need a report endpoint and someone to read it. The e2e check catches a blocked script or style before it ships, on a real production build in WebKit.
- **Tradeoffs:**
  - `'unsafe-inline'` scripts means the CSP wouldn't stop an injected inline script. React escapes everything rendered, and there's no `dangerouslySetInnerHTML` in the app.
  - Adding any third-party script later means editing the policy, which is deliberate.

## 35. Value list renders 100 rows at a time

> **Updated by #39:** the rows are now cards. The 100-at-a-time limit still stands.
>
> **Updated by #48:** an A–Z index under the cards links to every item, so the sitemap is no longer the only way to find items past 100.

*Launch readiness: Lighthouse mobile performance on /nflu was 85 (Total Blocking Time 600 ms)*

- **Decision:** the value list renders the first 100 matching rows, plus a "Show 100 more" button. Search and filters still run over every item in the browser. Changing a filter starts again from the top. The limit is `PAGE_SIZE` in `ValueList.tsx`.
- **Alternatives:**
  - a virtualized list library
  - CSS `content-visibility: auto`
  - server-side pagination
- **Why:**
  - All 720 rows (each a link, a badge and often an approx. button) meant 774 ms of style and layout plus a 485 ms long task while hydrating.
  - Rendering 100 rows removes most of that with ~15 lines of code and no new dependency.
  - Virtualization adds a library and breaks find-in-page and screen-reader list counts.
  - `content-visibility` skips painting but not React's hydration work.
  - Server pagination would add requests on every keystroke and lose the instant search (#5).
- **Tradeoffs:**
  - Scrolling the whole list takes taps.
  - Rows past 100 aren't in the initial HTML, but every item page is in the sitemap, so search engines still find them.

## 36. Local work uses a Neon dev branch; production only by explicit one-command override
- **Decision:**
  - `DATABASE_URL` in `.env` points at a Neon dev branch (a copy of production), and Vercel Preview deployments use the same branch.
  - The production string lives in `PROD_DATABASE_URL`, which no code reads. A production backup or import overrides `DATABASE_URL` for that one command, after approval (docs/OPERATIONS.md).
- **Alternatives considered:**
  - one database for everything, which is how the pre-launch usage counters got polluted by local testing
  - a `--prod` flag in each script
  - a local Docker Postgres for development
- **Why:**
  - A wrong default is what causes accidents. With dev as the default, forgetting does no harm, and touching production takes deliberate typing.
  - A Neon branch is a copy-on-write copy of real data, so local and preview behave like production. Docker would need re-seeding and drift.
  - A per-script flag means each new script has to remember to add it.
- **Tradeoffs:**
  - The dev branch drifts from production until it is reset from the parent in Neon.
  - The override line is easy to mistype. The importer prints the host it connects to, so check it.

## 37. The homepage is the paste checker
*Launch redesign. Supersedes the hub part of #13.*

- **Decision:**
  - `wflcheck.com` shows the paste box straight away. Checker, Calculator and Values are tabs under the header on every page.
  - `/nflu/check` renders the same component and has a canonical tag pointing at `/`.
  - The big green login banner is now one lock line under the paste box. The safety page is unchanged and linked in the header.
- **Alternatives:**
  - keep the hub with one card per game
  - redirect `/nflu/check` to `/`
- **Why:**
  - With one game, the hub was a page whose only job was to be tapped through. Visitors arrive from Discord with a trade in hand.
  - Canonical instead of a redirect: links already posted keep working, search engines index one page, and when game #2 arrives `/nflu/check` is already the right address again.
- **Tradeoffs:**
  - The homepage uses the first game in the database. A second game needs a way to choose, which is a product decision for then, not now.

## 38. Visual identity: one dark theme, colour only where it means something
*Launch redesign*

- **Decision:**
  - Dark navy only, no light mode. Bright colour is kept for rarity, verdicts and the main button.
  - All colours are CSS tokens in `globals.css`. `src/lib/theme.ts` holds the same values for the OG images, and `theme.test.ts` fails if the two differ or if any text drops below WCAG AA contrast.
  - Oswald (bold, condensed) for headings, item names and labels, through `next/font`. Body text stays on the phone's system font.
  - Inspired by the game's trade screen, but no logos or game art.
- **Alternatives:**
  - keep light and dark modes
  - Bebas Neue
  - a web font for body text too
  - a component library
- **Why:**
  - Two themes means designing and contrast-checking every rarity colour twice. Players know the game's dark screens.
  - Bebas Neue has no lowercase letters, which makes long item names harder to read. Oswald has the same look with lowercase and several weights in one file.
  - `next/font` downloads the font at build time and serves it from our own domain, so the CSP stays `font-src 'self'` and no visitor's browser contacts Google.
  - A contrast test catches a bad colour in CI, before anyone has to notice it on a phone.
- **Tradeoffs:**
  - No light mode for people who prefer it.
  - The OG images can't use the web font file (Satori needs a static TTF), so `assets/Oswald-Bold.ttf` is a second copy of the font, with its licence next to it.
  - Token values exist in two files. The test keeps them equal.

## 39. One ItemCard component everywhere; value list as an inventory grid
*Launch redesign*

- **Decision:**
  - `ItemCard` draws an item in the checker, calculator, value list, homepage rows and item page. The frame, glow and label colour come from a `data-rarity` attribute. Slots hold the parts that differ (remove button, quantity, correction dropdown).
  - The value list is a two-column grid with 8 rarity chips and a RAP / A–Z sort. Search, category and price range are kept.
  - Category, demand, exist count and community price moved off the list and onto the item page.
- **Alternatives:**
  - a separate card for each page
  - a sideways-scrolling chip row
  - multi-select rarities
- **Why:**
  - One component means a rarity looks the same everywhere, and a fix lands everywhere.
  - Eight chips fit a 4×2 grid at 375px, so every rarity is visible without discovering a hidden scroll.
  - The list data sent to the browser lost three fields per item that only the old rows used.
- **Tradeoffs:**
  - Fewer details per item in the list.
  - A–Z overrides match quality while searching. That's what the button says it does.
  - In the sideways card rows "approx." is plain text, not the button from #27: a scrolling row would cut the note off. The item page one tap away explains it.

## 40. Verdict reveal: CSS only, and the page scrolls to the answer
*Launch redesign. Supersedes the layout part of #23.*

- **Decision:**
  - A huge W, F or L tile pops in over 380 ms, with 18 confetti pieces on a W only. Both are plain CSS animations.
  - The verdict sits above the item rows, and each check scrolls to it.
  - With "reduce motion" on there is no animation, no confetti and no smooth scrolling. An e2e test checks this.
- **Alternatives:**
  - a confetti library (canvas)
  - leaving the verdict below the rows
- **Why:**
  - The answer is what people came for. Below the rows it was often two screens down.
  - 18 `<span>`s and one keyframe rule do the job with no dependency and no JavaScript per frame.
  - Confetti directions are fixed, not random, so the server and browser render the same HTML on share pages.
- **Tradeoffs:**
  - The animation replays only when the letter changes, so checking a second winning trade doesn't celebrate again.

## 41. "Most checked today": anonymous per-item counters
*Launch redesign. Extends #10 and #24.*

- **Decision:**
  - A paste check also sends the slugs of the items it matched. `item_usage_counts` holds one number per item per UTC hour.
  - The homepage shows the top 8 of the last 24 hours, refreshed every 15 minutes. An item needs 5 checks, and the section stays hidden with fewer than 4 such items.
  - Example trades never count. Each item counts once per visit.
  - The privacy page explains the tally.
- **Alternatives:**
  - daily buckets, like `usage_counts`
  - Vercel Analytics page views
  - a hand-picked "popular" list
- **Why:**
  - Midnight UTC is early evening in the US. With daily buckets the list would empty just as players come online. Hours allow a rolling 24 hours.
  - Everyone taps the examples, so counting them would fill the list with our own samples.
  - Only real item slugs can be stored, so pasted text and usernames can't get in, and nothing links items to each other or to a person.
  - Rows are written in id order, so two simultaneous checks of the same items can't deadlock.
- **Tradeoffs:**
  - These counts are public now, so someone could push an item up the list. The rate limit slows that, only real items can appear, and the list never affects values or verdicts.
  - The table grows by at most 720 rows an hour. Old rows can be deleted at any time.
  - It needs a migration on production **before** the code is deployed, or the build fails (the old site stays up).

## 42. Share images in the new look, plus one for the homepage
*Launch redesign. Restyles the card from #22 and #25.*

- **Decision:** the trade card uses the dark theme, item cards with rarity frames and a larger W/F/L tile. Every other page now shares a card with giant W, F and L tiles.
- **Alternatives:** a static PNG for the homepage.
- **Why:** the homepage is now the link people will post, and it had no preview image. Drawing it from the same tokens and tile means it can't drift from the site.
- **Tradeoffs:** the homepage image is rendered by a function and cached by the CDN for a day, instead of being a static file.

## 43. Item pages lead into the calculator: `/nflu/calc?give=<item>`
*Launch redesign, after review*

- **Decision:**
  - Every item page has a "Check a trade with <item>" button that opens the calculator with the item on the give side.
  - The item is a query parameter, read in the browser with `useSearchParams` inside `<Suspense>`. An unknown item gives an empty calculator.
  - The paste box placeholder is an instruction, not a sample trade, and a test keeps it that way. The value list intro is one line.
- **Alternatives:**
  - a path such as `/nflu/calc/moon`
  - reading `searchParams` in the server page
  - reusing the share URL
- **Why:**
  - Item pages are where search visitors land, and they had no next step.
  - Reading `searchParams` on the server would make `/calc` render on every visit. In the browser, it stays one cached page (#4).
  - A path per item would add 720 near-identical pages to the build. A share URL needs both sides filled.
- **Tradeoffs:**
  - Opening such a link directly shows an empty calculator for a moment, until the JavaScript has loaded. From the item page button it's immediate.

## 44. No verdict panel until both sides have an item
*Launch redesign, after review*

- **Decision:** while one side is empty, the calculator and checker show a small dashed hint ("Add what you get ↑ to see W, F or L"). An empty side's total is "—". The full "No verdict yet" panel appears only when both sides have items but one side has no priced item.
- **Alternatives:** always show the panel, with "?" and "C$ 0".
- **Why:** the button on item pages (#43) lands people on a half-filled calculator. A huge "?" there looks like an error, and "C$ 0" says something untrue: nothing has been added yet, which isn't the same as worthless (#17).
- **Tradeoffs:** the page grows when the second item is added.

## 45. `/admin/stats` and "N trades checked"
*Launch checklist*

- **Decision:** the stats page asks for the admin token on each load and reads live. "Trades checked" is `calculator_use + paste_check + discord_wfl`, days are UTC, and "7 days" includes today. The homepage line is cached for 15 minutes and hidden until the total passes 500.
- **Why / tradeoff:** no login session to build or steal, at the cost of retyping the token. A paste check now counts only with items on both sides, and the same text once per visit. The total is still a tally of uses, not of different trades, and includes taps on the examples.
- **Accepted risk:** the usage route is open to anyone (#10), so a script could raise the public number by up to 20 a minute per address. Compare it with Vercel Analytics before quoting it.

## 46. Discord bot as an HTTP endpoint, not a bot process
*Launch checklist*

- **Decision:** Discord posts each slash command to `/api/discord/interactions`, checked with Node's built-in Ed25519. It reuses the site's parser, verdict and search, and answers in the same response. Rejected: a discord.js gateway bot (needs an always-on server) and a signature library (one `verify` call does it).
- **Replies:** a verdict is public; questions and errors are visible only to the sender. The public reply counts unrecognised words but never repeats them, so nobody can make the bot say something.
- **Counting:** `/wfl` and `/value` are their own events in `usage_counts`, written after the reply is sent, and the public usage route refuses them. Only commands that got an answer count, not follow-up questions or errors.
- **3-second limit:** the catalog comes from a `"use cache: remote"` entry shared by all instances, and the parser looks each word up once instead of scoring every item for every phrase (a 500-character post took 6 to 12 seconds before). If the first call after the cache expires still times out, switch to a deferred reply.
- **More than 10 of one item:** the bot refuses instead of guessing, because it has no stepper to correct the count.
- **Tests:** the fixtures use the example payload from Discord's docs (no live bot existed to record from), signed with a test key, plus an official RFC 8032 vector.

## 47. "How values are set" lives at `/how-values-work`
*Launch checklist*

- **Decision:** one page for the whole site, with its counts and dates read from the catalog, so it can't go stale after an import. A per-game page can come with a second game.

## 48. Search visibility: plain words, one job per page, real links
*Launch checklist. Keeps the brand and trademark rules of #13.*

- **Decision:**
  - Titles, descriptions and headings live in `src/lib/seo.ts` and use the game's full name. Each page answers one question: `/` is a trade good, `/nflu` what are items worth, `/nflu/calc` add it up myself, `/nflu/how-to-trade` how does trading work.
  - The homepage explains itself in a short section below the tool. "Football Universe" is mentioned once, there.
  - Item pages open with one sentence built from the item's own price, type and date, and link to items within the 10% fair band and to the next four of the same type.
  - `/nflu` ends with an A–Z index: every item is a plain `<a>` inside a `<details>` per letter.
  - Structured data is WebSite and WebApplication on the homepage, and a BreadcrumbList wherever a breadcrumb is visible. No ratings, because there are none.
  - `/privacy` and `/nflu/calc` joined the sitemap, and `/safety` and `/privacy` got canonical links.
- **Alternatives:**
  - a landing page per search phrase ("nflu values", "nflu w or l")
  - a page per item type or per letter
  - raising the 100-card limit, or numbered pages of cards
- **Why:**
  - Pages made only for a search phrase are what Google calls doorway pages, and they would compete with the real ones. Google already matches "nflu" and misspellings to good pages.
  - "Next four of the same type, A to Z, wrapping round" links every item from another item. "The four best" would leave most items without a link. A test checks this on the real catalog.
  - The index uses `<a>`, not `next/link`: 720 prefetching client links would undo #35. Lighthouse mobile on `/nflu`, local production build: 99, with 120 ms blocking time.
  - One component draws the visible breadcrumb and its structured data, so they can't disagree.
- **Tradeoffs:**
  - `/nflu` HTML grew from 26 KB to 57 KB compressed.
  - The "NFLU / Football Universe" sentence is written for this game. A second game needs its own.
  - Better pages don't guarantee a ranking. Search Console will show whether it worked.

## 49. Search ignores misplaced spaces and knows three word pairs
*Launch checklist. Extends #8 and #26.*

- **Decision:**
  - A query also matches with its spaces removed, from the start of any word: "olympuswings", "neck beard", "pb&j". It ranks like a word-prefix match.
  - Three pairs count as the same word: grey/gray, Christmas/xmas, Valkyrie/valk. "And" is optional ("blue and red viper"). A final "-ie" or "-ey" equals "-y" ("griddie").
  - The paste checker shares the word pairs and endings, but not the space rule.
- **Alternatives:**
  - an alias per misspelling in the catalog
  - allowing two typos in shorter words
  - Fuse.js
- **Why:**
  - Joined and split words were the biggest gap: 15 of the 88 searches I tried found nothing only because of a space. One rule fixes them for all 720 items, where aliases would need a row each and a production import.
  - More typos per word would also match wrong items ("gold" for "good"), and the checker would show them.
  - A word pair is for words in many items. A nickname for one item stays an alias, because an alias can only point to one item (#29).
- **Tradeoffs:**
  - The word pairs are a hand-kept list in code. Move them into the game config when a second game needs its own.
  - Joined words in the paste checker still show as "Not matched", with the item search one tap away.
