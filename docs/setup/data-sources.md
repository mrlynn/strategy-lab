# Data sources

Everything Strategy Lab shows comes from free sources. This page lists each one: what it gives,
whether it needs a key, its limits, and its terms. Everything is for **personal use**: Strategy Lab
is a one-person tool, and several of these sources don't allow republishing their data.

| Source                                                      | Gives                                                       | Key                    | Needed?          |
| ----------------------------------------------------------- | ----------------------------------------------------------- | ---------------------- | ---------------- |
| [Alpaca](#alpaca)                                           | daily prices, splits, dividends, ticker list, news, Bitcoin | free account           | Yes, in practice |
| [Tiingo](#tiingo)                                           | price cross-check, company descriptions                     | free token             | No               |
| [SEC EDGAR](#sec-edgar)                                     | company filings, insider trades                             | your email, no sign-up | No               |
| [Finnhub](#finnhub)                                         | extra headlines, earnings dates                             | free key               | No               |
| [House Clerk and Senate eFD](#congress-trade-reports)       | Congress members' stock trade reports                       | none                   | No               |
| [unitedstates project](#congress-member-details-and-photos) | Congress member details and photos                          | none                   | No               |
| [Congress.gov](#congress-member-details-and-photos)         | missing member photos                                       | free key               | No               |
| [FRED](#fred)                                               | index levels, Treasury yields, VIX, oil, dollar             | none                   | No               |
| [nvstly/icons](#company-logos)                              | company logos                                               | none                   | No               |
| [S&P 500 list](#sp-500-list)                                | which companies are in the S&P 500                          | none                   | Bundled          |
| [Fed and BLS calendars](#economic-calendar)                 | Fed meetings, inflation and jobs report dates               | none                   | Bundled          |
| [Ollama](#ollama)                                           | local AI model                                              | none                   | No               |
| [Anthropic](#anthropic)                                     | cloud AI model (paid)                                       | paid key               | No               |

## Alpaca

<https://alpaca.markets> · key: `ALPACA_API_KEY_ID` + `ALPACA_API_SECRET_KEY`

- **What:** daily price bars (open, high, low, close, volume) for US stocks and funds from 2016,
  splits and dividends (corporate actions), the list of every active US ticker, news articles and
  press releases, and Bitcoin prices for the Market page.
- **Account:** the free plan with a **paper trading** (play money) account. Strategy Lab only reads
  data; it never places orders on any account.
- **Limits:** 200 requests a minute on the free plan. Free-plan daily bars come from the full
  consolidated feed, so they match what you'd see elsewhere. History starts in 2016.
- **Live ticker prices:** while the market trades (4 AM to 8 PM New York time on market days), the
  web server opens Alpaca's free real-time stream (`wss://stream.data.alpaca.markets/v2/iex`) for
  the ticker's symbols and passes prices to the browser. Keys stay on the server. The free feed is
  IEX, one exchange, so a price can be a few cents off the consolidated price; the official close
  from the nightly download replaces it. Free limits: 30 live symbols and **one connection per
  account**, so running two copies of the app (say `npm run dev` and the desktop app) leaves the
  second one refreshing every 15 seconds instead. A snapshot every minute and 5-minute bars (for
  the ticker's mini charts) keep it honest; nothing streams when nobody has the app open.
- **Terms:** market data on the free plan is for your own use; don't republish it.
- **How it's stored:** `bars` keeps raw prices exactly as traded; splits and dividends go in
  `corporate_actions` and are applied when a test runs. See "How prices are stored" in the main
  README.

## Tiingo

<https://www.tiingo.com> · key: `TIINGO_API_TOKEN` · optional

- **What:** a second, independent source of daily prices (used by `npm run data:check`), and a
  short company description on stock pages.
- **Limits (free):** 500 different tickers a month, 50 requests an hour, 1,000 a day.
- **Terms:** the free plan is for personal, non-commercial use.

## SEC EDGAR

<https://www.sec.gov/os/accessing-edgar-data> · setting: `SEC_CONTACT_EMAIL` · optional

- **What:** company filings (8-K event reports, 10-Q and 10-K reports, share sales, big-holder
  reports, Form 144 planned insider sales) and Form 4 insider trades, read line by line.
- **Key:** none. The SEC asks every program to identify itself with a contact email in each
  request's User-Agent header. Without `SEC_CONTACT_EMAIL`, filings are skipped.
- **Limits:** no more than 10 requests a second (Strategy Lab stays well under).
- **Terms:** public government data.

## Finnhub

<https://finnhub.io> · key: `FINNHUB_API_KEY` · optional

- **What:** about a year of company headlines from more outlets, and upcoming earnings dates for
  your stocks on the Market page. Also a backup live-price stream for the ticker: tickers past
  Alpaca's 30, or all of them if Alpaca's live feed is unavailable (or the only live source, if
  there are no Alpaca keys).
- **Limits (free):** 60 requests a minute; 50 live symbols.
- **Terms:** the free plan is for personal use.

## Congress trade reports

No key. Used by **Politicians' trades**.

- **House:** the House Clerk's yearly index
  (`disclosures-clerk.house.gov/public_disc/financial-pdfs/{YEAR}FD.zip`) and each electronically
  filed report's PDF. Paper reports are scanned images: they're listed with a link instead of read.
- **Senate:** the eFD site (`efdsearch.senate.gov`). The site asks visitors to accept its terms
  first: the data may not be used for commercial purposes, credit ratings or fundraising. The
  worker accepts them on each run for personal use.
- **First download:** this year's and last year's reports, a couple of thousand, takes 20 to 40
  minutes. After that only new reports are read.

## Congress member details and photos

- **Member details** (party, state, chamber) come from the public-domain
  [unitedstates/congress-legislators](https://github.com/unitedstates/congress-legislators) data.
- **Photos** come from the public-domain [unitedstates/images](https://github.com/unitedstates/images)
  collection and are stored in MongoDB. For the few it lacks, and only with a free
  `CONGRESS_GOV_API_KEY` from <https://api.data.gov/signup/>, Congress.gov's member photo is used,
  with its credit line. Otherwise the person's initials show.
- `npm run data:photos` fetches them right away (`-- --force` downloads them all again).

## FRED

<https://fred.stlouisfed.org> · no key

- **What:** index levels, Treasury yields, VIX, oil and the dollar for the Market page, through
  the public `fredgraph.csv` download.
- **Timing:** FRED publishes the morning after. Until then (and for gold and small companies, which
  have no free index), a fund such as GLD or IWM stands in, and the tile says so.
- **Terms:** most series are public; a few belong to their publishers and are for personal use.

## Company logos

[nvstly/icons](https://github.com/nvstly/icons) · no key

Downloaded once per ticker the first time it's shown, then served from MongoDB (`stock_logos`).
Funds such as SPY usually have no logo and get a letter badge. Logos are trademarks of their
companies, used only to identify them.

## S&P 500 list

Bundled in `packages/shared/src/sp500.ts`, from the public-domain
[datasets/s-and-p-500-companies](https://github.com/datasets/s-and-p-500-companies). Refresh it
with `npm run data:sp500`. It's today's membership, so screens over past years carry survivorship
bias (they leave out companies that dropped out).

## Economic calendar

Fed meeting, inflation (CPI) and jobs report dates through 2027 are built in
(`packages/shared/src/market.ts`), from federalreserve.gov and bls.gov.

## Ollama

<https://ollama.com> · no key · optional

Runs an AI model on your own computer for Ask AI, the morning briefing, the Market page's story
and news readings. Nothing leaves your computer. Models are free to download; see
[manual setup](manual-setup.md#ask-ai-optional) for which one fits your memory.

## Anthropic

<https://console.anthropic.com> · key: `ANTHROPIC_API_KEY` · optional, paid

Claude Haiku or Sonnet as an alternative to the local model for Ask AI and the morning briefing.
Off until you switch it on in Settings › Ask AI, stops at a monthly limit ($5 by default), and
hides your dollar amounts by default. Hunch tests and news readings always stay local.

## Not used, and why

- **Tiingo news:** not on the free plan.
- **Google or Yahoo Finance feeds:** their terms don't allow automated copying.
- **Paid price data** (such as EODHD, about $20 a month): would add delisted companies and history
  before 2016. Not needed so far.
