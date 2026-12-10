---
title: The worker
description: The background program that downloads prices and news and runs backtests. How to start it, check it, and keep it running.
section: Install the stack
order: 5
---

The **worker** is a background program that does Strategy Lab's slow work: downloading prices, news and
Congress reports every evening, and running backtests. The web app never does slow work itself; it
leaves a note (a *job*) in the database, and the worker picks it up.

There's nothing extra to install: the worker is part of the code you cloned, and it uses the same
`.env.local` and database as the web app.

## Starting it

`npm run dev` starts the web app and the worker together, with their messages side by side in one
terminal (the worker's lines are marked `worker`). The desktop app starts both too.

To run only the worker:

```sh
npm run dev:worker                       # with reload when the code changes
npm start -w @strategy-lab/worker        # plain
```

## Checking it's alive

Open **System** in the app's sidebar and press **Queue test job**. The worker picks it up and the
progress bar fills over about five seconds. The same page lists recent jobs and any errors.

## How jobs work

1. The web app adds a document to the `jobs` collection.
2. The worker claims it with a 60-second *lease* and renews the lease while it works.
3. It writes progress back to the same document, which the page shows as a progress bar.
4. If the worker stops mid-job, the lease runs out and the job goes back in the queue, up to three tries.

With MongoDB Atlas (a replica set) the worker hears about new jobs instantly. With a single local
MongoDB it checks every 5 seconds; set `WORKER_POLL_MS` to change that.

## What it does on its own

- **Every weekday after the close** (4:30 PM New York time; change it in Settings › Market data): new
  prices, then Today's signals and play-money pots, the screener, Congress reports, the Market page and
  news.
- **While the market is open**: live alerts every 30 seconds, and a heads-up when a strategy you follow
  would change its answer.
- **Weekly**: the list of every US ticker, for search.

The full schedule and every job are in [worker and nightly jobs](worker-and-jobs.md).

:::note Your computer has to be awake
The evening download only happens if Strategy Lab is running. If it wasn't, the worker catches up the
next time it starts.
:::

## Settings

| Variable | What it does |
| --- | --- |
| `WORKER_ID` | Name the worker puts on the jobs it claims. Default `hostname:pid`. |
| `WORKER_POLL_MS` | How often to check for jobs without a replica set. Default `5000` (5 seconds). |

The worker refuses to start if a required setting is missing, and names the setting.
