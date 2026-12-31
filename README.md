<p align="center">
  <img src="docs/media/logo.svg" alt="Strategy Lab logo: a flask holding a market chart" width="128" height="128">
</p>

<h1 align="center">Strategy Lab</h1>

<p align="center"><strong>Learn markets. Test ideas.</strong></p>

<p align="center">
  <a href="https://strategy-lab.mlynn.dev">Website</a> ·
  <a href="docs/media/strategy-lab-demo.mp4">87-second demo</a> ·
  <a href="docs/setup">Set it up</a>
</p>

A personal lab for trading ideas: define a strategy as explicit rules, backtest it on daily bars with
realistic costs and no look-ahead, run it forward on paper, and compare what you did against what the
rules said. It never places live orders.

> **Not financial advice.** Strategy Lab is a learning and research tool. It runs the rules you
> write on past prices and reports what happened; it doesn't recommend trades. Past results don't
> predict future ones.

## See it in 87 seconds

[![Strategy Lab in 87 seconds: click to watch the demo video](docs/media/strategy-lab-demo-poster.jpg)](docs/media/strategy-lab-demo.mp4)

Click the picture to watch the demo (87 seconds, no sound). Everything in it runs on made-up
prices, holdings and stock awards; the Congress trades are real public filings.

## Layout

| Path              | What it is                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `apps/web`        | Next.js (App Router) + Material UI. Password, Google or GitHub sign-in, one account only. |
| `apps/worker`     | Node worker. Claims job documents from MongoDB, runs them, reports progress.              |
| `apps/desktop`    | Desktop app (Electron; Mac, Windows, Linux) that starts the web app and worker.           |
| `packages/engine` | Pure TypeScript backtest engine. No I/O, so runs are reproducible.                        |
| `packages/db`     | MongoDB client, collection and index setup, the job queue.                                |
| `packages/shared` | Types shared by the web app and the worker.                                               |

The web app never runs backtests. It inserts a document into `jobs`; the worker claims it with a
60-second lease, renews the lease while working, and writes progress back to the same document. If
a worker dies, its job is requeued once the lease expires (up to `maxAttempts`, default 3).

## Getting started

The full guide is in [docs/setup](docs/setup/README.md). The short version:

```sh
git clone https://github.com/mrlynn/strategy-lab.git
cd strategy-lab
./scripts/bootstrap.sh   # Mac and Linux: installs Node 22 if missing, then runs the setup wizard
npm run dev              # web app on http://localhost:3000, plus the worker
```

On Windows, in PowerShell, the third line is
`powershell -ExecutionPolicy Bypass -File scripts\bootstrap.ps1`. If you already have Node 22 or
newer, `npm run setup` starts the wizard directly on any of them.

`npm run setup` walks through everything step by step: it installs the libraries, sets up MongoDB
(on this computer or Atlas), sets up your sign-in (a password, Google or GitHub), walks you through
the free Alpaca account, offers the optional extras (Tiingo, SEC email, Finnhub, Congress.gov,
Ollama and a model for Ask AI, a Claude key), tests every key as you enter it, writes `.env.local`,
creates the collections and downloads the first prices. It asks before installing anything and is
safe to rerun. `npm run doctor` checks the whole setup without changing anything.

| Guide                                                    | Covers                                                 |
| -------------------------------------------------------- | ------------------------------------------------------ |
| [Setup overview](docs/setup/README.md)                   | What the wizard does, the pieces and how they fit      |
| [The setup wizard](docs/setup/setup-wizard.md)           | Each of the nine steps, what it asks, rerunning it     |
| [npm run doctor](docs/setup/doctor.md)                   | Checking the setup and reading the results             |
| [Your first hour](docs/setup/first-hour.md)              | A guided tour after you first sign in                  |
| [Updating](docs/setup/updating.md)                       | Getting the latest version                             |
| [Manual setup](docs/setup/manual-setup.md)               | Every step by hand; updating after `git pull`          |
| [Settings file reference](docs/setup/configuration.md)   | Every `.env.local` variable                            |
| [Data sources](docs/setup/data-sources.md)               | Each feed: what it gives, keys, limits, terms          |
| [Worker and nightly jobs](docs/setup/worker-and-jobs.md) | What runs in the background and when                   |
| [Desktop app](docs/setup/desktop-app.md)                 | Building, installing and updating the double-click app |
| [Use it from Claude](docs/setup/claude-mcp.md)           | Claude Desktop / Claude Code as an MCP server          |
| [Troubleshooting](docs/setup/troubleshooting.md)         | Common problems and fixes                              |

