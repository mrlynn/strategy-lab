---
title: Congress data
description: Where Politicians' trades come from, how long the first download takes, and the optional Congress.gov key for photos.
section: Data feeds and keys
order: 6
---

**Politicians' trades** lists the stock trades that members of Congress report under the STOCK Act.
It needs no key: it reads the two free, official sources directly.

- **House**: the House Clerk's yearly index and each electronically filed report's PDF. Paper reports
  are scanned images; they're listed with a link instead of read.
- **Senate**: the eFD site (`efdsearch.senate.gov`). The site asks visitors to accept its terms first:
  the data may not be used for commercial purposes, credit ratings or fundraising. The worker accepts
  them for personal use on each run.

## The first download

The first run reads this year's and last year's reports, a couple of thousand, and takes 20 to 40
minutes. It runs in the background; later runs only read new reports. It starts with the evening
download, or from **Check for new reports** on the Politicians' trades page. You can switch it off in
Settings.

After reading reports, it downloads prices (from Alpaca) for recently bought tickers and for people you
follow, so the copy tests work.

## Member details and photos

- Party, state and chamber come from the public-domain
  [congress-legislators](https://github.com/unitedstates/congress-legislators) data.
- Photos come from the public-domain [unitedstates/images](https://github.com/unitedstates/images)
  collection and are stored in your own database, so the app never loads them from another site.
- For the few members it lacks, a free Congress.gov key fills the gap:

1. Sign up at <https://api.data.gov/signup/> (it emails you the key).
2. Add it:

```env
CONGRESS_GOV_API_KEY=...
```

Without it, those few people show their initials. `npm run data:photos` fetches photos right away
(`-- --force` downloads them all again). New keys can take a few minutes to start working.

## Read the results carefully

Each person's copy test buys at the market open **after the report went public**, never on the trade
date, which nobody outside knew. Reports can come weeks after a trade. A good or bad result describes
the past and isn't evidence of anything about the person.
