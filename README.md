# wg-kasse

**Shared expenses and chores for flatshares (WGs), in English and German.**

Flatmates log what they paid, see who owes whom, and settle up in as few transfers as possible. Every amount is exact to the cent, the app works the same in English and German, and the whole stack starts with one command.

[![CI](https://github.com/RohanSAnkad/wg-kasse/actions/workflows/ci.yml/badge.svg)](https://github.com/RohanSAnkad/wg-kasse/actions/workflows/ci.yml)

<!-- TODO: 20-second GIF of adding an expense and settling up -->

|        |                                                                                                             |
| ------ | ----------------------------------------------------------------------------------------------------------- |
| Status | v0.1, milestone 1 of 7 (see [Roadmap](#roadmap))                                                            |
| Stack  | TypeScript end to end: React 19, Vite, TanStack Query, Fastify 5, Drizzle ORM, PostgreSQL 17                |
| Tests  | 52 tests: property-based domain tests, API integration tests against real PostgreSQL, React component tests |
| Run it | `docker compose up`                                                                                         |

## Features

- Sign up, create a WG and invite flatmates with a link that expires after 7 days
- Add expenses with payer, date, category and an equal split between any of the flatmates
- Live balances: who gets money back and who owes
- **Settle up** suggests the fewest transfers that make everyone even; one click records a payment
- Delete an expense (soft delete, so history stays auditable)
- English and German UI, saved per user, with amounts and dates formatted for each language (`12,50 €` vs `€12.50`)
- Dark mode, installable as a PWA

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
```

GitHub Actions runs all of these on every push against PostgreSQL 17, then builds the Docker image, starts the full Compose stack and smoke-tests sign-up and login through the container.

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

## Roadmap

| Milestone | Scope                                                                   | Status  |
| --------- | ----------------------------------------------------------------------- | ------- |
| 1         | Monorepo, CI, auth, WGs, invites, expenses, balances, settle up, EN/DE  | Done    |
| 2         | Splits by shares and exact amounts in the UI, edit expenses, CSV export | Next    |
| 3         | Chore rotation (logic already in `packages/core`)                       | Planned |
| 4         | Real-time sync between phones over WebSockets                           | Planned |
| 5         | Offline-first: add expenses without signal, sync later                  | Planned |
| 6         | Playwright end-to-end tests, public deployment                          | Planned |
| 7         | Real use in a Berlin WG, feedback, v1.0                                 | Planned |

## License

MIT, see [LICENSE](LICENSE).
