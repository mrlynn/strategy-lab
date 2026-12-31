---
title: What you need
description: The pieces of Strategy Lab, the accounts to make, and what your computer needs, before you install anything.
section: Getting started
order: 1
---

Strategy Lab is an app you run on your own computer. There's no website to sign up for: you download
the code, a setup wizard installs what's missing, and the app opens in your browser (or in its own
window, if you build the desktop app).

## Your computer

| | Needed | Better |
| --- | --- | --- |
| System | macOS, Windows 10 or 11, or Linux (Ubuntu, Debian, Fedora…) | Used daily on a Mac with Apple silicon. The setup and the app are tested automatically on Windows and Ubuntu |
| Memory | 8 GB | 16 GB or more if you want Ask AI; 48 GB runs the best local model |
| Disk | About 3 GB for the code, libraries and ten years of prices | 40 GB more for the largest AI model |
| Internet | Any connection; the first price download is small | |

The app only needs to be running for the evening price download to happen. If the computer was asleep,
it catches up the next time you start it.

## The pieces

Strategy Lab is a few ordinary programs that work together. You don't need to know how they work to
use it, but it helps to know their names when the guides mention them.

```text
   Your browser or the desktop app
              │
              ▼
   ┌──────────────────────┐   writes "jobs"   ┌──────────────────────┐
   │  Web app (Next.js)   │ ───────────────▶  │  Worker (Node.js)    │
   │  pages, charts,      │                   │  downloads prices,   │
   │  Ask AI              │ ◀─── results ──── │  news, runs tests    │
   └─────────┬────────────┘                   └─────────┬────────────┘
             │                                          │
             ▼                                          ▼
   ┌───────────────────────────────────────────────────────────────┐
   │  MongoDB: prices, your stocks, strategies, results, settings  │
   └───────────────────────────────────────────────────────────────┘
             │                                          │
   Ollama (local AI, optional)          Free data services on the internet:
                                        Alpaca, SEC, House/Senate, FRED, ...
```

| Piece | What it does | Needed? | Guide |
| --- | --- | --- | --- |
| Git | Downloads the code and its updates | Yes | [Git and Node.js](git-and-node.md) |
| Node.js 22+ | Runs the web app, the worker and the setup scripts | Yes | [Git and Node.js](git-and-node.md) |
| npm packages | The libraries the app is built from (about 1 GB) | Yes | [Get the code](get-the-code.md) |
| MongoDB | The database, on your computer or in MongoDB Atlas | Yes | [MongoDB](mongodb.md) |
| Sign-in | Keeps the app private to you: a password, Google or GitHub | Yes | [Sign-in](sign-in.md) |
| The worker | Background program for downloads and backtests | Yes, starts with the app | [The worker](worker.md) |
| Alpaca account | Free daily prices and news | Strongly recommended | [Alpaca](alpaca.md) |
| Ollama + a model | Free local AI for Ask AI and news readings | Optional | [Local AI](ollama.md) |
| Other keys | Tiingo, Finnhub, SEC email, Congress.gov, Claude | Optional | [All data feeds](data-feeds.md) |
| Desktop app | A double-click app for Mac, Windows or Linux | Optional | [Desktop app](desktop-app.md) |

## Accounts to make

All free, all a few minutes each. The wizard opens each sign-up link for you at the right moment.

| Account | Why | Time |
| --- | --- | --- |
| [GitHub](https://github.com/signup) | Optional: only if you want to sign in with GitHub (the code downloads without an account) | 2 min (skip if you have one) |
| Google or GitHub OAuth app | Only if you sign in with Google or GitHub instead of a password | 2 to 5 min |
| [Alpaca](https://app.alpaca.markets/signup) | Daily prices for every US stock and fund since 2016 | 5 min |
| [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) | Only if you'd rather keep the database in the cloud than on your computer | 5 min |

Optional extras (Tiingo, Finnhub, Congress.gov) take a minute each, and you can add them later.

## What it costs

Nothing, with one optional exception. Every data source has a free plan or is public. The only paid
option is letting Ask AI use Claude instead of the free local model: off by default, with a monthly
limit you set ($5 to start). See [Claude](claude.md).

:::note Strategy Lab never trades
It reads prices and reports what rules would have done. It has no way to place an order, real or pretend,
on any account. The Alpaca account it uses is a "paper trading" (play money) account, and only for its
price data.
:::

## Next

Ready? The [quick start](quick-start.md) has you running in three commands.
