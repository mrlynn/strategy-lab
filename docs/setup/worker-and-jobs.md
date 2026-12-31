# Worker and nightly jobs

The **worker** (`apps/worker`) is a background program that does Strategy Lab's slow work:
downloading prices, news and Congress reports, and running backtests. `npm run dev` and the desktop app
start it alongside the web app. On its own: `npm run dev:worker` (with reload) or
`npm start -w @strategy-lab/worker`.

## How jobs work

The web app never does slow work itself. It adds a document to the `jobs` collection in MongoDB.
The worker claims it with a 60-second lease, renews the lease while it works, and writes progress
back to the same document, which the page shows as a progress bar.

- With a replica set (MongoDB Atlas) the worker hears about new jobs instantly through a change
  stream. With a single local MongoDB it checks every 5 seconds (`WORKER_POLL_MS`).
- If the worker stops mid-job, the job goes back in the queue once its lease runs out, up to three
  tries.
- **System** in the sidebar shows recent jobs and has **Queue test job** to check the worker is
  alive.

## The nightly download

Every weekday after the close (4:30 PM New York time by default; Settings › Market data can change
the time or switch it off), the worker queues `refresh-bars`. When that finishes, it queues the rest:

| Job                   | Does                                                                                                                                                                                                       | Needs                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `refresh-bars`        | New daily prices, splits and dividends for the default funds, your stocks, holdings, awards, retirement-account funds (and the funds that track each annuity segment's index), alerts and the ticker strip | Alpaca                                                       |
| `daily-update`        | Today page signals and play-money pots                                                                                                                                                                     | prices                                                       |
| `refresh-screener`    | Screener numbers (and S&P 500 prices, once the screener is set up)                                                                                                                                         | Alpaca                                                       |
| `refresh-politicians` | New Congress trade reports and their tickers' prices (if on in Settings)                                                                                                                                   | none                                                         |
| `refresh-market`      | Market page: indexes, yields, oil, Bitcoin, headlines, earnings dates, the AI's story                                                                                                                      | Alpaca; Finnhub for earnings; Ollama for the story           |
| `refresh-news`        | News and SEC filings for everything you follow, read by the local AI (if on in Settings)                                                                                                                   | Alpaca; `SEC_CONTACT_EMAIL` for filings; Ollama for readings |
| `refresh-symbols`     | Weekly list of every US ticker, for search                                                                                                                                                                 | Alpaca                                                       |

Missing keys don't break anything: a job without what it needs skips that part and says so.

The computer has to be awake with Strategy Lab running for the nightly download to happen. If it
wasn't, the worker catches up as soon as it's running again, at any hour: it downloads every day it
missed. A download that fails (no internet yet after waking up, say) is tried again every 15 minutes,
up to ten times.

## Live checks during the day

When Alpaca keys are set, the worker also runs a light loop while the market is open (9:30 AM to the close, New York time):

- Every 30 seconds it checks live alerts (price, big move on the day, crossing VWAP, unusual volume) against Alpaca's free snapshot endpoint, and the daily loss limit from the Trading desk (warns at 75%, then at the limit).
- Every 10 minutes it replays each strategy you follow with today's live price standing in for the close, and pops up a heads-up when the answer would change (buy or sell). The evening update still gives the real answer.

Anything that fires goes to the `alert_events` collection; every open page polls it and shows a pop-up (plus a sound and a system notification, if you allow them). The loop uses plain web requests, not the live stream, so it never takes the free plan's one stream connection from the price ticker. The worker has to be running for live alerts; a live price alert the day missed still fires on the evening close.

## Jobs you start from the app

| Job                   | Started by                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| `backtest`            | **Save and run backtest**, one-click rule tries on stock pages, Test a hunch                   |
| `sweep`               | **Run backtests** on **Settings grid** (one backtest per square, then the walk-forward replay) |
| `add-stocks`          | Adding tickers on **My stocks** (looks them up and downloads their history)                    |
| `look-up-stock`       | Opening a stock page the first time                                                            |
| `refresh-politicians` | **Check for new reports** on Politicians' trades                                               |
| `echo`                | **Queue test job** on System                                                                   |

## Command-line scripts

| Command                 | Does                                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| `npm run data:backfill` | Download prices for the default funds since 2016. `-- SPY QQQ --from 2016-01-01` for specific ones. |
| `npm run data:check`    | Compare stored prices with Alpaca's adjusted prices (and Tiingo's, if set).                         |
| `npm run data:sp500`    | Refresh the bundled S&P 500 list.                                                                   |
| `npm run data:photos`   | Download Congress member photos now (`-- --force` redoes them all).                                 |
| `npm run backtest`      | Run a strategy from the command line and write a report to `out/`. See the main README.             |
| `npm run ai:bench`      | Score the local AI model on 30 fixed questions.                                                     |
