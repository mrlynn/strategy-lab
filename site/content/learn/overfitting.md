---
title: Overfitting and the test period
description: Why a strategy that looks brilliant on past data often fails on new data, and the training/test split that catches it.
section: Testing ideas honestly
order: 3
level: Intermediate
minutes: 8
---

This is the most important lesson in the lab. If you remember one thing: **a backtest you tuned is a
story about the past, not evidence about the future**, until it passes on data you didn't touch.

## Overfitting, with a coin

Flip 100 coins ten times each. A few will come up heads 8 or 9 times out of 10. Those coins aren't
special; with enough tries, some look special by chance.

Trading rules work the same way. Try 20/50-day averages, then 22/48, then 25/55, add an RSI filter,
change the stop from 8% to 9%… and keep the best. You've just found the coin that happened to land heads.
It fits the past's noise, and on new data it does no better than a random coin. That's **overfitting**
(or *curve fitting*).

## The defence: keep some data back

Strategy Lab splits every run in two automatically:

| Period | Also called | Rule |
| --- | --- | --- |
| First 70% of days | **Training period**, *in-sample* | Tinker as much as you like |
| Last 30% of days | **Test period**, *out-of-sample* | Look, but don't tune to it |

The result page shows both side by side, next to holding SPY over each. What to look for:

- **Similar in both**: encouraging. The idea might be real.
- **Great in training, poor in test**: classic overfitting. The page says so.
- **Poor in both**: not an idea worth keeping. Also a good result: you learned it cheaply.

:::warning The test period only works once
If you look at the test result, change the rules, and run again until the test period looks good, you've
tuned to the test period too. It's no longer a fair test. Keep honest notes of what you tried.
:::

## Signs a result is too good

- A Sharpe ratio above 2 on daily prices.
- A tiny drawdown on a strategy that holds stocks most of the time.
- Results that change a lot when you move a number slightly (50 days great, 48 days terrible).
- Very few trades: 6 trades over 10 years is 6 anecdotes, not a pattern.

## Survivorship bias

The S&P 500 list in the screener is **today's** members. Testing a rule on it over past years quietly
leaves out companies that fell out of the index, often because they did badly. That makes many rules look
better than they were. Prefer testing on funds (SPY, sector funds) or be aware the result is flattered.

## Paper trading: the final exam

Even the test period is in the past. The truest test is running the rule forward on prices nobody had
seen when you wrote it. That's what [play money](paper-trading.md) is for.

## Try it in Strategy Lab

1. Open any result and scroll to **Training period vs test period**.
2. Try an idea you're fond of. If the verdict says "not convincing yet", believe it. At least one rejected
   idea is the lab doing its job.
3. Use **Test a hunch** in Ask AI: it runs the same split for you and says which part the rule wasn't
   tuned on.

## Check yourself

:::check Training period: 14% a year. Test period: 1% a year. SPY in the test period: 11%. Verdict?
Almost certainly overfitted (or the market changed). It didn't hold up on data it wasn't tuned on, and
holding SPY did far better.
:::

:::check Why do 6 trades in 10 years make a weak test?
Too few examples to tell skill from luck. One or two lucky trades can make the whole result.
:::

Next: [Reading a backtest result](reading-results.md).
