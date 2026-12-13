---
title: Commands
description: Every npm command Strategy Lab has, what it does, and when you'd use it.
section: Reference
order: 3
---

Run these in the Strategy Lab folder.

## Setting up and checking

| Command | Does |
| --- | --- |
| `npm run setup` | The [setup wizard](setup-wizard.md). Safe to rerun. |
| `npm run doctor` | [Checks](doctor.md) every setting and key, changes nothing. |
| `npm run password` | Sets or changes the [sign-in](sign-in.md) user name and password. |
| `npm install` | Installs or updates the libraries. Safe any time. |
| `npm run db:setup` | Creates collections and indexes. Safe to rerun; run after updates. |

## Running it

| Command | Does |
| --- | --- |
| `npm run dev` | Web app on <http://localhost:3000> plus the worker, reloading when code changes |
| `npm run dev:web` | Only the web app |
| `npm run dev:worker` | Only the worker |
| `npm run build` | Production build of the web app |
| `npm run app:install` | Builds and installs the [desktop app](desktop-app.md) |
| `npm run app:build` | Builds the desktop app without installing it |
| `npm run app` | Runs the desktop app straight from the code |

## Data

| Command | Does |
| --- | --- |
| `npm run data:backfill` | Downloads prices, splits and dividends for the default funds since 2016. `-- SPY QQQ --from 2016-01-01` for specific ones. |
| `npm run data:check` | Compares stored prices with Alpaca's (and Tiingo's, if set) |
| `npm run data:sp500` | Refreshes the bundled S&P 500 list |
| `npm run data:photos` | Downloads Congress member photos now (`-- --force` redoes them all) |

## Backtests and AI

| Command | Does |
| --- | --- |
| `npm run backtest` | Runs a strategy from the command line and writes a report and spreadsheets to `out/`. See below. |
| `npm run ai:bench` | Scores the local AI model on 30 fixed questions. `-- --model gemma4:12b` for another model, `-- --cloud haiku` for Claude (prints the cost). |

### `npm run backtest`

```sh
npm run backtest                         # 20/50-day moving average crossover on SPY
npm run backtest -- golden-cross         # 50/200-day crossover with a 10% trailing stop, 10 funds
npm run backtest -- my-idea.json --start 2017-01-01 --oos 2023-01-01 --param fast=10
```

`--oos` sets where the test period starts; `--param` overrides a number in the strategy. Each run is
saved in the database (so it shows in **Past tests**) and writes `out/<name>/`:

- `report.md`: the verdict, the rules, every number with what it means, and the trade list
- `trades.csv`: every number needed to recompute each trade's profit by hand
- `daily-<SYMBOL>.csv`: one row a day with raw and adjusted prices, every indicator, the signal, cash,
  account value and the buy-and-hold comparison

Strategy files use the JSON rule format in `packages/shared/src/strategy-spec.ts`; examples are in
`packages/engine/src/examples.ts`. Mistakes come back as plain messages pointing at the exact spot.

## For developers

| Command | Does |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript checks for every part |
| `npm test` | All tests. Starts a throwaway MongoDB, or uses `MONGODB_TEST_URI` if set. |
| `npm run format` | Prettier |
