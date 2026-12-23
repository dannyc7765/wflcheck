# Plan: NFLU Trade Values — MVP plan

## Context
NFL Universe Football (NFLU) players trade cosmetics, and everyone quotes values from memory. A shared numeric scale exists ("Moon 12", "Hang 15+"), but there's no website for it. We're building a free, trust-first value site: a value list, a W/F/L calculator, a paste-a-trade checker, and anonymous trade reports that feed a valuation engine. It's for real users and for interviews, so every choice below comes with a one-line reason.

What you've decided so far: you'll hand-build the seed list, the stack is TypeScript + Next.js, you'll buy a custom domain, and you'll contact the Discord mods at launch.

**Status (Dec 20, 2026):** milestone 1 is live at https://wflcheck.com. The 512-item catalog built from in-game screenshots is live (imported Dec 20, 2026), replacing the 5 sample items. "Griddy" and "Invisible Sturdy" stay as unpriced items until their in-game cards are found. **Values are now RAP**, the game's own average auction sale in coins. Community values were too thin to launch on (9 items, one seller); see docs/DECISIONS.md #18. Delivery is split into two releases (see §8): the public launch comes after the calculator and the paste checker, and trade reports plus the valuation engine follow as release 2. **Dec 20, 2026: the calculator (`/nflu/calc`), the paste checker (`/nflu/check`) and share links with preview cards (`/nflu/t/…`) are live**, with usage counters and a rate limit; what's left before going public is the launch checklist in §8. The reasons for each technical choice are in [docs/DECISIONS.md](docs/DECISIONS.md).

---