After signing in, open **System** and press **Queue test job**: the worker picks it up and the
progress bar fills over about five seconds.

## Desktop app

Strategy Lab can also run as a normal app on a Mac, Windows or Linux: double-click it and it starts
the web app and the worker, opens its own window, and stops both when you quit. To build it and
install it:

```sh
npm run app:install
```

Then open **Strategy Lab** from Applications or Spotlight on a Mac, the Start menu or desktop
shortcut on Windows, or the applications menu on Linux. The first time, sign in in its window, just
as in a browser.

- **Updates:** the app runs the code in this folder. After a `git pull`, the next launch rebuilds
  it (about a minute, with a message in the window). Only rerun `npm run app:install` if you move
  this folder or change `apps/desktop`.
- **MongoDB** has to be running. If it isn't, the app says how to start it on your computer and
  offers **Try again**.
- **Port:** the app uses port 3000 when it's free. If `npm run dev` already has it, the app picks
  another free port, so both can run at once.
- **Closing the window** keeps the app running on a Mac (quit with ⌘Q), and quits it on Windows and
  Linux.
- `npm run app` runs it without building, for working on `apps/desktop` itself.

More, including where the logs are: [Desktop app](docs/setup/desktop-app.md).

## Getting market data

Prices come from Alpaca's free plan: daily bars for US stocks and ETFs back to 2016. You need a free
**paper trading** account (play money only, nothing here can place real orders).

1. Sign up at <https://app.alpaca.markets/signup> with an email and password.
2. Log in and pick the **Paper Trading** account in the top-left account switcher.
3. On the paper account's home page, find the **API Keys** panel and press **Generate New Keys**.
4. Copy the **Key** and the **Secret** into `.env.local` as `ALPACA_API_KEY_ID` and
   `ALPACA_API_SECRET_KEY`. The secret is shown only once; if you lose it, generate new keys.
5. Download the data (about a minute for the default 13 ETFs from 2016):

   ```sh
   npm run data:backfill            # or: npm run data:backfill -- SPY QQQ --from 2016-01-01
   npm run data:check               # compares our adjusted prices with Alpaca's (and Tiingo's, if set)
   ```

After that the worker refreshes the same symbols every weekday after 4:30 PM New York time.

