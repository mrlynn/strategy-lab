---
title: Reading a backtest result
description: The verdict, then every number on the result page in the order worth reading it, with what "good" looks like.
section: Testing ideas honestly
order: 4
level: Intermediate
minutes: 8
---

A Strategy Lab result page puts the conclusion first and the detail after. Read it in this order.

## 1. The verdict

A box at the top says, in a sentence, whether the strategy earned its place: for example *"Not
convincing yet: it held up, but simply holding SPY did better with no work."* It mainly weighs the test
period against holding SPY, and how deep the drops were.

## 2. Strategy versus just holding SPY

Total return and yearly return (CAGR) for the strategy and for SPY over the same days, with each one's
worst drop. If the strategy made less **and** fell about as far, it doesn't earn its place.

## 3. Training period versus test period

See [Overfitting](overfitting.md). Similar numbers in both are what you want.

## 4. The rest of the numbers

| Number | What it says | Rough "good" |
| --- | --- | --- |
| **Max drawdown** | Worst fall from a high | Smaller than SPY's over the same time |
| **Sharpe** | Return per unit of bumpiness | Above 1 good, 0.5 to 1 ordinary |
| **Sortino** | Like Sharpe, only counting downside | Above 1 good |
| **Win rate** | Share of trades that made money | Depends on style: trend rules often win only 30 to 45% |
| **Profit factor** | Total won ÷ total lost | Above 1.5 solid, below 1 loses money |
| **Average win / average loss** | Size of a typical winner and loser | Winners much bigger than losers can offset a low win rate |
| **Exposure** | Share of days holding something | Lower means more time in cash, which earns little |
| **Trades** | How many round trips | Under ~30 is thin evidence |

Hover any of them in the app for the full explanation; it's the same text as the
[glossary](glossary.md).

### Win rate is overrated

A strategy that wins 35% of the time can be excellent if its winners are three times its losers. One
that wins 80% of the time can be terrible if its rare losses are huge. Read win rate together with
average win and average loss, or just read profit factor.

### Exposure changes the comparison

A strategy invested 40% of the time that makes 7% a year is doing more per day invested than SPY making
10% a year invested all the time. It's also sitting in cash the rest of the time. Neither is wrong; it's
a different ride.

## 5. Charts and the month-by-month table

The **account value** chart shows the path; the **drawdown** chart shows how deep each slump went and
how long it lasted. The **monthly table** shows whether returns come steadily or from one lucky month.

## 6. The trade list

Every trade, with the date, price and reason for buying and selling. Skim it for anything odd: a trade
that doesn't match what you thought the rules said is the cheapest bug you'll ever find.

## Try it in Strategy Lab

1. Open a past test and read it top to bottom in this order.
2. Press **Ask AI about this result** for a plain-English explanation built from the numbers on the page.

## Check yourself

:::check Win rate 38%, average win $900, average loss $300. Is it making money?
Per 100 trades: 38 × $900 = $34,200 won, 62 × $300 = $18,600 lost. Profit factor about 1.8. Yes.
:::

Next: [Position sizing and stops](sizing-and-stops.md).
