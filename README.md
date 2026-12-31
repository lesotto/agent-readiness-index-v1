# Agent Readiness Index (v1)

A private, password-protected site that scores how ready websites are for AI agents, with category reports.

- Four layers, 100 points: Discover, Read, Act, Pay. The checks and weights are in `data/methodology.json`.
- Categories: news and media, car retail, consumer packaged goods, events, casinos and hospitality, sweepstakes.
- Reports: one per category, plus a company report.
- News and media includes a working "get paid by agents" demo: plans, an agent console (402 offer, pass, article, receipt), a hash-chained ledger and a labeled revenue simulation.
- Live scan: any public site can be scanned on demand through the small API in `server/`.

The scores are our own. They are not comparable with other vendors' readiness scores.

## What is in this repository

This is the code: the scanner, the scoring rules, the site lists, the front end and the small server. The scan results, the written reports and the news getting-paid model are not included here. They are kept privately and are served to the site only as an encrypted, password-protected bundle. To produce your own results, run the scanner over the lists in `data/sites/` (see `scanner/batch.mjs`).

## Layout

| Folder | What it holds |
| --- | --- |
| `scanner/` | The scanner and scoring rules (`scanSite(url, { category })`), tests in `scanner.test.mjs` |
| `data/sites/` | The site lists per category |
| `data/results/` | Scan results per category (not included; created by the scanner) |
| `data/reports/`, `data/news/` | Written reports and the news getting-paid model (not included) |
| `web/` | The front end (Vite). `web/dist/` is the build, with no report data in it |
| `server/` | Login and live-scan API, the encrypted bundle builder and `assemble.sh` |

## Run

```
npm ci --prefix scanner && npm ci --prefix server && npm ci --prefix web
echo 'ARI_PASSWORD=choose-a-password' > server/.env     # never committed
npm run build --prefix web
./server/assemble.sh            # builds site/ with the encrypted data files
node server/server.mjs          # API on port 8787 (login and live scan)
```

Serve `site/` with any static server. Reports are encrypted in the browser bundle (AES-256-GCM, key derived from the password), so the static files hold nothing readable without the password. The reports keep working when the live-scan API is offline.

## Method notes

- The scanner identifies itself honestly on every request and reads public pages only.
- Sites that refused the scanner got one second read through a commercial AI assistant's page-fetching service; those rows are tagged and a few checks are not tested on that route.
- The news revenue simulation is a simulation with fictional agents and a fictional publisher, not a forecast.
- Company reports use public sources only and are not legal advice.