Optional second opinion: a free Tiingo account (<https://www.tiingo.com>) gives a token for
`TIINGO_API_TOKEN`. `data:check` then compares raw and adjusted prices against an independent source.

**How prices are stored.** `bars` keeps the **raw** prices, as they traded. Splits and dividends go in
`corporate_actions`. When a backtest runs, the engine builds **adjusted** prices from the two, so a
4-for-1 split doesn't look like a 75% crash. The rules read adjusted prices; share counts, cash and
profit use raw prices, the dollars you'd really have paid. Bars are never overwritten, and every run
records a data snapshot time, so rerunning an old backtest gives the same trades.

## Look and navigation

Every page sits in one frame (`components/nav/AppFrame.tsx`): a sidebar on the left, grouped into
**Every day** (Today, Play money, Watchlist), **My money** (What I own, Stock awards, Taxes, My stocks),
**Research** (Look up & screen, Thinking of buying?, Compare, Politicians' trades, Ask AI),
**Backtest lab** (Lab, Strategies, Past tests) and **Help & settings** (Glossary, Settings, System).
The page list lives in `components/nav/nav-items.ts`. On narrow screens the sidebar becomes a
slide-out menu. The theme (`src/theme.ts`) follows Apple's interface guidelines loosely: system font,
one blue accent, light and dark modes that follow your computer (switch at the bottom of the
sidebar), and reduced motion when the operating system asks for it.

**Company logos.** Tickers show the company's logo on a small rounded tile (the scrolling ticker,
stock pages, My stocks, What I own, search suggestions, the screener and politicians' trades). Logos
come from the free, open [nvstly/icons](https://github.com/nvstly/icons) collection. The first time
a ticker is shown, the app downloads its logo once into the `stock_logos` collection and serves it
from `/api/logos/{TICKER}` after that. White logos are drawn on a dark tile so they show in light
mode. Tickers with no logo, which includes most funds such as SPY, get a coloured letter badge
instead and are looked up again after two weeks.

## Market hub (home page)

`/market` is the home page once Start here is finished. In order: what the market did, what it means for you, and what's coming up.

- **Market pulse:** S&P 500, Nasdaq, Dow, small companies, 10-year yield, VIX, oil, gold, the dollar and Bitcoin, each with the day's move, a month's line and where the number came from.
- **Today's story:** the local AI explains the move from the market headlines (written once a day; switch off in Settings › Ask AI). **Learn one thing** picks the idea that matters most today.
- **Sectors:** heatmap of the 11 sector funds, latest day or 1 month. **Coming up:** Fed, inflation (CPI) and jobs dates, plus earnings for your stocks.
- **What it means for you:** holdings vs the S&P 500, next stock award vest, rule signals, price alerts, play-money pots, biggest movers on your lists and Congress trades in your stocks.

Data, all free: index levels, Treasury yields, VIX, oil and the dollar from FRED (`fredgraph.csv`, no key); funds (SPY, QQQ, DIA, IWM, IEF, USO, GLD, UUP and the 11 sector SPDRs) from Alpaca daily bars; Bitcoin from Alpaca crypto bars; market headlines from Alpaca news. FRED publishes the morning after, so until then (and for gold and small caps, which have no free index) a fund stands in and the tile says so. Fed, CPI and jobs dates are built in from federalreserve.gov and bls.gov through 2027 (`packages/shared/src/market.ts`). Earnings dates need the optional free `FINNHUB_API_KEY`.

The worker job `refresh-market` runs after each nightly price refresh and from **Update now**. The first run also downloads history for the hub funds the lab didn't have. Run `npm run db:setup` once for the new collections (`market_series`, `market_calendar`).

## Market Watch

Open **Day trading › Market Watch** (`/market-watch`) for a monitor view with streaming fund prices,
S&P 500 breadth, sector leadership, movers, linked intraday charts, stored headlines and upcoming
releases. Select a ticker anywhere to inspect it, or open it on the Trading desk. Quiet and active
layouts, comparison fund, timeframe, filters and a watchlist of up to 12 symbols are saved on this
device. Full screen includes access to the global, page-aware AI chat.

Scanner readings refresh every 30 seconds during trading; closed-session readings are cached for
ten minutes. Quotes share the app's existing live feed. Each source keeps its own date or timestamp,
and failed refreshes preserve the previous reading. Macro observations, news and calendar entries
come from stored data; they are not live feeds. Coverage details are available on the dashboard.

**What changed?** uses the configured local model and linked facts from current and earlier scanner
readings. Automatic explanations are off initially, run only for meaningful changes, and are limited
to one per five minutes. Desktop change notifications are also opt-in and run while the view is open.
Price alerts use the existing watch system. No new data provider or database migration is needed.

## Start here

The app opens on **Start here** until its four steps are done: add the stocks you own (and mark
long-term holdings), start a $10,000 play-money pot with "Ride the strongest sectors", optionally
follow the SPY trend filter on Today, and read the routine (what to check, what "good" looks like,
when to decide). Steps tick themselves off from the data; the few choices with nothing to detect
("I don't own individual stocks", "Skip this", "Got it") are stored in the `app_state` collection.
Once finished, `/` opens **Today**, and Start here moves down to the sidebar's **Help & settings**
section. Run `npm run db:setup` once
after pulling to create `app_state` (it's also created on first use).

## Using the app (Milestone 2)

- **Strategies**: start from one of five ready-made examples (each explains its idea and what to
  look for), or a blank strategy. Edit the rules in the **Rule builder** or the raw **JSON** tab;
  the right-hand panel keeps a plain-English summary and any problems up to date.
- **Save and run backtest** saves the rules as a new numbered version (only if they changed) and
  queues a job; the worker runs it and the page follows its progress, then opens the result.
  Without a replica set (local MongoDB) the worker polls every 5 seconds, so a run can take a few
  seconds to start.
- **Result page**: the verdict first, then every metric for the training and test periods next to
  holding SPY, each with a one-line meaning and a rough "what's good" range; account value and
  drawdown charts; a month-by-month table; and every trade with the reason it was bought and sold.
- **Past tests** (sidebar, Backtest lab) lists every run; **Glossary** has every term. Hover any dotted-underlined word for
  its explanation.

## My stocks

**My stocks** is where you add the tickers you own or want to study. Type them (`AAPL, MSFT`) and
press Add. The worker looks each one up with Alpaca (wrong spellings and non-US symbols are marked
"Not found"), downloads its daily prices from 2016, and from then on the nightly refresh keeps it
current along with the ETFs. Removing a stock takes it off the list and out of the refresh; its
stored prices stay so old runs can be rerun.

Each ready stock has its own page: what simply holding it did (total return, return per year, worst
drop, how far below its high it is now), a price chart with the 200-day average, and three rules to
try on it with one click: sell after a 15% drop (buy back above the 50-day average), hold only above
the 200-day average, and buy dips in an uptrend. Each run trades only that stock and is compared
with holding that same stock. Runs you've tried are listed underneath.

The stock page also has a time range picker (1, 3, 5 years or all), indicators you can tick on and
off (50- and 200-day averages, Bollinger Bands, RSI), each with a one-line explanation, and a
trading chart with 15 indicators (moving averages, Bollinger Bands, Supertrend, Parabolic SAR,
20-day high/low, RSI, MACD, Stochastic, ADX, ATR, OBV; hover any of them for what it means) and
drawing tools: trend lines, price levels and Fibonacci retracements, saved per stock in MongoDB, with
"alert me at this price" on any level. There's also a
percent-change chart (every line starts at 0% on the first day shown) against market and sector funds (S&P 500, Dow, Nasdaq 100, small companies,
sector ETFs) or your other stocks. **Compare them with the market** on the My stocks page puts all
of your stocks and the funds you pick on one chart, with a table of return and worst drop. In the strategy editor your
stocks appear first in the ticker picker, with "Add all my stocks" and "Only my stocks" buttons.

One stock's history is a small sample, so treat single-stock results as anecdotes, and the lab
reports what rules would have done; it doesn't recommend trades.

## Taxes on what you own

`/taxes` adds up the tax side of your investments for a year: gains and losses on shares you sold,
split into short term (held a year or less, taxed like pay) and long term (lower rates), and the pay
you're taxed on when stock awards vest (that day's close, which also becomes those shares' price
paid). Import E*TRADE's Gains & Losses download (the stock plan's "Expanded" .xlsx works as is) or
any trade history at `/taxes/import`; re-importing skips rows already saved. Sales with no price paid
are matched to your earliest buys (first in, first out).

It checks the wash-sale rule across all accounts (a buy or an award vest within 30 days of a loss
sale), warns before a vest or recent buy would catch a loss sale, and lists holdings below what you
paid. A rough estimate (federal brackets, long-term rates, 3.8% net investment income tax, a flat
state rate, $3,000 loss limit and carryover) shows the extra tax from selling and whether the usual
22% withholding on vests falls short. Yearly IRS figures live in `packages/shared/src/tax-rules.ts`
with their sources. Exports: a Form 8949-style CSV, a Markdown summary for a preparer, and JSON. It's
an estimate to plan with, not tax advice; your 1099-B and W-2 are the official numbers.

## Research

**Research** (top bar) has a search box for any US stock or fund, by ticker or company name, and a screener over the S&P 500.

- **Search** uses a list of every active US ticker that the worker downloads from Alpaca once a week (job `refresh-symbols`, also queued the first time you search). Until it arrives, search covers the S&P 500.
- **A stock's page** (`/stocks/AAPL`) works for any ticker, on My stocks or not. The first visit queues a `look-up-stock` job that downloads its prices and, if `TIINGO_API_TOKEN` is set, a short company description. It shows key facts (sector, headquarters, founded, S&P 500 membership from the bundled list), the past year in plain numbers (1-year change vs SPY, trend, 1-year range, volatility, beta, worst drop, steadiness, daily trading volume), the price chart and the comparison chart. "Add to My stocks" puts it on your list.
- **The screener** ("Ideas to explore") needs prices for all S&P 500 members. "Set up the screener" downloads them once (about 5 to 15 minutes on the free plan); after that, every evening refresh queues `refresh-screener`, which tops them up and recomputes the numbers in `stock_stats`. Presets: steady climbers, near a 1-year high, dip in an uptrend, calm movers, beat the S&P 500 last year, big drops. Each says what it checks and the catch. They describe the past; none is a recommendation.
- The S&P 500 list lives in `packages/shared/src/sp500.ts`. Refresh it now and then with `npm run data:sp500` (public-domain list from github.com/datasets/s-and-p-500-companies). It is today's membership, so screens over past years carry survivorship bias.

## Ask AI (local research assistant)

`/assistant`, plus an "Ask AI" panel on every stock page and backtest result. It runs on a free local model through [Ollama](https://ollama.com), so nothing leaves your computer and there's no bill.

1. Install and open Ollama, then pull a model that fits your computer's memory: `qwen4` with 48 GB or more, `gemma4:26b` with 24 to 47 GB, `gemma4:12b` with 16 GB, `gemma4:e4b` with 8 GB. Settings > Ask AI suggests one and warns when the chosen model is too big.
2. Optional in `.env.local`: `AI_MODEL` (defaults to the best installed model, Qwen 4 first), `OLLAMA_HOST` (default `http://localhost:11434`), `AI_THINK=true` for slower, more careful answers, `AI_CONTEXT` to change how much it reads at once (default 32K tokens, 16K under 24 GB), `AI_KEEP_ALIVE` for how long the model stays loaded after a question (default `30m`).

**While it works:** the page loads the model as soon as you open it, and if the main model is big (12 GB or more) a small one you already have (such as `qwen3:8b`) looks things up and writes a short "quick take" in a few seconds while the main model writes the full answer. You also see a timer, the facts found so far and a line of the model's thinking. Turn it off or pick the small model in Settings > Ask AI > Quick take. The facts behind each answer sit behind a small "N facts behind this" link that opens a side panel. 3. Optional and paid: Settings > Ask AI > Cloud model can switch Ask AI and the morning briefing to Claude Haiku 5.5 (less than 1¢ a question) or Claude Sonnet 5.5 (about 5¢). It's off by default, needs `ANTHROPIC_API_KEY` in `.env.local`, stops at a monthly limit (default $5, spend kept in `ai_usage`) and goes back to the local model after that. Answers show a "Used the cloud" badge. Account-number-like digits are never sent, and "Hide my dollar amounts" (on by default) replaces the value and share counts of what you own with "(hidden)". Hunch tests and the news reading always stay local.

**Test bench:** `npm run ai:bench` asks 30 fixed questions on your own data and scores the model on picking the right lookups, valid citations, no made-up numbers, no advice, and seconds per answer. Use `-- --model gemma4:12b` to try another local model or `-- --cloud haiku` for the paid one (it prints the cost). Reports go to `out/ai-bench/`.

How it stays honest:

- The app works out every number first (trend, swings, drops, RSI, MACD, Bollinger position, past backtests, and "what happened after this setup before" from `engine/patterns.ts`) and gives the model only that numbered fact sheet. Answers cite facts as chips you can hover; the full sheet is one click away.
- The prompt forbids predictions and buy/sell calls. Any number in an answer that isn't in the facts (or the question) gets a warning under the answer.
- "Idea to test" (`/ideas`, also the "Test an idea" tab) asks the model to write the idea in a small rule vocabulary (`IdeaCondition` in `shared/assistant.ts`, constrained by a JSON Schema). The app compiles it into the real rule format (`engine/ideas.ts`) with its own costs, sizing and benchmark, shows the exact rules and the model's guesses, and only then tests it (see below).
- Every fact carries where it came from: a page in the app or, for news and filings, the original article. Citation chips and the "Sources" line under an answer link there.
- One lookup, `everything_i_own`, adds up stocks, cash, retirement accounts and unvested stock awards and names the biggest single-company bets across all of them. `everything_about_ticker` joins what you own, awards, your notes and alerts, pots, strategies and backtests, Congress trades and the news reading for one ticker. `my_retirement` reads the imported statements, including each annuity segment's cap, buffer and what it would credit at today's index level. When the paid cloud model is on with "Hide my dollar amounts", retirement amounts are hidden like holdings.

### Use it from Claude (MCP)

Strategy Lab is also an MCP server, so Claude Desktop, Claude Code or any other MCP assistant can use it: "what do I own?", "run a backtest of my trend filter and explain it", "what does the buy check say about $2,000 of NVDA?". It offers the same read-only lookups as Ask AI plus `list_strategies`, `run_backtest` and `backtest_status`, and has no tool that trades. `npm run mcp:config -- --install` adds it to Claude Desktop; inside this folder Claude Code picks it up from `.mcp.json`. What Claude reads goes into your Claude chat, so "Hide my dollar amounts" applies here too. Guide: [docs/setup/claude-mcp.md](docs/setup/claude-mcp.md).

### Idea to test: is it overfit?

An idea about one ticker is measured against just holding that ticker (the question is whether timing it beats owning it). After the backtest, `engine/overfit.ts` checks the result five ways, all with the app's own arithmetic:

1. **Held up on the later years** it wasn't tuned on (out-of-sample Sharpe against in-sample).
2. **Enough trades**: under 10 fails, under 25 is a watch.
3. **Nearby settings**: each number nudged about a fifth either way (RSI levels by 5 points), one at a time. If fewer than half the nearby versions still work, the exact numbers were probably lucky picks.
4. **Not one lucky year**: how much of the growth came from the best calendar year, and how the other years compare with holding.
5. **Other tickers**: the same rules on SPY, QQQ, DIA, IWM and your own stocks with enough history.

The checks roll up into low, some or high overfitting risk. The local model then explains the result in plain words, citing the checks; numbers it writes that aren't in them are flagged. Nothing is saved until you press "Save it as a strategy", which saves the rules and runs the full backtest. A chat answer that tests a rule links to the same full check.

## News

The News page and each stock's News section collect, for free:

- **Articles and press releases** from Alpaca's news API (same keys as prices).
- **SEC filings** from EDGAR: 8-K event reports, quarterly and yearly reports, share sales, big-holder reports, planned insider sales (Form 144) and insider trades (Form 4, read line by line). The SEC requires a contact email in every request: set `SEC_CONTACT_EMAIL` in `.env.local`. Without it, filings are skipped.
- **Optional:** a free `FINNHUB_API_KEY` adds about a year of headlines from more outlets.

The worker fetches news every evening (after prices) for My stocks, what you own, stock awards, price alerts, the ticker strip and recent buys by politicians you follow. Opening a stock's page fetches its news once a day, including the weeks before each politician's trade. The local model (same Ollama settings as Ask AI) then reads each item: a plain summary, whether it leans good or bad for the stock, how big and how long, how sure it is and the case against. A per-stock roll-up adds "what a buyer would be betting on" and "what a seller would worry about". It never says to buy or sell, numbers it writes that aren't in the source are flagged, and roll-up claims cite the items they rest on.

## Politicians' trades

Sidebar → Research → **Politicians' trades** (`/politicians`) lists the stock trades members of Congress report under the STOCK Act, from the two free, official sources:

- **House**: the Clerk's yearly index (`disclosures-clerk.house.gov/public_disc/financial-pdfs/{YEAR}FD.zip`) and each online-filed report's PDF, read by text position with pdf.js.
- **Senate**: the eFD site (`efdsearch.senate.gov`). The site asks visitors to accept its terms first (no commercial use, credit ratings or fundraising); the worker accepts them for personal use on each run.

Paper reports are scanned images and are listed with a link instead of being read. The worker job `refresh-politicians` runs each evening after the bar refresh (and from the page's button). The first run reads this year's and last year's reports, a couple of thousand, and takes 20 to 40 minutes; later runs only read new ones. It then downloads prices (Alpaca) for recently bought tickers and for people you follow.

Each person's page has a copy test: $1,000 into every reported stock or fund purchase at the market open **after the report went public** (never the trade date, which nobody outside knew), sales copied for shares bought from that person, compared with the same dollars in SPY on the same days. Their own trade-date timing is shown too, as the impossible upper bound. From there you can start a play-money pot that copies them from today on.

**Search.** One box searches names, tickers, company names and states or seats (`TX`, `CA-11`); every word has to match, so `pelosi nvda` finds Pelosi's NVIDIA trades. While typing it suggests people (opens their page) and stocks (filters to that ticker); `/` jumps to it. Segmented controls filter buys or sells, chamber and party; menus pick the period and a minimum amount. Columns sort, pages hold 50 rows, and every choice is in the URL, so the back button undoes it and a search can be bookmarked. A **People** view lists who trades, sortable by trades, delay or latest report, with a star to follow. Party (and each senator's state, which Senate reports leave out) comes from the public-domain [congress-legislators](https://github.com/unitedstates/congress-legislators) list, matched on each run into `politician_profiles`.

**Photos.** Each person's official portrait shows next to their name everywhere (trades, people, their page, search suggestions, the card on a stock's page). Photos come from [unitedstates/images](https://github.com/unitedstates/images) (Government Publishing Office, public domain), keyed by each member's Bioguide ID, which the matching step stores on `politician_profiles`. People who have left Congress since 2012 are matched too, from the former-members list. The worker downloads each photo once into the `politician_photos` collection, so the app serves them from your own MongoDB (`/api/politicians/photo/{bioguide}`) and never loads them from another site. If a photo is missing there and `CONGRESS_GOV_API_KEY` is set (free from [api.data.gov](https://api.data.gov/signup)), it tries Congress.gov's member photo and keeps its credit line; otherwise the person's initials show. The nightly refresh keeps photos current; `npm run data:photos` fetches them right away (`-- --force` downloads them all again).

After pulling this, run `npm run db:setup` to create the `politician_filings`, `politician_trades`, `politician_profiles` and `followed_politicians` collections and the search indexes.

## Running a backtest from the command line

```sh
npm run backtest                         # 20/50-day moving average crossover on SPY
npm run backtest -- golden-cross         # 50/200-day crossover with a 10% trailing stop, 10 ETFs
npm run backtest -- my-idea.json --start 2017-01-01 --oos 2023-01-01 --param fast=10
```

Each run is saved in MongoDB (`backtest_runs` and `trades`) and writes `out/<name>/`:

- `report.md`: a plain-English verdict, what the rules do, every metric with what it means and what
  a good value looks like, and the trade list with the reason each trade closed.
- `trades.csv`: every number needed to recompute each trade's profit by hand.
- `daily-<SYMBOL>.csv`: one row per day with raw and adjusted prices, every indicator value, the
  signal, cash and account value, and the buy-and-hold benchmark.

Every run splits time in two. The first 70% of tradable days is the **training period
(in-sample)**, where you're allowed to tinker. The last 30% is the **test period (out-of-sample)**,
which shows whether the idea works on data you didn't tune it on. The report flags a strategy
whose results collapse in the test period.

Strategy files use the JSON rule format in `packages/shared/src/strategy-spec.ts`. Examples are in
`packages/engine/src/examples.ts`. Mistakes come back as plain messages pointing at the exact spot,
for example `rules.entry[0].left.offset: offset can't be negative: that would read the future`.

### Checking the engine by hand (Milestone 1)

1. `npm run backtest` and open `out/sma-cross/daily-SPY.csv` in a spreadsheet.
2. Recompute `smaFast` as the average of the last 20 `close_adj` values and `smaSlow` over 50.
3. A **BUY next open** row should be the first day `smaFast` > `smaSlow` after a day where it wasn't.
   The buy happens at the next row's `open_raw` × 1.0005 (5 bps slippage), plus a $1 commission.
4. Shares = floor(95% of the `equity` on the signal row ÷ that row's `close_raw`).
5. Compare with `trades.csv`: profit = shares × (sell price − buy price) − $2 commission + dividends.

### How the engine avoids look-ahead

- Rules are checked after each day's close; orders fill at the next day's open. The engine asserts
  every fill is on a later day than its signal.
- Rules read prices through a view that refuses later bars, and the format has no way to name
  tomorrow (negative offsets are rejected).
- Each indicator has a test proving its value on day N doesn't change when later days are removed.
- A test changes every price after a cut-off day and checks that no earlier decision changes.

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

| Command                                           | Does                                             |
| ------------------------------------------------- | ------------------------------------------------ |
| `npm run setup`                                   | Setup wizard (safe to rerun)                     |
| `npm run doctor`                                  | Check the setup and every key, change nothing    |
| `npm run password`                                | Set or change the sign-in user name and password |
| `npm run dev`                                     | Web app and worker with reload                   |
| `npm run db:setup`                                | Create collections and indexes (safe to rerun)   |
| `npm run lint` / `npm run typecheck` / `npm test` | Checks, as CI runs them                          |
| `npm run build`                                   | Production build of the web app                  |
| `npm run data:backfill`                           | Download daily bars, splits and dividends        |
| `npm run data:check`                              | Cross-check stored prices with Alpaca / Tiingo   |
| `npm run backtest`                                | Run a strategy, save it, write report and CSVs   |

`npm test` starts an in-memory MongoDB for the job queue tests, downloading a binary the first
time. Set `MONGODB_TEST_URI` to use a server you already have instead; the tests create and drop
their own database.

## Contributing and security

Ideas, bug reports and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). To report
a security problem privately, see [SECURITY.md](SECURITY.md).

## Support

Strategy Lab is free, and everything in it stays free. If it helps you and you'd like to chip in
toward its upkeep, you can [sponsor it on GitHub](https://github.com/sponsors/mrlynn), once or
monthly. The **Sponsor** button at the top of this page goes to the same place. Starring the repo,
reporting bugs and sharing it help just as much.

## License

Strategy Lab is free software under the [GNU Affero General Public License v3.0](LICENSE)
(AGPL-3.0-only). You can use, study, change and share it. If you change it and let other people use
your changed version over a network (for example as a website), you must offer them its source code
under the same license.

The license covers this code, not the data it downloads: each data source has its own terms (see
[data sources](docs/setup/data-sources.md)).
