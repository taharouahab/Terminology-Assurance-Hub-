# Terminology Assurance Hub

Web app (`artifacts/tim-terminology-assurance`) + API server (`artifacts/api-server`) + Postgres (`lib/db`).

## Run
1. `pnpm install`
2. Set `DATABASE_URL` (see `.env.example`), then create the tables once: `pnpm --filter @workspace/db run push`
3. Start the API (port 8080): `PORT=8080 pnpm --filter @workspace/api-server run dev`
4. Start the web app (port 25623): `PORT=25623 BASE_PATH=/ pnpm --filter @workspace/tim-terminology-assurance run dev`

The web app proxies `/api` to `http://localhost:8080` (override with `API_PROXY_TARGET`).
On Replit, the Run button starts both services.

## Importing a workbook
Open **Import**, choose an `.xlsx` workbook. Up to 25 MB is accepted. Imported concepts are saved
to the database and reload after a refresh; they always start as Unverified / Pending.
Concepts whose ID already exists are skipped and reported as "Database skipped".

## Build
`pnpm run build` (does not need `PORT`/`BASE_PATH`).
