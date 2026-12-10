---
title: Costs and slippage
description: Why trading is never free even at a zero-commission broker, and how much costs eat from a busy strategy.
section: Testing ideas honestly
order: 2
level: Beginner
minutes: 5
---

## Commission

A **commission** is a broker's fee per trade. Many brokers now charge $0 for US stocks, but Strategy Lab
still assumes $1 a trade by default, to stay on the safe side and to cover small fees that do exist.

## Slippage: the hidden cost

**Slippage** is the difference between the price you expected and the price you got. You see $100.00 on
the screen, but by the time your order is filled it's $100.05. It comes from:

- the **spread**: the gap between the highest price a buyer will pay (the *bid*) and the lowest a seller
  will accept (the *ask*). You buy at the ask and sell at the bid.
- the price moving while your order travels.
- your own order pushing the price, if it's large compared with how much trades.

It's measured in **basis points** (bps): 1 bp is 0.01%. Strategy Lab's default is **5 bps per fill**: on
a $100 share, you pay 5 cents more when buying and get 5 cents less when selling.

## Why it adds up

A round trip (buy then sell) at 5 bps each way plus $2 commission costs about 0.1% plus $2. That's
nothing for a rule that trades twice a year. For a rule that trades twice a week, it's over 10% a year
in costs before it makes a penny.

| Trades a year | Cost at ~0.1% per round trip |
| --- | --- |
| 4 | ~0.4% |
| 50 | ~5% |
| 200 | ~20% |

The more often a strategy trades, the bigger the edge it needs just to break even.

## Taxes

Strategy Lab doesn't model taxes, but they matter in real life. In the US, gains on shares held a year
or less are taxed as ordinary income; held longer, at a lower long-term rate (outside tax-advantaged
accounts like an IRA or 401(k)). A busy strategy in a normal account pays the higher rate on almost
everything. The glossary's *short-term tax* entry explains more.

## Try it in Strategy Lab

1. Open a strategy's **Costs** and set slippage to 0 and commission to 0. Run it. Then set them back and
   run again. How much of the result was free trading?
2. Compare **Trades** on two results: the busier strategy needs to clear a higher bar.

## Check yourself

:::check A rule makes 0.15% per trade before costs and trades 100 times a year. Is it any good?
After roughly 0.1% in costs per round trip, it keeps about 0.05% per trade: about 5% a year, before tax,
with a lot of work. Holding SPY may well beat it.
:::

Next: [Overfitting and the test period](overfitting.md).
