---
title: Returns and compounding
description: Total return, yearly return (CAGR), and why losing half needs a doubling to get back.
section: Market basics
order: 4
level: Beginner
minutes: 6
---

## Total return

**Total return** is how much money grew, start to finish. $10,000 that becomes $15,000 is a 50% total
return. Include dividends, or you'll undercount anything that pays them.

Total return ignores time. 50% in two years is excellent; 50% in fifteen years is poor. So you need a
yearly number too.

## Yearly return (CAGR)

**CAGR**, the *compound annual growth rate*, is the steady yearly rate that would turn the starting
money into the ending money. $10,000 to $20,000 over 7 years is about **10.4% a year**. It smooths good
and bad years into one figure, so you can compare tests of different lengths.

Strategy Lab shows both, labelled in plain words ("19.0% total, 1.6% a year").

## Compounding: growth on growth

Gains earn gains. At 10% a year, $10,000 becomes $11,000 after one year, then $12,100 (10% of $11,000),
and about **$25,900 after 10 years**, not $20,000. The longer the stretch, the more the growth-on-growth
matters. That's why small differences in yearly return, and in fees, add up to large differences in
the end.

## Losses aren't symmetric

| If you lose… | you need to gain… to get back |
| --- | --- |
| 10% | 11% |
| 25% | 33% |
| 50% | 100% |
| 75% | 300% |

$10,000 that falls 50% is $5,000, and $5,000 has to *double* to get back to $10,000. This is the single
most important bit of arithmetic in trading: **avoiding big losses matters more than catching big
gains**. Many of the rules in Strategy Lab's examples exist to step aside during deep drops, even if
they miss some of the rise.

## Percent change versus percentage points

A stock going from $50 to $55 is up 10%. An interest rate going from 4.0% to 4.5% is up half a
**percentage point** (which is also a 12.5% rise in the rate itself). News reports often blur this; the
Market hub says which it means.

## Try it in Strategy Lab

1. Open a backtest result: compare **Whole run: strategy** with **Whole run: holding SPY**. Both show
   total return and the yearly figure.
2. On a stock page, use **What-ifs** to see what a past drop would do to your money today.

## Check yourself

:::check A fund fell 20% last year and rose 20% this year. Are you back where you started?
No. $100 → $80 → $96. You're 4% down. Losses need bigger gains to recover.
:::

:::check Strategy A made 60% in 5 years, strategy B made 100% in 10 years. Which grew faster?
A: about 9.9% a year. B: about 7.2% a year. Compare CAGR, not total return.
:::

Next: [Risk: drops, bumpiness and what you can sit through](risk.md).
