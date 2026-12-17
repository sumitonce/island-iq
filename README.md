# Island IQ

Fortnite Creative analytics powered by Epic's public Fortnite Data API. No API keys are required.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The app deploys on Vercel using the Next.js framework preset. Run `npm run build` for a production build.

## Data and calculations

- Epic exposes public, discoverable islands and up to seven days of engagement data. Reported nulls are represented as missing values. The app does not store a historical archive.
- The ecosystem view plots both client and match peaks. Island detail exposes all published engagement fields, with CSV export and interval controls. Charts and daily comparisons use completed UTC intervals.
- The island catalogue is cursor-paginated. Code lookup opens any discoverable island. Text search filters batches of 200 releases, or 24 ranks when a genre is selected. Featured islands are included in the first catalogue search page.
- Trend radar compares the latest genre leaderboard snapshot with the same hour 24 hours prior. Rank movement is measured within the top 60 at both snapshots. Entrants and exits cross between the top 18 and outside the top 60.
- The success score is a rank percentile within the island's selected Epic genre. The top rank scores 100 and the bottom rank scores 0. Genre peers are leading islands in the same genre.
- Island art comes from each public Fortnite listing. The watchlist is stored in the browser.
- The overview starts with a bundled, timestamped Epic snapshot while it fetches fresh data. Regenerate it with `npm run snapshot`.

[Fortnite Data API](https://api.fortnite.com/ecosystem/v1/docs)

## Market intelligence

The existing dashboard links to Rising Games, category research, release tracking, comparisons, opportunity scores, thumbnail research, watch targets, and reports. Live mode reads a bounded sample of recent Epic catalogue pages and selected official genre leaders. Open older release pages to scan beyond the first batch. Public Fortnite island listings provide original publication, latest published update, CCU, descriptions and artwork when exposed. Epic’s official metrics API provides day/hour/10-minute buckets, day-level retention and seven days of API history. The request client applies bounded concurrency, pacing, caching and retry on HTTP 429 and transient errors. Epic’s OpenAPI spec does not publish a numeric quota.

Rising Games uses verified publication within the last seven days. Daily growth compares consecutive completed UTC daily peaks. Momentum prefers comparable recent hourly peak observations. Percentage growth contributes to the score alongside absolute gains and player volume. Missing score components are excluded and remaining weights are normalized.

### Connect Supabase

1. Link a Supabase project to the Vercel project and apply [the database migration](supabase/migrations/202612170001_intelligence.sql).
2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`), and `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) in Vercel. Configure the production URL and `/intelligence/settings` in Supabase Auth redirect settings.
3. Set a random `CRON_SECRET` in Vercel. The configured schedule runs at 05:15 UTC daily. Optionally set `IQ_ADMIN_USER_IDS` to the comma-separated Supabase IDs allowed to view collection logs, and `IQ_COLLECTION_BATCH` to change the rotating catalogue batch size (1–30).
4. Redeploy. From an authorized server environment, call `GET /api/intelligence/collect` with `Authorization: Bearer <CRON_SECRET>` for the first ingest. Review Settings → Collection status.

The archive retains unique timestamped observations indefinitely. Collection covers a priority sample of current genre leaders and recent releases, a rotating catalogue batch, and previously tracked islands eligible for refresh. Long windows naturally fill in after collection begins. Guest research uses browser storage. Signed-in research and screenshots use private account storage. For optional AI interpretations of archived daily reports, set `AI_GATEWAY_API_KEY` and `IQ_REPORT_MODEL` to a supported Vercel AI Gateway model. Reports label AI-generated text separately.

Fortnite’s public listing site can deny requests from Vercel data centers. A bounded metadata feed on the `intelligence-data` branch supplies verified publication dates, thumbnails, and last-observed listing CCU when direct requests fail. Each listing retains its own observation timestamp. Run the GitHub Actions collector manually or set `IQ_LISTING_RUNNER` to a self-hosted runner label with access to the public listing site to enable hourly collection. GitHub-hosted runners returned HTTP 403 in verification. Official performance metrics still come from Epic’s API at request time.
