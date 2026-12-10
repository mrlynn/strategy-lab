---
title: Reading a price chart
description: Lines and candles, volume, time ranges, log scale, and how to avoid fooling yourself with a chart.
section: Charts and signals
order: 1
level: Beginner
minutes: 7
---

A chart is the fastest way to see a stock's story. It's also the easiest way to see patterns that
aren't there. This lesson covers both.

## Lines and candles

A **line chart** joins each day's closing price. Simple and clear.

A **candlestick chart** draws each day (each *bar*) as a candle:

- The thick **body** runs from the open to the close. Green (or hollow) if the close was higher than
  the open, red if lower.
- The thin **wicks** reach up to the day's high and down to its low.

A long red body means sellers were in charge all day. A small body with long wicks means a tug of war
that ended about where it started.

## Volume

The bars along the bottom show **volume**: how many shares traded. A big move on heavy volume carries
more weight than the same move on a quiet day, because more people took part. Volume often jumps on
earnings days and news.

## Time range changes the story

The same stock can look like a rocket on a 1-month chart and a slump on a 5-year chart. Always check a
few ranges (Strategy Lab has 1M, 3M, 6M, YTD, 1Y, 3Y, 5Y and Max). **YTD** means *year to date*: since
January 1.

## Log scale for long periods

On a normal (linear) chart, a move from $10 to $20 looks tiny next to $100 to $110, although the first
doubled your money and the second added 10%. A **log scale** spaces the axis by percent, so equal
percentage moves look equally tall. Use it for anything longer than a couple of years.

## Percent mode for comparisons

To compare two stocks, switch to **%**: every line starts at 0% on the first day shown, so you see which
grew more, regardless of their prices.

## Don't fool yourself

- **You see patterns everywhere.** Human eyes find shapes in noise. A pattern only counts if a rule
  that trades it beats holding the market on data it wasn't drawn from. That's what the backtest lab is
  for.
- **Hindsight is perfect.** Every top looks obvious afterwards. It wasn't at the time.
- **Survivors only.** You only chart companies that still exist. The ones that collapsed aren't on your
  watchlist.

## Try it in Strategy Lab

1. Open a stock page and the full **Chart**. Switch between **Candles**, **Line** and **Area**, and try
   **Log**.
2. Zoom to a stretch you care about. The panel under the chart shows the change, the highest and
   lowest price, the worst drop and the average volume for exactly what's on screen. **Measure** checks
   the move between any two points.
3. Press **%** and add SPY to compare.

## Check yourself

:::check A stock went from $5 to $10, then from $100 to $150. Which move was bigger?
The first: +100% versus +50%. On a linear chart the second looks bigger; on a log chart, correctly, the
first does.
:::

:::check You spot a "head and shoulders" pattern before three big drops. Is it a signal?
Not yet. Write it as a rule and test it on many stocks and years, including ones you didn't look at.
Three examples you picked by eye prove very little.
:::

Next: [Moving averages and trends](moving-averages.md).
