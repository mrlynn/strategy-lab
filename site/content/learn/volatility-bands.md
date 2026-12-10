---
title: "Volatility bands: Bollinger Bands and ATR"
description: Measuring how far a price usually swings, and using that to set stops and spot unusual moves.
section: Charts and signals
order: 4
level: Intermediate
minutes: 6
---

## Bollinger Bands

**Bollinger Bands** are three lines on the price chart:

- the middle: a 20-day moving average
- the upper band: the average plus two *standard deviations* (a measure of how much prices have been
  spreading out)
- the lower band: the average minus two standard deviations

When the market is calm, the bands squeeze together; when it's wild, they spread apart. Roughly, prices
spend most of their time between the bands, so touching one means the price is unusually far from its
recent average.

Two opposite ways people read a touch of the lower band:

- **Mean reversion**: it's stretched and likely to snap back. Buy.
- **Breakout**: something changed and the move may continue. Stay away (or sell).

Both are sometimes right. Which one works for which stocks and years is exactly the kind of question a
backtest answers and a chart can't.

## ATR: the typical daily range

**Average True Range** (ATR) is the average size of a day's move over the last 14 days, in dollars,
including gaps from the previous close. If a $200 stock has an ATR of $5, it typically moves about $5 a
day.

ATR is most useful for **stops and position sizing**:

- A stop set closer than one ATR below your price will often be hit by ordinary noise.
- A stop at, say, 2 × ATR adapts to each stock: wider for bumpy ones, tighter for calm ones.

## Rolling highs and lows

Strategy Lab's rules can also use the **highest high** or **lowest low** of the last N days. "Buy when
the price closes at a new 50-day high" is a simple breakout rule, and "sell below the 20-day low" a
simple exit.

## Try it in Strategy Lab

1. Tick **Bollinger Bands** on a stock chart and find a squeeze before a big move.
2. In the rule builder, set the trailing stop to **2 × ATR** instead of a fixed 10%, run both, and
   compare the worst drop and the number of trades.
3. On the **Trading desk**, the sizing panel turns your stop distance into a share count.

## Check yourself

:::check A stock with ATR $8 and one with ATR $1, both at $100. Should they get the same 2% stop?
No. A $2 stop on the first is a quarter of one ordinary day's move and will be hit by noise. Size stops
by volatility.
:::

Next: [What a backtest is](what-is-a-backtest.md).
