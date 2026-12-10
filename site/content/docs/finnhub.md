---
title: Finnhub
description: An optional free key for more headlines, earnings dates and backup live prices.
section: Data feeds and keys
order: 5
---

[Finnhub](https://finnhub.io) adds, with a free key:

- about a year of company headlines from more outlets on each stock's News
- **earnings dates** for your stocks on the Market page's "Coming up"
- a backup live-price stream for the scrolling ticker: tickers past Alpaca's 30, or all of them if
  Alpaca's live feed is busy

## Get the key

1. Sign up at <https://finnhub.io/register>.
2. Copy the API key from your dashboard.

```env
FINNHUB_API_KEY=...
```

`npm run doctor` checks it.

## Limits on the free plan

60 requests a minute and 50 live symbols. For personal use.
