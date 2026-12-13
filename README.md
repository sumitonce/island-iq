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
