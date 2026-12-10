---
title: How a trading day works
description: Opening and closing prices, pre-market and after-hours, and the daily "bar" every backtest is built from.
section: Market basics
order: 3
level: Beginner
minutes: 5
---

## Market hours

The main US stock exchanges are open **9:30 AM to 4:00 PM New York time**, Monday to Friday, except
holidays. There's also thinner trading before and after:

| Session | New York time | Notes |
| --- | --- | --- |
| Pre-market | 4:00 to 9:30 AM | Fewer traders, bigger jumps; reacts to overnight news and earnings |
| Regular session | 9:30 AM to 4:00 PM | Where most trading happens |
| After-hours | 4:00 to 8:00 PM | Many companies report earnings right after the close |

A price can **gap**: open well above or below yesterday's close because of news while the market was
shut. Strategy Lab's **Overnight** page shows what moved after hours and pre-market, and which of your
stocks look set to gap.

## A day in one bar

Most of Strategy Lab works with one summary per stock per day, called a **daily bar**. It has five
numbers, often written **OHLCV**:

| Letter | Means |
| --- | --- |
| O | **Open**: the first trade's price at 9:30 |
| H | **High**: the highest price of the day |
| L | **Low**: the lowest price of the day |
| C | **Close**: the last price at 4:00, the one quoted in the news |
| V | **Volume**: how many shares changed hands |

Ten years of daily bars is about 2,500 rows per stock (there are roughly 252 trading days a year).
That's small enough to keep on your own computer, which is why Strategy Lab can run on a laptop.

## Why the close and the next open matter for testing

A rule like "buy when the price closes above its 200-day average" can only know the close **after**
4:00 PM. The earliest you could actually act is the next morning's open. So Strategy Lab checks rules
after each close and fills orders at the **next day's open**. Filling at the same day's close would
quietly use information you didn't have in time, which is the most common way backtests cheat. More in
[What a backtest is](what-is-a-backtest.md).

## Splits and dividends change old prices

When a company does a **4-for-1 split**, each share becomes four shares at a quarter of the price.
Nothing of value changed, but the raw price chart shows a 75% "crash". To compare prices across years,
charts and rules use **adjusted prices**, where past prices are scaled for splits and dividends.
Strategy Lab keeps the raw prices too, because those are the dollars you'd actually have paid.

## Try it in Strategy Lab

1. Open any stock page and switch the chart to **candles**: each candle is one bar. The body runs from
   open to close (green if it closed higher), the thin lines show the high and low.
2. Toggle **As traded** and **With dividends** on the chart to see raw versus adjusted prices.
3. Check **Overnight** before 9:30 AM to see what moved while the market was closed.

## Check yourself

:::check A rule decides to buy based on today's close. When is the earliest honest fill?
The next trading day's open. You can't know the close until the market has closed.
:::

:::check The chart of an old stock shows a sudden 50% drop on one day, but nobody panicked. Why?
Probably a 2-for-1 split on a raw (unadjusted) chart. Adjusted prices remove the fake drop.
:::

Next: [Returns and compounding](returns.md).
