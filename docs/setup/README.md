# Setting up Strategy Lab

This guide takes you from nothing to a running Strategy Lab on your own computer. Most of it is
automated: a setup wizard installs what it can, asks for each key with a link to get it, tests the
key on the spot, and writes your settings file for you.

Strategy Lab is built for a Mac. Linux works too (everything except the Mac app). Windows is
untested.

## The short version

```sh
git clone https://github.com/mrlynn/strategy-lab.git
cd strategy-lab
./scripts/bootstrap.sh     # brand-new Mac: installs Homebrew and Node.js if missing, then runs the wizard
# or, if you already have Node.js 22 or newer:
npm run setup
```

Then start it:

```sh
npm run dev                # open http://localhost:3000 and sign in with GitHub
```

Plan on 20 to 30 minutes the first time, most of it spent creating three free accounts (GitHub
OAuth app, Alpaca, and optionally a few others). Downloading a local AI model can take longer on a
slow connection, and you can skip it.

Check everything at any time, without changing anything:

```sh
npm run doctor
```

## What the wizard does

| Step                        | What happens                                                                                                                                                 | Needed?                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| 1. Tools                    | Checks Node.js 22+, git, Homebrew (Mac) and how much memory the computer has.                                                                                | Yes                                               |
| 2. Libraries                | Runs `npm install` (about 1 GB, a few minutes).                                                                                                              | Yes                                               |
| 3. Database                 | Uses MongoDB on this computer, or a free MongoDB Atlas cluster. On a Mac with Homebrew it offers to install and start MongoDB for you. Tests the connection. | Yes                                               |
| 4. Sign-in                  | Makes a random `AUTH_SECRET`, asks for your GitHub user name, walks you through creating a GitHub OAuth app, and tests its ID and secret.                    | Yes                                               |
| 5. Prices                   | Walks you through a free Alpaca paper trading account and tests the keys. Optional Tiingo token.                                                             | Strongly recommended: no prices means empty pages |
| 6. News and Congress        | SEC contact email, Finnhub key, Congress.gov key.                                                                                                            | Optional                                          |
| 7. Ask AI                   | Checks Ollama, offers to install it, and suggests (and downloads) the model that fits your memory. Optional paid Claude key.                                 | Optional                                          |
| 8. Database setup           | Runs `npm run db:setup` to create the collections and indexes.                                                                                               | Yes                                               |
| 9. First prices and Mac app | Downloads 13 funds' prices since 2016 (`npm run data:backfill`), and offers to build the Mac app.                                                            | Recommended                                       |

Rules the wizard follows:

- **It asks before installing anything** (MongoDB, Ollama, a model, the Mac app).
- **Rerunning is safe.** Everything already set up is tested and kept; press Enter to keep a value.
- **Secrets never leave your computer** except to the service they belong to (your Alpaca key is
  only ever sent to Alpaca, and so on). They're typed hidden, shown only as `…abcd`, and saved
  only to `.env.local` in the repo folder. That file is in `.gitignore`, so it never goes to GitHub,
  and it's readable only by you (`chmod 600`).
- **Your old settings are backed up** to `.env.local.backup-<date>` before the first change.
- Each step saves as it finishes, so you can stop with Ctrl+C and pick up later.

## The pieces, in plain words

```
   Your browser or the Mac app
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

- **Web app** (`apps/web`): everything you see. Built with Next.js and Material UI.
- **Worker** (`apps/worker`): a background program that does the slow work, such as downloading
  prices every evening, reading news and running backtests. `npm run dev` starts both.
- **MongoDB**: the database. It can live on your computer (free, recommended) or in MongoDB Atlas.
- **Ollama**: runs an AI model on your computer for Ask AI and news readings. Optional.
- **Mac app** (`apps/desktop`): a double-click app that starts the web app and worker for you.

## The rest of this guide

| Page                                          | Read it when                                                                                                     |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [The setup wizard](setup-wizard.md)           | You want to know what each of the nine steps asks for, and how to rerun it safely.                               |
| [npm run doctor](doctor.md)                   | You want to check your setup, or read what a doctor result means.                                                |
| [Your first hour](first-hour.md)              | You just signed in for the first time and want a guided tour.                                                    |
| [Updating](updating.md)                       | You want the latest version.                                                                                     |
| [Manual setup](manual-setup.md)               | You want to do every step by hand, or the wizard can't (Linux, unusual setups). Also: updating after `git pull`. |
| [Settings file reference](configuration.md)   | You want to know what a line in `.env.local` does.                                                               |
| [Data sources](data-sources.md)               | You want to know where each number comes from, what's free, the limits and the terms.                            |
| [Worker and nightly jobs](worker-and-jobs.md) | You want to know what runs in the background and when.                                                           |
| [Mac app](mac-app.md)                         | Building, installing and updating the double-click app.                                                          |
| [Troubleshooting](troubleshooting.md)         | Something doesn't work.                                                                                          |