## 1. Open questions (not blocking: I'll use the default in brackets unless you say otherwise)
1. **Variants:** are color or shiny variants separate items ("Grey Evil Beanie" vs "Red Evil Beanie")? [Yes, each variant is its own item with its own aliases.]
2. **What "+" means in a quote:** "Hang 15+" means "15 or a bit more"? [We store 15 and ignore the "+".]
3. **Demand scale:** [1–5, set by you. It isn't computed from data in the MVP.] Hidden when unknown.
4. **Robux:** are item-for-Robux trades allowed in the server? [Treat Robux like USD: not supported, and the parser shows a notice.]
5. **The existing value source:** keep looking for whoever started "Moon 12". If it's a person's list, credit them or collaborate with them rather than copy it (see Risks).
6. **Domain name:** ✅ decided: **WFLCheck** at **wflcheck.com**. The name is game-agnostic, so the homepage is a hub for all games (see docs/DECISIONS.md #13).

## 2. Final MVP scope
**In:**
1. **Value list** (`/nflu`): search over names and aliases, filters by category and value range (typed like players write it: "500k", "2m").
   - **Each item shows:**
     - its **RAP** in coins, with an "approx." marker when the price is low-confidence
     - a **rarity badge**: Diamond, Amethyst, Ruby, Gold, Silver, Bronze, plus **Custom** as its own badge (not ranked)
     - "Community asking price (limited data)" only where one exists
     - the exist count **only when confirmed**
   - Items with no recorded sales are listed as "No price data yet".
   - *(Release 2)* a Seeded / Blended / Trade-based badge once trade data exists.
   **Item pages** (`/nflu/items/[slug]`): server-rendered with ISR (pages are pre-built and refreshed on a timer), titled "[Item] value – NFL Universe Football", plus a `sitemap.xml`.
2. **Calculator** (`/nflu/calc`): two sides, item picker, totals, a W/F/L verdict, and a plain explanation.
3. **Paste checker** (`/nflu/check`): paste text, see parsed chips you can correct, and get a verdict.
4. **Shareable verdicts:** every verdict from the calculator or the checker gets a link (item slugs only, nothing personal) with a generated preview image, so pasting it in Discord shows both sides and the W/F/L badge. See §6b.
5. **Anonymous trade report** *(release 2)*: submit from the calculator or the checker ("I completed this trade").
6. **Safety page, plus a privacy and methodology page.** The methodology page explains how values are computed, because transparency builds trust.
7. **Hidden admin** (`/admin`, behind one token):
   - CSV import for games, items, aliases and seed values
   - a review queue *(release 2)*
   - a "recompute now" button *(release 2)*
8. **Site-wide:** a "We never ask for your Roblox login. No account needed." banner on the landing page, and the "Fan-made. Not affiliated with Roblox, Voldex, or the NFL." footer.

**Cut, to add later if needed:**
- User accounts and profiles, wishlists, inventories
- Value history charts and "going up" trend arrows
- Item images (asset collection and copyright effort; we show a category icon instead)
- Demand computed from report frequency (demand stays hand-set)
- Auto-learning aliases from user corrections (corrections only apply to that one check)
- A trade-ad or "LF" board, a Discord bot, a public API, price alerts
- Second-game data (the architecture supports it, but no Steal a Brainrot content yet)
- Iterative multi-pass solver for values (see §5; a single pass is enough to start)
- A dark-mode toggle (we follow the system setting) and i18n

## 3. Stack (one-line tradeoff each)
| Choice | Why | Tradeoff |
|---|---|---|
| **Next.js (App Router) + TypeScript** | One language end to end; ISR plus CDN caching is built in on Vercel | Framework magic (caching rules) you must understand to defend |
| **Vercel Hobby** | Free, git-push deploys, global CDN | Non-commercial only (no ads); Cron runs at most once a day; the site pauses if you exceed limits |
| **Neon Postgres (free)** | Real SQL with relations, serverless driver, branch DBs for previews | Free compute sleeps when idle (cold start of about 0.5s); fine because reads are cached |
| **Drizzle ORM** | Typed schema-as-code and migrations, thin over SQL | Another tool to learn vs raw SQL; picked for type safety on the data model |
| **Tailwind CSS** | Fast mobile-first styling, tiny CSS output | Class-heavy markup |
| **Vitest** | Fast TS-native unit tests for the parser and engine | None worth noting |
| **Zod** | Validates CSV rows, API input and game config at runtime | Small extra dependency |
| **Cloudflare Turnstile** (on report submit only) | Free, invisible bot check, no tracking cookies | Adds one third-party script on that one action |
| **Vercel Web Analytics** (page views only) | Cookieless, no personal data, so it's COPPA-friendly | 50k events/month on Hobby; custom events need Pro |
| **Own usage counters** (`usage_counts` table) | Counts calculator uses, paste checks and shares per day, since custom events aren't on Hobby; stores no per-person data | Anyone could inflate them; fine for private stats |
| **In-house fuzzy matcher** (no Fuse.js) | Only a few hundred items; about 100 lines, fully testable, and a strong interview story | You maintain it yourself |
| **No Redis** | Report rate limits (release 2) live in a Postgres table, since report volume is low; the usage counters use a per-instance in-memory limit (DECISIONS.md #24) | Slower than Redis, but irrelevant at this scale |

## 4. Data model and architecture (plain language)

**Tables:**
- **games**
  - columns: `id, slug ("nflu"), name, config (JSON)`
  - config holds: categories, value unit label, fair-band %, decay half-life, lingo stop-words, safety-page links
  - Adding Steal a Brainrot = one new games row plus a CSV import. No code changes.
- **items**: `id, game_id, slug, name, category, exist_count (nullable; confirmed counts only), demand (1–5, nullable), active`
  - plus catalog fields (DECISIONS.md #19): `rarity, item_type, creator, community_value, community_range, community_sources, event, obtainable_until, flags`
- **item_aliases**
  - columns: `item_id, game_id, alias (normalized)`
  - unique on `(game_id, alias)`, so one alias can never point to two items
- **seed_values**: `item_id, value, approx, observed_at, set_at, note`.
  - The value is **RAP in coins**.
  - The table is append-only; the newest row is the current price, so you keep an audit trail and a price history.
  - Items with no recorded sales have no row (unknown, never 0).
- **trade_reports**: `id, game_id, created_at, fingerprint (hashed), status (accepted | pending_review | rejected), flags (JSON)`
  - We never store the raw pasted text, because it can contain Roblox usernames, which are personal data.
- **trade_report_items**: `report_id, side (give | get), item_id, qty`
- **computed_values**: `item_id, value, trade_value, confidence, n_reports, n_sources, label, computed_at`. This is what the site displays.
- **rate_limits**: `fingerprint, bucket (e.g. "report:2026-12-18"), count`
- **usage_counts**: `game_id, event (calculator_use | paste_check | share | discord_wfl | discord_value), day, count`. One row per game, event and UTC day; nothing about the visitor. *(Built before M2.)*

**Relationships:**
- A game has many items.
- An item has many aliases, a history of seed values, and one computed value.
- A report has many report-items on two sides.
- The valuation engine reads seed values and reports, and writes computed values.

**Read path (99% of traffic, never hits the DB live):**
- Pages are pre-rendered with ISR (revalidate every 10 min). After the cron job or an admin import we call `revalidatePath`, so new values show up right away.
- `/api/nflu/items.json` holds the whole item list with aliases and values, about 30–60 KB gzipped. It's CDN-cached with `s-maxage` + `stale-while-revalidate`.
- The browser loads that one file, then runs search, the calculator and the paste parser entirely on the client: instant on phones, zero server cost.
- A 10k-visitor spike becomes 10k CDN hits plus a handful of regenerations.

**Write path:**
- `POST /api/nflu/usage` with `{"event": "calculator_use"}` adds 1 to today's counter (an atomic upsert; allowlisted event names only). The browser sends it with `navigator.sendBeacon`, so it never slows the UI.
- *(Release 2)* `POST /api/nflu/reports` goes through Turnstile, then rate limiting, then Zod validation (known item IDs, qty 1–10, at most 8 items per side), then abuse checks, then an insert.

**Recompute:**
- A daily Vercel Cron calls `/api/cron/recompute` (protected by `CRON_SECRET`), which runs the engine for each game, then calls `revalidatePath`.
- The admin can also trigger it.
- Why daily rather than on every report: it fits the Hobby cron limit, keeps values stable, gives you a review window before manipulation goes live, and needs no queue infrastructure.

**Planned layout:**
- `src/lib/valuation/` holds the pure engine.
- `src/lib/parser/` holds the pure parser, shared by client and tests.
- `src/lib/verdict.ts` holds the verdict logic.
- `src/app/[game]/...` holds the routes.
- `src/db/schema.ts` holds the database schema.
- `.env.example` lists `DATABASE_URL, ADMIN_TOKEN, CRON_SECRET, FINGERPRINT_SECRET, TURNSTILE_SECRET_KEY, NEXT_PUBLIC_TURNSTILE_SITE_KEY`.

## 5. Valuation algorithm (whiteboard version)
**Core idea:** a completed trade is roughly fair. If someone gave Moon + Griddy and got Hang, then Moon ≈ Hang − Griddy. Each report gives an "implied value" for each item in it, and we combine many implied values robustly.

Run once a day for each item X, using **yesterday's published values** for all other items. Fixed inputs keep it one pass, stable and deterministic.
1. **Collect** accepted reports containing X from the last 90 days.
2. **Sanity-check each report:**
   - compute `ratio = get_total / give_total` at current values
   - if ratio is outside [1/3, 3], skip the report as a troll or typo (it's flagged, not deleted)
3. **Implied value:** `implied_X = (other_side_total − rest_of_X's_side) / qty_X`. Discard results ≤ 0.
4. **Weight:** `w = decay × share`, where:
   - `decay = 0.5^(age_days / 14)`, a 14-day half-life, so a 2-week-old trade counts half
   - `share = X's value / X's side total`, so a report where X is a tiny add-on says little about X
5. **One vote per source:**
   - group by fingerprint and take each source's weighted median
   - cap each source's total weight at 1, so 50 reports from one person count like 1
6. **Robust center:**
   - compute the weighted median M of the per-source values; the median ignores extremes, while a mean gets dragged
   - compute `MAD = median(|v − M|)`
   - drop values beyond `M ± 3 × 1.4826 × MAD`, then recompute M; this is `trade_value`
7. **Confidence:**
   - `c = n / (n + k)`, where `n` = sum of source weights and `k = 5` (in game config)
   - c = 0 until at least **3 distinct sources** exist
   - so 5 good sources give c = 0.5, and 20 give 0.8
8. **Blend with the seed (shrinkage):** `value = c × trade_value + (1 − c) × seed`.
   - With no data, it's your seed; as data grows, it slides smoothly to market.
   - This is the same idea as Bayesian averaging (as with IMDb ratings).
9. **Damping:** the published value can change at most ±25% per day from yesterday, so a bad batch can't crash an item overnight.
10. **Label:** c < 0.2 is "Seeded", 0.2–0.7 is "Blended", > 0.7 is "Trade-based". The badge says "based on N trades from M sources, last 90 days".

**Verdict (W/F/L)** *(changed for launch, DECISIONS.md #18)*:
- **Values are RAP** (the game's average auction sale in coins). Community asking prices are shown where they exist, but they are never used in the verdict.
- Items with **no price data are left out of both totals**, and the verdict warns: "X items have no price data yet and aren't counted: …".
  - If one side has nothing priced, there is no verdict.
- `diff = (get − give) / give`
- Fair if the bigger side is at most 10% above the smaller one (`FAIR_BAND`, DECISIONS.md #20); otherwise Win for whoever gets more, Loss for the other side
- The explanation reads like "You give C$ 7.08M, you get C$ 6.49M (−9%): within the 10% fair band", plus "N prices are approximate" when any are.
- Implemented and tested in `src/lib/verdict.ts`, ahead of the M2 UI.
- In release 2, RAP is the "seed" that trade data blends into (steps 7–8 above). Trade reports are how community values get built.
- Rejected or pending reports never touch the math; rejecting a batch and recomputing **is** the rollback.

## 6. Paste-checker parser (pure function: `parse(text, itemIndex, gameConfig)`)
1. **Normalize:**
   - lowercase; map "&" and "and" to "+"
   - strip emojis and decorative punctuation, but keep `+`, digits and `/` inside "t/s"
   - collapse whitespace
2. **Detect real money:** if `$`, "usd", "paypal" or "robux" appears, show "Real-money trading isn't supported" and still parse the item names.
3. **Split into sides with markers from the game config:**
   - GIVE markers: `trading, t/s, ts, offering, giving, my`
   - GET markers: `lf, for, 4, want, wanting, looking for, ->, =>`
   - Text before the first marker defaults to GIVE. "lf X" alone gives only a GET side, and the UI asks for the other side.
4. **Chunk** each side on `+ , / newline`.
5. **Clean each chunk:**
   - quantity: a leading number or `2x`/`x2` becomes qty (capped at 10)
   - a *trailing* bare number or `12+` is a value quote, not a quantity ("Moon 12"), so strip it
   - parenthesized notes like "(going up)" are stripped
   - lingo stop-words (`adds, add, dg, upg, bigs, w, l, wfl, nfs, ofs`) are stripped; "adds" becomes an "unspecified adds" flag in the explanation
6. **Match each chunk against the alias index** (names + aliases, normalized):
   - a. **Exact alias hit.**
   - b. **Greedy longest match over token windows**, so "grey evil void spark" with no separator still splits into two items.
   - c. **Fuzzy:**
     - score = the best of token-prefix match ("olymp" → "olympus") and normalized Damerau-Levenshtein similarity (an edit distance that counts swapped letters as one edit)
     - a category word in the chunk ("wings") restricts candidates to that category
     - score ≥ 0.85 auto-matches; 0.65–0.85 shows "Did you mean…?" with the top 3; below that the chunk is shown red as unmatched
   - d. **Ambiguous phrases always ask.** If a phrase matches several items about equally ("zeus thunder" fits three Zeus items, "black messy" fits Black Messy Wavy and Messy Style In Black), never pick one. Show the candidates and let the user choose.
     - Catalog merges marked `merge_unsure` stay as aliases, but their chips show the matched item so the user can correct it.
7. **Output:** `[{ raw, side, qty, item | null, score, alternatives[] }]`. The UI shows chips; tapping a chip opens a picker to correct it; the verdict updates live.
- **Tests** (Vitest table tests) use the real examples from the channel: "olymp wings", "Pbnj", "scsne", "Moon 12", "2x griddy + hang for olymp wings", "lf an emote <9" (yields no items and a GET-only note), mixed separators, and the money notice.

## 6b. Shareable verdict links and preview cards
- **URL:** `/nflu/t/<give>/<get>`, where each side is item slugs joined by `+`, and a repeated slug means quantity. Example: `/nflu/t/griddy+griddy+moon/hang`.
  - Only known item slugs, at most 8 per side. No usernames, no pasted text, nothing stored per share, so nothing personal can leak through a link.
  - Each side is sorted, and a non-canonical URL redirects to the canonical one, so one trade has one URL (better cache hits).
  - Unknown slugs or too many items return a 404.
- **Page:** server-rendered from the cached item list. Shows both sides, totals, the verdict and its explanation, "Values as of <date>", and buttons for "Open in calculator" and "Check your own trade".
- **Preview image:** `opengraph-image.tsx` in the same route uses `ImageResponse` from `next/og` to draw a 1200×630 card with both sides (item names and values), the totals, a large W / F / L badge, and the site name. Page metadata sets `og:title` (for example "Win: Moon + Griddy for Hang") and `twitter:card = summary_large_image`, so Discord shows a large card.
  - Cached like everything else (tagged by game), so an import refreshes the cards.
  - Discord caches the preview per URL, so an old link may show the old verdict. The page itself always shows current values.
- **Share button:** on phones it uses the Web Share API (`navigator.share`), elsewhere it copies to the clipboard. Each press counts one `share` event.
- **The paste checker** shares only the matched items, never the raw text.
- **Tests:** URL encode/decode round-trip, canonical ordering, quantity via repeats, rejection of unknown slugs and more than 8 per side, and the verdict text on the card.

## 7. Abuse cases
**Fingerprint:**
- `HMAC-SHA256(FINGERPRINT_SECRET, ip + user-agent + month)`. We never store the raw IP or UA.
- It's nulled on reports after 90 days, and rate-limit rows are deleted after 2 days.
- It's used only for abuse prevention, which is COPPA's "support for internal operations" case. Say so on the privacy page.

| Abuse | Handling |
|---|---|
| Bot spam of reports | Turnstile on submit, plus 10 reports/day per fingerprint, plus a global per-minute circuit breaker (admin is alerted, and reports go to pending) |
| One person pumping an item they own | One vote per source (step 5), 3-source minimum, ±25% daily damping, seed blending |
| Coordinated group pump | Anomaly rules move reports to `pending_review` (see the list below); the review queue shows the item, the reports and the projected value change |
| Trolls and absurd trades | Ratio sanity check (step 2) and the MAD outlier filter; repeat offenders' fingerprints are auto-set to pending |
| Duplicate submissions | Same fingerprint + same item set within 24h is rejected |
| Malformed or crafted input | Zod schema, known item IDs only, qty and side caps, parameterized queries (Drizzle), React escaping |
| Admin brute force | Long random `ADMIN_TOKEN`, constant-time compare, rate-limited; admin pages never indexed |
| Fake clone of *your* site (cookie logger) | The safety page states your one official domain; ask mods to pin it; never link to a login anywhere |
| Traffic or cost spike | CDN-served reads; Hobby can't bill overages (worst case the site pauses), and the static JSON keeps function calls rare |
| Value disputes or harassment | Public methodology page and a seeded-vs-trade label; "report a wrong value" goes to a GitHub/Discord link, not a form that stores data |

**Anomaly rules that send a report to review:**
- the item's report volume is more than 3× its 14-day baseline
- the projected value change is above 25%
- more than 50% of the item's recent reports come from new fingerprints that report only that item

## 8. Milestones and releases (each milestone ends deployed)

### Release 1: public launch
1. **M1 — Live value list. ✅ Done (Dec 19, 2026).**
   - Next.js scaffold, Tailwind, Neon + Drizzle schema, `.env.example`
   - admin CSV import, value list (search with typo tolerance, filters), cached item pages, sitemap
   - landing banner, footer, safety and privacy pages
   - Vercel deploy, analytics
   - Tests: normalization, CSV import, search
   - Also built afterwards: anonymous usage counters (`usage_counts` + `POST /api/[game]/usage`), ready for M2 and M3 to call
2. **M2 — Calculator + shareable links. ✅ Done (Dec 20, 2026).**
   - verdict logic (tested) and the two-sided picker UI
   - share links and Open Graph preview cards (§6b)
   - counts `calculator_use` (once per session, when a verdict is first shown) and `share`
3. **M3 — Paste checker. ✅ Done (Dec 20, 2026).**
   - parser (heavily tested), correction chips, verdict
   - sharing from the checker
   - counts `paste_check`
4. **Launch checklist, then go public.**
   - ✅ custom domain connected, `NEXT_PUBLIC_SITE_URL` set
   - ✅ the catalog imported (720 items, RAP from in-game screenshots)
   - ☐ the 91 flagged entries reviewed against the game (list: `data/nflu-catalog-report.md`)
   - ✅ a short "How values are set" page (`/how-values-work`): RAP is the game's average auction sale, "approx." marks low-confidence prices, and community values come from trade reports in release 2
   - ✅ search-friendly titles, a trading guide (`/nflu/how-to-trade`), an A–Z item index and structured data (DECISIONS.md #48, #49)
   - ✅ also added: `/admin/stats`, a "trades checked" line on the homepage, and a Discord bot endpoint
   - ☐ the Discord bot connected (steps: `docs/BOT.md`)
   - ☐ test a share link in a private Discord server: the card shows both sides and the verdict
   - ✅ Lighthouse mobile ≥ 90; load test (check for `x-vercel-cache: HIT`): scores in the README
   - ☐ **then contact the mods and launch.**

### Release 2: trade data (right after launch)
5. **M4 — Trade reports.** Report API, Turnstile, fingerprint, rate limits, dedupe, the admin review queue, and a "Report this trade" button in the calculator and the checker. Reports are stored but don't change values yet. The privacy page is updated **before** this goes live.
6. **M5 — Valuation engine.** The engine (tested), daily cron, Seeded / Blended / Trade-based labels, damping, anomaly flags, and the full methodology page.
7. **Community estimates** (DECISIONS.md #32, accepted and deferred). This is a labeled coin range for Olympus Wings, Smith Knicks, Flow State, Griddy, PBNJ and OG Valk, built from comparable trades in the M4 reports. Each needs 2+ different posters within 30 days, and a seller's claims about their own item never count. It lives in its own `community_estimates` table and shows as a separate badge plus an "Including community estimates" box with the ranges only. There's no lean, the verdict and share card stay RAP-only, and an estimate is retired once the item gets a real RAP.

## 9. Biggest risks
**Technical**
- **Value quality:**
  - RAP comes from one day of screenshots, so it goes stale, and 153 prices are approximate.
  - Mitigation: show "approx." honestly, re-import from fresh screenshots (`npm run catalog:build`, then `db:import --dry-run`), and let release-2 trade reports correct prices.
- **Cold start:** too few reports means values stay seeded for weeks. This is acceptable by design (blending), and the checker → "report this trade" flow is the main way reports come in.
- **Parser accuracy on new slang:** mitigated by easy correction chips plus admin alias imports; track unmatched-chunk rates.
- **Free-tier limits:**
  - Neon compute and storage, the Vercel function, analytics quotas, the daily-only cron
  - Hobby's non-commercial rule rules out ads
- **Data upkeep:** new items arrive with game updates, so the CSV import must be painless.

**Non-technical**
- **Trust:** new links look like cookie loggers, and Discord automod or mods may block the domain. Get mod buy-in *before* posting widely.
- **Trademark:**
  - keep "NFL" and "Roblox" out of the domain and logo
  - use the game name only descriptively
  - keep the disclaimer footer
- **Minors and privacy:**
  - no accounts, no raw IP storage, cookieless analytics, a short privacy page
  - the hashed fingerprint is the one gray area, so keep it minimal and documented (this isn't legal advice)
- **Community conflict:** if an existing value list or source exists, copying it causes drama. Find it, then credit or partner.
- **Your time:** a solo project after you're hired. Daily cron plus admin import keeps maintenance to minutes a week.

## Verification
- `npm test`: Vitest suites for the parser (real channel examples), the valuation engine, and the verdict.
- Engine scenarios to cover:
  - outlier rejection
  - time decay
  - the one-vote-per-source cap
  - the 3-source threshold
  - seed blending
  - the ±25% damping
  - a pump attack moving the value by no more than the damping limit
- After each milestone, check the deployed preview on a phone.
- Share links: paste one into a private Discord server and confirm the preview card shows both sides and the verdict; confirm the URL contains only item slugs.
- Lighthouse mobile score ≥ 90 on the value list and item pages.
- Load test (k6 or autocannon, about 10k requests) on the value list, an item page and `items.json`: confirm CDN hits and no DB connections spike.
- Manual checks:
  - paste 10 real posts from the channel and confirm the matches
  - submit reports past the limit and confirm the 429 response
  - run the cron and confirm the badges and values update
