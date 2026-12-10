---
title: How a backtest stays honest
description: The rules the engine follows so a good result means the idea worked, not that the simulator was generous. In plain words.
section: Using Strategy Lab
order: 2
---

A **backtest** replays a trading rule over past prices to see what it would have done. It's easy to
build one that cheats without meaning to. Strategy Lab's engine is built so it can't.

## No peeking at tomorrow

The most common mistake is *look-ahead*: a rule that, without anyone noticing, uses information it
couldn't have had at the time.

- Rules are checked after each day's close, and orders fill at the **next** day's open. The engine checks
  every fill happens on a later day than its signal.
- Rules read prices through a view that refuses later days, and the rule format has no way to name
  tomorrow.
- Each indicator has a test proving its value on a given day doesn't change when later days are removed.
- A test changes every price after a cut-off day and checks that no earlier decision changes.

## Costs included

Every buy and sell pays **slippage** (getting a slightly worse price than the open, 0.05% by default) and
a **commission** ($1 a trade by default). A strategy that only works when trading is free shows up as
one that doesn't work.

## Training period and test period

Every run is split in two:

- The first 70% of trading days is the **training period** (*in-sample*): the stretch you're allowed to
  tinker on.
- The last 30% is the **test period** (*out-of-sample*): data you didn't tune on.

The result shows both side by side, next to simply holding the S&P 500. If the results collapse in the
test period, the idea was probably fitted to the past (*overfitting*), and the report says so. That's
the tool doing its job.

## Compared with doing nothing

Every result is compared with **buy and hold**: putting the same money in SPY (an S&P 500 fund) on day
one and leaving it. Many rules make money but less than that, with more work and more risk.

## Every trade visible

Each simulated trade is listed with why it bought and why it sold. The command-line version writes a
spreadsheet with every price, indicator and decision, so you can check the arithmetic yourself:

```sh
npm run backtest                  # a simple moving-average rule on SPY
npm run backtest -- golden-cross  # 50/200-day crossover with a 10% trailing stop
```

Reports land in `out/<name>/`: `report.md`, `trades.csv` and one `daily-<SYMBOL>.csv` per ticker.

## Same answer every time

Prices are stored as they traded and never overwritten; splits and dividends are applied when a test
runs, using only what was known by the run's data date. Each strategy change is a new numbered version,
and each run points at exactly one. Rerunning an old test gives the same trades.

## What it can't tell you

A backtest describes the past. Markets change, and a rule that worked for ten years can stop working.
Prices start in 2016, and the S&P 500 list is today's members, so screens over past years leave out
companies that dropped out (*survivorship bias*). Strategy Lab reports what rules would have done; it
doesn't recommend trades.
