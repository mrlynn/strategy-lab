---
title: "Momentum: RSI and MACD"
description: Two of the most-quoted indicators, what they actually measure, and why "oversold" doesn't mean "about to rise".
section: Charts and signals
order: 3
level: Intermediate
minutes: 7
---

**Momentum** is the idea that prices that have been rising tend to keep rising for a while, and falling
ones keep falling. Indicators like RSI and MACD try to measure how strong a move is.

## RSI: how fast it rose or fell

The **Relative Strength Index** (RSI) compares the size of recent up days with recent down days, usually
over 14 days, on a scale of 0 to 100.

- **Above 70**: it rose fast recently. Often called *overbought*.
- **Below 30**: it fell fast recently. Often called *oversold*.
- Around 50: no strong push either way.

The names are misleading. "Oversold" doesn't mean it must bounce. In a strong downtrend RSI can sit
below 30 for weeks while the price keeps falling, and in a strong uptrend it can stay above 70 for
months. RSI describes the recent past; it doesn't predict.

A classic rule to test: **buy dips in an uptrend**. Buy when RSI drops below 30 *while* the price is
above its 200-day average (so the bigger trend is still up). Strategy Lab has this as a one-click rule
on every stock page.

## MACD: two averages racing

**MACD** (*moving average convergence divergence*) is the gap between a fast EMA (12 days) and a slow
one (26 days), plus a **signal line**: a 9-day average of that gap.

- MACD above zero: the short-term average is above the long-term one (upward push).
- MACD crossing above its signal line: the push is strengthening. Crossing below: weakening.
- The **histogram** bars show the distance between MACD and its signal line.

MACD is a moving-average crossover in disguise, so it shares the same strengths and weaknesses: decent
in trends, whipsawed in choppy markets.

## Indicators are inputs, not answers

Every indicator is just arithmetic on past prices. None knows the future. The only way to know whether
"buy when RSI < 30" means anything is to write it as a rule and test it on years it wasn't tuned on,
after costs, against holding the market.

## Try it in Strategy Lab

1. Tick **RSI** and **MACD** under the stock chart. Hover them for the one-line explanations.
2. Run **Buy dips in an uptrend** from a stock page's rules to try.
3. In the rule builder, try an RSI threshold of 25 instead of 30. Does the test period agree with the
   training period?
4. Ask AI: "What happened after RSI dropped below 30 on SPY before?" It answers from the app's own
   pattern counts, with citations.

## Check yourself

:::check RSI is 22. Is the stock about to rise?
Not necessarily. It fell fast recently. In a downtrend, low RSI can last. Test it rather than assume.
:::

:::check MACD and a 12/26-day EMA crossover rule: how different are they?
Very similar. MACD crossing zero is exactly the 12-day EMA crossing the 26-day EMA.
:::

Next: [Volatility bands: Bollinger Bands and ATR](volatility-bands.md).
