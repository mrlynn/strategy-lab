---
title: Moving averages and trends
description: The 50- and 200-day averages, what "above the average" means, and the famous golden cross, with the catch.
section: Charts and signals
order: 2
level: Beginner
minutes: 7
---

Moving averages are the simplest trading signal there is, and a good first idea to test.

## What a moving average is

A **simple moving average (SMA)** is the average closing price over the last N days, recalculated each
day. The **200-day average** is the average of the last 200 closes (about ten months of trading). It
moves slowly and smooths out the day-to-day noise, so it shows the general direction: the **trend**.

An **exponential moving average (EMA)** is the same idea but gives recent days more weight, so it turns
sooner. The cost of reacting sooner is more false alarms.

| Average | Typical use |
| --- | --- |
| 20-day | Short-term direction (about a month) |
| 50-day | Medium-term (about a quarter) |
| 200-day | Long-term trend; the one the news quotes |

## Above or below

The plainest reading: **price above its 200-day average** means the long-term trend is up; **below**
means it's down. Many long-term investors use it as a simple warning light.

## Crossovers

A **crossover** is the day one line crosses another.

- **Golden cross**: the 50-day average crosses *above* the 200-day. Read as "the trend turned up".
- **Death cross**: the 50-day crosses *below* the 200-day. "The trend turned down."

They sound dramatic. They're also slow: by the time the averages cross, a good part of the move has
already happened.

## The catch: they lag, and they whipsaw

Moving averages only use the past, so they're always late. In a strong trend that's fine: you miss the
start and the end, and catch the middle. In a choppy, sideways market the price keeps crossing back and
forth, and a crossover rule buys high and sells low over and over, paying costs each time. That's called
a **whipsaw**.

So a trend rule's real value is usually not higher returns. It's **smaller drawdowns**: stepping aside
during long slides like 2008 or 2022, at the price of some false alarms and some missed rebounds.

## A rule you can test

> Buy SPY at the next open when it closes above its 200-day average. Sell at the next open when it
> closes below.

This is one of Strategy Lab's ready-made examples ("Trend filter on SPY"). In the demo screenshots it
lost to simply holding SPY: it held up, but holding did better with no work. That's a perfectly useful
answer.

## Try it in Strategy Lab

1. On a stock page, tick the **50-day** and **200-day** averages on the chart.
2. Press **Hold only above the 200-day average** under "Rules to try" to backtest it on that stock.
3. In **Strategies**, open the golden-cross example and change 50/200 to 20/100. Does it help in the
   test period, or only in the training period?
4. On **Today**, follow the SPY trend filter to get one plain answer each evening.

## Check yourself

:::check Why might a 200-day rule underperform buy-and-hold even when it avoids a crash?
It sells after the fall has started and buys back after the rise has started, so it misses some of both.
In choppy years it also pays costs on false signals. Its payoff is shallower drops, not always more money.
:::

:::check What's the trade-off between a 20-day and a 200-day average?
The 20-day reacts faster but gives many more false signals; the 200-day is steadier but slower.
:::

Next: [Momentum: RSI and MACD](momentum.md).
