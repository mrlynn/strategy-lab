---
title: SEC EDGAR (filings)
description: Turn on company filings and insider trades in News by setting a contact email. No sign-up.
section: Data feeds and keys
order: 4
---

The SEC's [EDGAR](https://www.sec.gov/os/accessing-edgar-data) system has every public company's
filings. With it on, News shows, for each stock you follow:

- **8-K** event reports (something important happened)
- **10-Q** and **10-K** quarterly and yearly reports
- share sales, big-holder reports and **Form 144** planned insider sales
- **Form 4** insider trades, read line by line: who bought or sold, how much, at what price

The local AI then reads each one: a plain summary, whether it leans good or bad, and the case against.

## Turn it on

There's no account or key. The SEC asks every program to identify itself with a contact email in each
request, so it can get in touch if something goes wrong:

```env
SEC_CONTACT_EMAIL=you@example.com
```

Without it, filings are skipped and news articles still work.

## Limits

No more than 10 requests a second; Strategy Lab stays well under. It's public government data.
