# wg-kasse

**Shared expenses and chores for flatshares (WGs), in English and German.**

Flatmates log what they paid, see who owes whom, and settle up in as few transfers as possible. Every amount is exact to the cent, the app works the same in English and German, and the whole stack starts with one command.

**[Try it live](https://wg-kasse.onrender.com)**

[![CI](https://github.com/RohanSAnkad/wg-kasse/actions/workflows/ci.yml/badge.svg)](https://github.com/RohanSAnkad/wg-kasse/actions/workflows/ci.yml)

![A WG in wg-kasse: the shared house, your balance, who pays whom, chores and spending](docs/screenshots/wg-desktop.png)

<!-- TODO: 20-second GIF of adding an expense and settling up -->

|        |                                                                                                             |
| ------ | ----------------------------------------------------------------------------------------------------------- |
| Status | v0.1, milestone 1 of 7 (see [Roadmap](#roadmap))                                                            |
| Stack  | TypeScript end to end: React 19, Vite, TanStack Query, Fastify 5, Drizzle ORM, PostgreSQL 17                |
| Tests  | 52 tests: property-based domain tests, API integration tests against real PostgreSQL, React component tests |
| Run it | `docker compose up`                                                                                         |

## Features

- Sign up, create a WG and invite flatmates with a link that expires after 7 days
- Add expenses and split them **equally, by shares** (rent by room size) **or by exact amounts**, with a live preview of each person's part
- Edit or delete expenses; export everything as CSV for Excel or LibreOffice
- Live balances, and **settle up** suggests the fewest transfers that make everyone even
- **Chore rotation:** each chore moves to the next person every week; tick it off when done
- **Real time:** when one flatmate adds something, everyone else's screen updates within a second
- **Works offline:** add an expense in the supermarket basement and it syncs when you are back online, never twice
- English and German UI, with amounts and dates formatted for each language (`12,50 €` vs `€12.50`)
- Installable as a PWA, dark mode

## Run it

Requirements: Docker with Compose.

```bash
git clone https://github.com/RohanSAnkad/wg-kasse.git
cd wg-kasse
cp .env.example .env      # set POSTGRES_PASSWORD
docker compose up -d --build
```

Open http://localhost:3000. The API runs database migrations on start and serves the web app from the same container.

### Develop without Docker

Requires Node.js 22 and a PostgreSQL database.

```bash
npm install
export DATABASE_URL=postgres://user:password@localhost:5432/wg_kasse
npm run build -w @wg-kasse/core
npm run dev:api     # http://localhost:3000
npm run dev:web     # http://localhost:5173, proxies /api to the API
```

## Tests and checks

```bash
npm test              # all workspaces; API tests need DATABASE_URL (defaults to a local wg_kasse_test database)
npm run typecheck
npm run lint
npm run format:check
npm run build && npm run e2e   # Playwright; needs a wg_kasse_e2e database, or set E2E_DATABASE_URL
```

The end-to-end suite runs two flatmates in two browsers on desktop and phone viewports: one invites the other, they share an expense and see it live, settle up, and one adds an expense while offline that syncs on reconnect.

GitHub Actions runs all of these on every push against PostgreSQL 17, runs the Playwright suite, then builds the Docker image, starts the full Compose stack and smoke-tests sign-up and login through the container.

## Architecture

```
apps/web  (React + Vite)  ──HTTP/JSON, session cookie──►  apps/api  (Fastify)  ──►  PostgreSQL
     │                                                       │
     └──────────────── both import ───────────────────────►  packages/core  (pure TypeScript)
```

- **`packages/core`** holds all money logic with no I/O: parsing and formatting amounts, splitting a bill, computing balances, simplifying debts and chore rotation. The web app uses it to parse input and format amounts; the API uses it to validate splits and compute balances, so both sides agree by construction.
- **`apps/api`** is a Fastify server with Drizzle ORM. Every WG route checks membership first; outsiders get 403.
- **`apps/web`** is a React single-page app. Translations are a typed dictionary, so a missing German string is a compile error.

### Design decisions

- [0001: Store money as integer cents](docs/decisions/0001-money-as-integer-cents.md)
- [0002: Greedy debt simplification](docs/decisions/0002-greedy-debt-simplification.md)
- [0003: Cookie sessions instead of JWTs](docs/decisions/0003-cookie-sessions.md)
- [0004: Real-time sync with change notifications over WebSockets](docs/decisions/0004-realtime-sync.md)
- [0005: Offline-first with a persisted cache and an idempotent outbox](docs/decisions/0005-offline-first.md)

## Security

- Passwords hashed with scrypt (N=2^17, r=8, p=1, the OWASP minimum), compared in constant time
- Sessions are 256-bit random tokens in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production); only their SHA-256 hash is stored
- Login gives the same error for an unknown email and a wrong password
- All input is validated with Zod; database checks enforce positive amounts and that nobody pays themselves

## Deployment (free)

The app runs on [Render's free plan](https://render.com/docs/free) (Docker, Frankfurt) with the database on [Neon's free plan](https://neon.com/docs/introduction/plans.md) (Frankfurt). [`render.yaml`](render.yaml) describes the service.

1. Create a Neon project in the Frankfurt region and copy its connection string.
2. In Render, choose **New → Blueprint**, pick this repository, and set `DATABASE_URL` to the Neon string.

Render deploys every push to `main` once CI passes. On the free plan the app sleeps after 15 minutes without visitors, so the first request after that takes about a minute. Neon's free database has no expiry. Render's own free Postgres is deleted after 30 days, so it isn't used.

## Roadmap

| Milestone | Scope                                                                  | Status |
| --------- | ---------------------------------------------------------------------- | ------ |
| 1         | Monorepo, CI, auth, WGs, invites, expenses, balances, settle up, EN/DE | Done   |
| 2         | Splits by shares and exact amounts, edit expenses, CSV export          | Done   |
| 3         | Weekly chore rotation                                                  | Done   |
| 4         | Real-time sync between phones over WebSockets                          | Done   |
| 5         | Offline-first: add expenses without signal, sync later                 | Done   |
| 6         | Playwright end-to-end tests, free deployment on Render + Neon          | Done   |
| Next      | Receipt photos, recurring expenses (rent), push reminders for chores   | Ideas  |

## License

MIT, see [LICENSE](LICENSE).
