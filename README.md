<p align="center"><img src="./assets/banner.svg" alt="sheets-ledger" width="100%"></p>

# sheets-ledger

[![CI](https://github.com/Danilo-Pinto/sheets-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/Danilo-Pinto/sheets-ledger/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Google%20Sheets-34A853?logo=googlesheets&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

An expense-tracker REST API that uses **Google Sheets as an improvised backend**: every expense is a row in a spreadsheet, so the "database" can be opened, read and edited by anyone with the link — no database server to run.

No Google account? It still runs: without credentials the API falls back to a **demo mode** backed by a local JSON file, with the exact same endpoints.

## Why

For small tools — a personal budget, a club inventory, an order list — a spreadsheet is often the database people already have. This project shows the pattern honestly, including its limits (see below), instead of pretending Sheets is Postgres.

## API

| Method | Route | Description |
|---|---|---|
| GET | `/health` | Status and active storage (`sheets` or `demo`) |
| GET | `/expenses` | List expenses; filters: `?category=food&from=2026-12-01&to=2026-12-31`; returns `count`, `total`, `expenses` |
| GET | `/expenses/:id` | One expense |
| POST | `/expenses` | Create. Body: `description`, `amount`, optional `category`, `date` |
| PATCH | `/expenses/:id` | Partial update |
| DELETE | `/expenses/:id` | Delete (`204`) |

Categories: `food`, `transport`, `housing`, `health`, `leisure`, `work`, `other`. Amounts must be positive; dates are `YYYY-MM-DD`. Invalid input returns `400` with a JSON `error`.

```bash
curl -X POST localhost:3000/expenses -H 'content-type: application/json' \
  -d '{"description":"Groceries","amount":82.50,"category":"food"}'
curl 'localhost:3000/expenses?category=food'
```

## Run it (demo mode, zero credentials)

```bash
npm install
npm start          # http://localhost:3000, storage: demo
npm test           # automated tests, no network needed
```

Or with Docker:

```bash
docker build -t sheets-ledger .
docker run -p 3000:3000 sheets-ledger
```

## Google Sheets setup

1. In [Google Cloud Console](https://console.cloud.google.com), create a project and enable the **Google Sheets API**.
2. Create a **service account** and download its JSON key.
3. Create a spreadsheet, add a tab named `expenses`, and put this header in row 1:
   `id | description | amount | category | date | createdAt`
4. Share the spreadsheet with the service account e-mail (`...@....iam.gserviceaccount.com`) as **Editor**.
5. Copy `.env.example` to `.env` and set:
   - `GOOGLE_SHEET_ID` — the id from the spreadsheet URL (`/spreadsheets/d/<id>/edit`)
   - `GOOGLE_SERVICE_ACCOUNT_JSON` — the key JSON, raw or base64-encoded
6. `npm start` — `/health` should now report `"storage": "sheets"`, and every `POST` appears as a new row.

Never commit the service account key. It is a real credential for that spreadsheet.

## How it works

- `src/sheetsStore.js` — Sheets-backed store (append for create, read + rewrite for update/delete), plus `createStore()` which picks Sheets when credentials exist and demo mode otherwise.
- `src/demoStore.js` — the same interface over a local JSON file, so the API and tests run anywhere.
- `src/validate.js` — input validation shared by create and update.
- `src/app.js` — Express routes, storage-agnostic.

## Honest limits

- Sheets is not a transactional database: concurrent writes can race, and update/delete rewrite the tab.
- API quotas apply (roughly 60 requests/minute/user by default).
- Fine for personal/small-team tools; use a real database when data or traffic grows.

## Stack

Node.js · Express · Google Sheets API (`googleapis`) · Docker · GitHub Actions CI

## License

MIT. See [LICENSE](LICENSE).
