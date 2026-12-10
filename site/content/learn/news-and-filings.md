---
title: News, filings and insider trades
description: Which company filings matter, what an insider buying their own stock might mean, and how to read news without overreacting.
section: Research and the real world
order: 1
level: Intermediate
minutes: 7
---

## News moves prices, but it's already priced in fast

By the time you read a headline, professional traders and their computers have usually acted on it. A
stock jumping 8% on great earnings has already jumped. The useful question is rarely "is this good
news?" but "**is it better or worse than people expected?**", and "**does it change the long-term
story?**"

## Company filings: the primary source

US public companies must file reports with the **SEC** (Securities and Exchange Commission). They're free
on the SEC's EDGAR system, and Strategy Lab reads them for your stocks:

| Filing | What it is | Why care |
| --- | --- | --- |
| **10-K** | The yearly report: the business, risks, full financial statements | The most complete picture of a company |
| **10-Q** | The quarterly report | Sales and profit trends each quarter |
| **8-K** | "Something important happened": a deal, a CEO leaving, results, a lawsuit | Often the news behind a big move |
| **Form 4** | An insider bought or sold shares | Within two business days of the trade |
| **Form 144** | An insider plans to sell restricted shares | A heads-up of selling to come |
| **13D / 13G** | Someone now owns more than 5% | A big new holder, sometimes an activist |

## Insider trades

**Insiders** are a company's officers, directors and biggest holders. When they trade their own company's
stock they must report it on Form 4.

- **Insider buying** is the interesting one. People sell for many reasons (a house, taxes, spreading out
  their money), but they usually buy for one: they think the price will rise. Several insiders buying
  with their own cash is worth noticing.
- **Insider selling** is common and often planned months ahead (a *10b5-1 plan*). One sale usually means
  little.
- Stock that comes from pay (options exercised, awards vesting) isn't a decision about the price.

Strategy Lab reads Form 4 line by line and separates real buys and sells from these.

## How the lab reads the news for you

For each news item and filing, the local AI writes a plain summary, whether it leans good or bad for the
stock, how big and how long the effect might be, how sure it is, and **the case against**. A per-stock
roll-up gives "what a buyer would be betting on" and "what a seller would worry about". It never says to
buy or sell, and numbers it writes that aren't in the source are flagged.

Treat it as a fast first read. For anything that matters, open the filing.

## Try it in Strategy Lab

1. Set `SEC_CONTACT_EMAIL` (see [SEC EDGAR](docs:sec-edgar.md)), then open a stock's **News**.
2. Filter to insider trades. Are insiders buying, selling, or just receiving shares as pay?
3. Read the roll-up's two sides and decide which you find more convincing, before looking at the price.

## Check yourself

:::check A CEO sells 5% of their shares. Bad sign?
Not necessarily. Check whether it's under a pre-arranged plan, whether it's to cover tax on vested
shares, and what the other insiders are doing. One sale says little.
:::

:::check Earnings came out at 4:05 PM and the stock is up 9% after hours. Can you still profit from the news?
Probably not from the news itself: it's already in the price. Whether the move continues is a separate,
much harder question.
:::

Next: [What Congress trades can tell you](congress-trades.md).
