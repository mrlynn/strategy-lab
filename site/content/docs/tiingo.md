---
title: Tiingo
description: An optional free token for a second opinion on prices and short company descriptions.
section: Data feeds and keys
order: 3
---

[Tiingo](https://www.tiingo.com) is an independent price source. With a free token, Strategy Lab uses it
for two things:

- **A second opinion on prices**: `npm run data:check` compares stored raw and adjusted prices with
  Tiingo's, so a bad split or dividend shows up.
- **Company descriptions**: a short paragraph on each stock's page.

## Get the token

1. Sign up at <https://www.tiingo.com>.
2. Open <https://www.tiingo.com/account/api/token> and copy your token.

```env
TIINGO_API_TOKEN=...
```

`npm run doctor` checks it.

## Limits on the free plan

500 different tickers a month, 50 requests an hour, 1,000 a day. The free plan is for personal,
non-commercial use. Tiingo's news isn't on the free plan, so Strategy Lab doesn't use it.
