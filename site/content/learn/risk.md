---
title: "Risk: drops, bumpiness and what you can sit through"
description: Drawdown, volatility, beta and the Sharpe ratio, explained with real numbers, and why the worst drop is the number to read first.
section: Market basics
order: 5
level: Beginner
minutes: 8
---

Return is only half of a result. The other half is what you had to live through to get it.

## Drawdown: the worst stretch

A **drawdown** is a fall from a high point to a later low, before a new high. If your account peaked at
$12,000 and later dropped to $9,000, that's a 25% drawdown. The **max drawdown** is the worst one in the
whole period: the most you would have been down from your best moment.

For context, the S&P 500 fell about 34% in early 2020 and about 25% in 2022. Rough guide:

| Max drawdown | Feels like |
| --- | --- |
| Under 15% | Gentle |
| 20 to 35% | Like the stock market |
| Over 40% | Painful for most people |

Drawdowns matter because **people quit strategies in the middle of them**, usually near the bottom. A
rule that makes 15% a year with a 55% drawdown only works if you actually hold on through the 55%. Be
honest with yourself.

Strategy Lab also shows the **longest drawdown**: how many days you spent below a previous high. A long,
shallow slump can be harder to bear than a quick, deep one.

## Volatility: how bumpy the ride is

**Volatility** measures how much prices swing around, usually as a yearly percentage. A calm fund might
move 1% on a typical day; a hot tech stock 3% or more. Strategy Lab's stock pages say it in words:
*Calm*, *Average*, *Bumpy*.

## Beta: moves with the market

**Beta** compares a stock's swings with the S&P 500's. Beta 1 means it tends to move like the market;
1.5 means about 50% more in both directions; 0.5 means half as much. High beta isn't bad, but it means
your stock will probably fall harder than the market in a sell-off.

## Sharpe ratio: return per bump

The **Sharpe ratio** divides return by volatility: how much you earned for each unit of bumpiness. Two
strategies that both make 10% a year: the smoother one has the higher Sharpe.

| Sharpe | Reads as |
| --- | --- |
| Below 0.5 | Weak |
| 0.5 to 1 | Ordinary (holding SPY is often 0.6 to 0.9) |
| Above 1 | Good |
| Above 2 on daily prices | Suspicious: check the test for mistakes |

The **Sortino ratio** is the same idea but only counts downward swings as bad.

## Concentration

If one stock is 70% of what you own, its bad day is your bad day. Strategy Lab's **What I own** page
and Ask AI point out concentration in plain words ("NVDA is 77% of your money, so one company drives
most of your ups and downs").

## Try it in Strategy Lab

1. On any backtest result, read the **worst drop** before the return. Would you have held on?
2. On a stock page, find *steadiness*, *beta* and *worst drop this year* in "The past year in plain
   numbers".
3. Ask AI: "How spread out is my money, and how bad could a crash get for me?"

## Check yourself

:::check Strategy A: 12% a year, worst drop 45%. Strategy B: 9% a year, worst drop 15%. Which is better?
There's no single answer, but B is far easier to stick with, and its return per unit of pain is
higher. Many people would be better off with B, because they'd actually stay in it.
:::

:::check A backtest shows a Sharpe ratio of 3.2 on daily prices. What's your first thought?
Too good to be true. Look for look-ahead, overfitting or missing costs before believing it.
:::

Next: [Reading a price chart](reading-charts.md).
