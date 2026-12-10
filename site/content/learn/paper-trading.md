---
title: Paper trading with play money
description: Running a strategy forward on new prices with pretend money, what to watch, and when to call it.
section: Testing ideas honestly
order: 6
level: Beginner
minutes: 5
---

## What paper trading is

**Paper trading** means following a strategy with pretend money, in real time, on prices nobody had seen
when you wrote the rules. It's the final exam after a backtest: no hindsight, no tuning, no peeking.

In Strategy Lab, a paper portfolio is a **play-money pot**: say, $10,000 that follows one or more
strategies. Every evening after new prices arrive, the pot checks its rules; any trades fill at the next
morning's open with the same costs as the backtest. Nothing is ever sent to a broker.

## What to watch

| Look at | Healthy sign |
| --- | --- |
| Pot value vs the same money in SPY | Roughly in line with what the backtest's test period suggested |
| Worst drop so far | Within what the backtest showed |
| Trades | Happening about as often as the backtest said |

The first few weeks mean very little. A strategy that trades a few times a year needs months before the
numbers say anything. Daily wiggles are noise; the line that matters is the pot against SPY over time.

## When to decide

Decide in advance, and write it down:

- **How long** you'll run it before judging (three months is a reasonable minimum).
- **What would make you stop**: for example, a drop much bigger than the backtest's worst.
- **What would make you keep it**: staying within a sensible band of the backtest's test-period results.

## And then real money?

Strategy Lab never places real trades. If you choose to trade an idea for real, do it at your broker,
with money you can afford to lose, and compare what you did against what the rules said. The **What I
own** page can import your broker's portfolio export so your real holdings sit next to everything else.

## Try it in Strategy Lab

1. **Start here** sets up a $10,000 pot with "Ride the strongest sectors" in one click.
2. Open **Play money** each week and compare the pot with SPY. Read the "What this page means" box.
3. Start another pot with a strategy you tested, or one that copies a politician's reported buys.

## Check yourself

:::check Your pot is down 4% after two weeks and SPY is down 1%. Stop it?
Too early to judge, unless 4% is outside what the backtest showed for a couple of weeks. Stick to the
rules you set before you started.
:::

Next: [News, filings and insider trades](news-and-filings.md).
