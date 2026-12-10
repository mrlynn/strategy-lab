---
title: Position sizing and stops
description: How much to put in each trade, and when to get out: stop-losses, trailing stops, take-profit and time stops.
section: Testing ideas honestly
order: 5
level: Intermediate
minutes: 7
---

Two questions decide how much a strategy can hurt you: **how much do you put in each trade**, and **when
do you get out if it goes wrong**.

## Sizing: how much per trade

Strategy Lab's rules support four ways:

| Sizing | Means | Good for |
| --- | --- | --- |
| **Percent of account** | Each buy uses, say, 10% of the account's value | Holding several things at once |
| **Fixed dollars** | Each buy is, say, $5,000 | Simple comparisons |
| **Fixed shares** | Always 100 shares | Rarely; ignores price |
| **Risk percent** | Size so that hitting your stop loses, say, 1% of the account | Keeping every loss the same size |

**Max positions** caps how many things the strategy holds at once, so one rule can't put everything into
a single stock.

### Risk-percent sizing, worked through

Account: $10,000. You'll risk 1% per trade ($100). You buy at $50 with a stop at $45, so you'd lose $5 a
share if the stop is hit. Shares = $100 ÷ $5 = **20 shares** ($1,000 position). A stock with a wider stop
gets fewer shares; a tighter stop gets more. Every loss costs about the same. The Trading desk's sizing
panel does this sum for you.

## Stops: when to get out

| Stop | Sells when | Example |
| --- | --- | --- |
| **Stop-loss** | The price falls a set amount below what you paid | 8% below the buy price |
| **Trailing stop** | The price falls a set amount from its highest close since you bought | 10% below the peak; rises with the price, never falls |
| **Take-profit** | The price rises a set amount | +25% |
| **Time stop** | You've held for a set number of days | Out after 20 trading days |

Distances can be a percent or a multiple of **ATR**, so they adapt to how bumpy each stock is.

In Strategy Lab, stops are checked at each day's **close** and filled at the **next open**, like
everything else. In real life a price can gap through your stop overnight, so you may get out lower than
planned. Backtests that assume you always got the exact stop price are too kind.

## The trade-off

Tight stops cut losses short but get hit by ordinary noise, so you're stopped out of trades that would
have worked. Wide stops survive noise but let losses grow. There's no right answer; there's only what
the test says for this rule on this kind of stock, and what you can stomach.

## Try it in Strategy Lab

1. On a stock page, try **Sell after a 15% drop**: it's a trailing stop with a rule to buy back above the
   50-day average.
2. In the rule builder, change the trailing stop from 10% to 2 × ATR and compare worst drop and trades.
3. On the **Trading desk**, enter an account size, a risk percent, an entry and a stop, and read the share
   count it suggests.

## Check yourself

:::check $20,000 account, 0.5% risk per trade, entry $80, stop $76. How many shares?
Risk is $100; $4 per share at risk; 25 shares ($2,000 position).
:::

Next: [Paper trading with play money](paper-trading.md).
