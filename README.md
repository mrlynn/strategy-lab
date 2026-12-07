# Strategy Lab

A personal lab for trading ideas: define a strategy as explicit rules, backtest it on daily bars with
realistic costs and no look-ahead, run it forward on paper, and compare what you did against what the
rules said. It never places live orders.

## Layout

| Path              | What it is                                                                   |
| ----------------- | ---------------------------------------------------------------------------- |
| `apps/web`        | Next.js (App Router) + Material UI. GitHub sign-in limited to one login.     |
| `apps/worker`     | Node worker. Claims job documents from MongoDB, runs them, reports progress. |
| `packages/engine` | Pure TypeScript backtest engine. No I/O, so runs are reproducible.           |
| `packages/db`     | MongoDB client, collection and index setup, the job queue.                   |
| `packages/shared` | Types shared by the web app and the worker.                                  |

The web app never runs backtests. It inserts a document into `jobs`; the worker claims it with a
60-second lease, renews the lease while working, and writes progress back to the same document. If
a worker dies, its job is requeued once the lease expires (up to `maxAttempts`, default 3).

## Prerequisites

- Node 22 (`nvm use`)
- A MongoDB Atlas cluster (any tier; change streams need a replica set, which Atlas always is)
- A GitHub OAuth app for sign-in

## Setup

1. Create a GitHub OAuth app at <https://github.com/settings/developers>:
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL: `http://localhost:3000/api/auth/callback/github`
2. Copy the example settings and fill them in:

   ```sh
   cp .env.example .env.local
   npx auth secret   # or: openssl rand -base64 33, paste into AUTH_SECRET
   ```

   `ALLOWED_GITHUB_LOGIN` is your GitHub username. Every other account is refused.

3. Install, create the collections and indexes, and start both processes:

   ```sh
   npm install
   npm run db:setup
   npm run dev        # web on :3000 and the worker, together
   ```

4. Sign in, open **System**, and press **Queue test job**. The worker picks it up and the progress
   bar fills over about five seconds.

## Secrets

All secrets come from environment variables, read from `.env.local` at the repo root and validated
at startup: the web app and the worker refuse to start with a missing or malformed value. Nothing
secret is stored in MongoDB, and no secret uses the `NEXT_PUBLIC_` prefix. See `.env.example` for
the full list.

## Data model notes

- `bars` is a time series collection (`timeField: ts`, `metaField: meta`) holding **raw** daily
  prices. Split and dividend adjustments come from `corporate_actions` and are applied on read,
  using only actions whose `knownAt` is on or before the run's data snapshot date. This keeps raw
  prices for audit and makes every run reproducible.
- `strategy_versions` are never updated. Each backtest run points at exactly one version.

## Scripts

| Command                                           | Does                                           |
| ------------------------------------------------- | ---------------------------------------------- |
| `npm run dev`                                     | Web app and worker with reload                 |
| `npm run db:setup`                                | Create collections and indexes (safe to rerun) |
| `npm run lint` / `npm run typecheck` / `npm test` | Checks, as CI runs them                        |
| `npm run build`                                   | Production build of the web app                |

`npm test` starts an in-memory MongoDB for the job queue tests, downloading a binary the first
time. Set `MONGODB_TEST_URI` to use a server you already have instead; the tests create and drop
their own database.
