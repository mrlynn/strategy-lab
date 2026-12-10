---
title: What a backtest is (and how it can lie)
description: Replaying a rule over past prices, the next-day fill, and the three classic ways a backtest fools you.
section: Testing ideas honestly
order: 1
level: Beginner
minutes: 8
---

## A rule, replayed

A **backtest** takes a trading rule and replays it over past prices, day by day, as if you'd followed it.
At the end you see every trade it would have made, how the account grew or shrank, and how that compares
with simply holding the market.

A rule has to be exact enough for a computer to follow. "Buy good companies when they're cheap" isn't a
rule. This is:

> **Entry**: buy at the next open when the close is above the 200-day average.
> **Exit**: sell at the next open when the close is below the 200-day average.
> **Size**: use 95% of the account on each buy.
> **Costs**: 0.05% slippage and $1 commission per trade.

Strategy Lab's rule builder turns this into a small JSON document, and the panel beside it reads it back
to you in plain English so you can check it says what you meant.

## How the replay works

For each trading day, in order:

1. After the close, the engine checks the rules using **only data up to that close**.
2. If a rule fires, an order is queued.
3. The order fills at the **next day's open**, a little worse than the open (slippage), minus commission.
4. Stops (like "sell if it falls 10% from the high") are checked at each close and filled the next morning.

That's it. The power is in doing it thousands of times without wishful thinking.

## Three ways a backtest lies

**1. Look-ahead.** The rule uses information it couldn't have had: today's close to trade at today's
close, a company's earnings before they were published, an index membership list from the future. It's
easy to do by accident and makes results look wonderful. Strategy Lab's engine prevents it by design:
rules can only read data through the current day, and fills always come a day after the signal.

**2. Overfitting.** You try 200 variations and keep the best. The winner fits the past's random noise,
not a real pattern, and falls apart on new data. The defence is a test period you didn't tune on (see
[Overfitting and the test period](overfitting.md)).

**3. Free trading.** Leave out costs and a rule that trades every few days looks great. Include them and
the edge often vanishes (see [Costs and slippage](costs.md)).

## Reproducible means trustworthy

Run the same rules on the same data twice and you should get exactly the same trades. Strategy Lab saves
each version of a strategy, records which prices a run used, and never overwrites old prices. You can
always go back and check.

## Try it in Strategy Lab

1. Open **Strategies**, pick an example, and read the plain-English summary of its rules.
2. **Save and run backtest**, then open the trade list. Pick one trade and check its reason ("Bought:
   close crossed above the 200-day average").
3. On the command line, `npm run backtest` writes a spreadsheet with every day's prices, indicator
   values and decisions, so you can recompute a trade by hand.

## Check yourself

:::check A rule buys at the close on the day the close crosses above the 50-day average. What's wrong?
Look-ahead: you only know the close crossed once the market has closed, so you can't also buy at that
close. The honest fill is the next open.
:::

:::check You tested 50 versions of a rule and the best made 30% a year. Should you trust it?
Not on that evidence. With 50 tries, one will look great by luck. Check it on a test period none of the
50 were tuned on.
:::

Next: [Costs and slippage](costs.md).
