---
title: All data feeds
description: Every source of prices, news, filings and Congress reports, which need a key, and which you can skip.
section: Data feeds and keys
order: 1
---

Everything Strategy Lab shows comes from free sources. Only Alpaca is needed in practice (without it
there are no prices); everything else adds a feature and can be added any time. Rerun `npm run setup`
to add a key, or put it in `.env.local` yourself and restart.

| Source | Gives | Key | Needed? | Guide |
| --- | --- | --- | --- | --- |
| Alpaca | Daily prices, splits, dividends, ticker list, news, live prices, Bitcoin | Free account | Yes, in practice | [Alpaca](alpaca.md) |
| Tiingo | Price cross-check, company descriptions | Free token | No | [Tiingo](tiingo.md) |
| SEC EDGAR | Company filings, insider trades | Your email, no sign-up | No | [SEC EDGAR](sec-edgar.md) |
| Finnhub | Extra headlines, earnings dates, backup live prices | Free key | No | [Finnhub](finnhub.md) |
| House Clerk and Senate eFD | Congress members' stock trade reports | None | No | [Congress data](congress.md) |
| Congress.gov | The few member photos missing elsewhere | Free key | No | [Congress data](congress.md) |
| FRED | Index levels, Treasury yields, VIX, oil, the dollar | None | No | Built in |
| nvstly/icons | Company logos | None | No | Built in |
| Ollama | Local AI model | None | No | [Local AI](ollama.md) |
| Anthropic | Claude, a paid cloud AI model | Paid key | No | [Claude](claude.md) |

## What you get at each level

**Just Alpaca**: backtests, play money, Today, My stocks, research pages, the screener, the Market page,
the trading desk and scanner, news articles and Congress trades (those need no key).

**Add an SEC email**: SEC filings and insider trades in News, read line by line.

**Add Ollama**: Ask AI, Test a hunch, the morning briefing, the Market page's story and the local AI's
reading of each news item.

**Add Finnhub**: about a year of extra headlines, earnings dates on the Market page, and more live prices
on the scrolling ticker.

## Personal use only

Strategy Lab is a one-person tool, and several of these sources don't allow republishing their data.
Keep what you download on your own computer. The [data sources reference](data-sources.md) lists each
source's terms and limits.
