---
title: Alpaca (prices)
description: Make a free Alpaca paper trading account and API keys for daily prices, news and live quotes.
section: Data feeds and keys
order: 2
---

[Alpaca](https://alpaca.markets) is where Strategy Lab gets its prices: daily bars (open, high, low,
close and volume) for every US stock and fund since 2016, splits and dividends, the list of every
active ticker, news articles, Bitcoin, and live prices while the market is open. The free plan covers
all of it.

You need a free **paper trading** account. "Paper trading" means play money. Strategy Lab only reads
data with these keys; it never places orders on any account.

## Get the keys

1. Sign up at <https://app.alpaca.markets/signup> with an email and password. You don't need to fund
   anything or give bank details.
2. Log in. In the top-left account switcher, choose the **Paper Trading** account.
3. On the paper account's home page, find the **API Keys** panel and press **Generate New Keys**.
4. Copy the **Key** and the **Secret**. The secret is shown only once; if you lose it, generate new
   keys.

## Put them in `.env.local`

```env
ALPACA_API_KEY_ID=PK...
ALPACA_API_SECRET_KEY=...
```

Set both or neither; the app refuses to start with only one. `npm run doctor` tests them with Alpaca.

## Download the first prices

```sh
npm run data:backfill            # 13 broad and sector funds since 2016, about a minute
npm run data:check               # compares stored prices with Alpaca's (and Tiingo's, if set)
```

For specific tickers or dates: `npm run data:backfill -- SPY QQQ --from 2016-01-01`.

After that, the worker keeps everything current every weekday after the close: the default funds plus
your own stocks, holdings, alerts and anything you've looked up.

## Limits on the free plan

- 200 requests a minute. Strategy Lab stays under it.
- History starts in 2016.
- **Live prices** come from IEX, one exchange, so a live price can be a few cents off; the official
  close replaces it each evening. The free plan allows 30 live symbols and **one live connection per
  account**, so if you run two copies of the app at once, the second refreshes every 15 seconds instead.
- Market data on the free plan is for your own use; don't republish it.

## How prices are stored

The `bars` collection keeps the **raw** prices exactly as they traded. Splits and dividends are kept
separately, and a backtest builds **adjusted** prices from the two, so a 4-for-1 split doesn't look like
a 75% crash. Rules read adjusted prices; share counts, cash and profit use raw prices, the dollars you'd
really have paid. Prices are never overwritten, so rerunning an old backtest gives the same trades.

## Problems

- **Alpaca refuses the keys (401 or 403)**: the keys must come from the **Paper Trading** account, not a
  live one, and the secret must be copied whole. If in doubt, generate new keys.
- **A ticker shows "Not found"**: Alpaca covers US-listed stocks and funds only. Check the spelling
  (Berkshire's B shares are `BRK.B`).
