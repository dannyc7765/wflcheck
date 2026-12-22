# Operations

How to run, test, import data and change the schema. The project overview is in the [README](../README.md).

## Databases: dev by default, production only on purpose
- `DATABASE_URL` in `.env` always points at a **Neon dev branch** (a copy of production). Everything local (dev server, scripts, migrations) uses it, so local testing never writes to the live site. Never change it to production.
- On Vercel, `DATABASE_URL` is split by environment: Production uses the production branch, Preview uses the dev branch.
- `PROD_DATABASE_URL` in `.env` holds the production string. No code reads it. To touch production, get approval first, then override `DATABASE_URL` for that **one command only** (dotenv never overwrites a variable that is already set):

```bash
PROD=$(grep '^PROD_DATABASE_URL=' .env | cut -d= -f2-)

# 1. backup first (backups/ is gitignored)
pg_dump -Fc -f "backups/prod-$(date +%Y%m%d-%H%M).dump" "$PROD"
# 2. preview the diff (runs in a READ ONLY transaction), then import
DATABASE_URL="$PROD" npm run db:import -- nflu data/nflu-items.csv --dry-run
DATABASE_URL="$PROD" npm run db:import -- nflu data/nflu-items.csv --remove-missing
```

The importer prints the database host first: check it before reading the diff.

## Local development
```bash
npm install
cp .env.example .env        # then fill in DATABASE_URL (the Neon dev branch) and ADMIN_TOKEN
npm run db:migrate          # create tables
npm run db:setup            # create the games from data/games/*.json
npm run db:import -- nflu data/nflu-items.csv --dry-run
npm run dev                 # http://localhost:3000
npm test
```

## Testing
```bash
npm run lint
npm run typecheck
npm test                    # unit tests (Vitest)
npm run test:e2e            # end-to-end tests (Playwright, WebKit at 375px)
```

The e2e suite seeds a database from `data/`, makes a production build (`next build && next start` on port 3100) and taps through it like an iPhone user. It never runs against the live site or the production database: it reads `E2E_DATABASE_URL`, not `DATABASE_URL`, and refuses to start unless that URL points at localhost. One-time setup:

```bash
npx playwright install webkit
# a throwaway Postgres, e.g. with Docker:
docker run -d --name nflu-e2e -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=nflu_e2e postgres:18
export E2E_DATABASE_URL=postgres://postgres:postgres@localhost:5432/nflu_e2e
npm run test:e2e
```

CI (`.github/workflows/ci.yml`) does the same with a Postgres service container, and needs no secrets.

## Item CSV format
The importer reads the catalog that `npm run catalog:build` writes to `data/nflu-items.csv` (built from the transcribed inputs in `data/`; see docs/DECISIONS.md #17 and #19).
```
name,aliases,category,type,rarity,creator,rap_coins,rap_observed_at,community_value,community_range,community_sources,exist_count,event,obtainable_until,flags
Lava Scene Hair,lava scene|lava,other,hair,Ruby,Roblox,6660000,2026-12-20,21,20-22,1,,,,rap_lowres
```
- Only `name` and `category` are required; other columns may be blank, and unknown columns are ignored.
- `rap_coins` is the game's average auction sale in coins. Leave it blank when there are no recorded sales (never 0).
- `rarity` is one of Diamond, Amethyst, Ruby, Gold, Silver, Bronze, Custom.
- `flags` (separated by `|`) mark low-confidence data: `rap_lowres`, `rap_floor`, `rap_tiny` and `rap_low_for_rarity` show the price as "approx."; `exist_count_unsure` hides the exist count.
- Separate aliases with `|`.
- `category` must be one of the categories in `data/games/<game>.json`.
- The whole file is validated first. If any line is wrong, nothing is imported.
- Run the importer with `--dry-run` first: it prints the items added, updated and removed, and writes nothing.

You can import a CSV in two ways:
- the hidden `/admin` page, which refreshes the live site immediately
- `npm run db:import`: `--dry-run` to preview, `--remove-missing` to also delete items missing from the file (keeps price history). `--replace` deletes AND wipes the whole price history, for a change of value scale only (docs/DECISIONS.md #30). The live site picks up the new data on the next deploy (pages are cached).

## Changing a game's categories
1. Edit the `categories` list in `data/games/<game>.json`.
2. Run `npm run db:setup` to save the config to the database.
3. Re-import the CSV through `/admin`. The import refreshes both the items and the game config on the live site, so new category filters appear immediately.

## Usage counters
The calculator, paste checker and share button each send `POST /api/<game>/usage` with `{"event": "calculator_use" | "paste_check" | "share"}`. Each request adds 1 to a per-day counter in the `usage_counts` table. Nothing about the visitor is stored. To read the counters, open `/admin/stats` and enter the admin token, or run this in Neon's SQL editor:
```sql
select day, event, count from usage_counts order by day desc, event;
```

A paste check also names the items it matched. `item_usage_counts` holds one number per item per hour, for "Most checked today" on the homepage (docs/DECISIONS.md #41):
```sql
select i.name, sum(c.count) from item_usage_counts c join items i on i.id = c.item_id
where c.hour > now() - interval '24 hours' group by i.name order by 2 desc limit 20;
```

## How caching works (why a traffic spike is cheap)
- All public reads go through the functions in `src/db/queries.ts`, which are marked `"use cache"`.
- Their results are baked into prerendered pages and served from Vercel's CDN, so visitors almost never reach the database.
- An admin import calls `updateTag()`, so the affected pages rebuild on their next visit.

## Changing the database schema
1. Edit `src/db/schema.ts`.
2. Run `npm run db:generate`, which writes a SQL migration to `drizzle/`.
3. Run `npm run db:migrate`.
4. Commit the migration.
5. Before the code reaches production, run the migration there too, with approval (see "Databases" above): `DATABASE_URL="$PROD" npm run db:migrate`.
