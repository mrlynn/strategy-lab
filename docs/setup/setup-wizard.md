# The setup wizard

`npm run setup` is a step-by-step setup program that runs in your terminal. It installs what it can,
explains every key it asks for with a link to get it, tests each one on the spot, and writes your
settings file. It needs nothing but Node.js, so it runs before anything else is installed.

```sh
npm run setup
```

## How it behaves

- **It asks before installing anything**: MongoDB, Ollama, an AI model, the desktop app.
- **Rerunning is safe.** Everything already set up is tested and kept. Press <kbd>Enter</kbd> to keep a
  value you set before.
- **Secrets stay on your computer.** Keys are typed hidden and shown only as `…abcd`. Each is only ever
  sent to the service it belongs to (your Alpaca key goes only to Alpaca, and so on) to test it. They're
  saved only to `.env.local` in the Strategy Lab folder. That file never goes to GitHub, and on a Mac or
  Linux only your user can read it.
- **Your old settings are backed up** to `.env.local.backup-<date>` before the first change.
- **Each step saves as it finishes**, so you can stop with <kbd>Ctrl</kbd> <kbd>C</kbd> and carry on later.

## The nine steps

| Step                    | What happens                                                                                             | Needed?              |
| ----------------------- | -------------------------------------------------------------------------------------------------------- | -------------------- |
| 1. Tools                | Checks Node.js 22+, git, Homebrew (Mac) or winget (Windows), and how much memory you have                | Yes                  |
| 2. Libraries            | Runs `npm install` (about 1 GB, a few minutes)                                                           | Yes                  |
| 3. Database             | MongoDB on this computer or a free Atlas cluster; offers to install and start it; tests the connection   | Yes                  |
| 4. Sign-in              | Makes `AUTH_SECRET`, then sets up a password, Google or GitHub sign-in and tests it                      | Yes                  |
| 5. Prices               | Walks you through a free Alpaca paper trading account and tests the keys; optional Tiingo                | Strongly recommended |
| 6. News and Congress    | SEC contact email, Finnhub key, Congress.gov key                                                         | Optional             |
| 7. Ask AI               | Checks Ollama, offers to install it, suggests and downloads a model for your memory; optional Claude key | Optional             |
| 8. Database setup       | Runs `npm run db:setup` to create collections and indexes                                                | Yes                  |
| 9. First prices and app | Downloads 13 funds since 2016 (`npm run data:backfill`) and offers to build the desktop app              | Recommended          |

### 1. Tools

Checks that Node.js is version 22 or newer, that git is there, and on a Mac that Homebrew is
installed (on Windows, `winget`). It also reads how much memory your computer has, which it uses in
step 7 to pick an AI model that fits.

### 2. Libraries

Runs `npm install` in the Strategy Lab folder. This downloads every library the web app, worker and
desktop app use, about 1 GB the first time. See [Get the code](manual-setup.md).

### 3. Database

Asks whether you want MongoDB on this computer (free, recommended) or in MongoDB Atlas (free cloud
cluster).

- **On this computer**: if MongoDB isn't running, it offers to install and start it: Homebrew on a Mac,
  winget on Windows (as a Windows service), or Docker on any system that has it. Otherwise it links to
  MongoDB's install guide for your system.
- **Atlas**: it asks for the `mongodb+srv://…` connection string.

Either way it connects and pings the database before going on. See [MongoDB](manual-setup.md).

### 4. Sign-in

Strategy Lab only lets one account in: yours. The wizard makes a random `AUTH_SECRET`, then asks how
you want to sign in:

- **A user name and password** (quickest): you type a password twice and only its hash is saved.
  Change it later with `npm run password`.
- **Google**: asks your Google email and walks you through a Google OAuth client, testing its ID and
  secret with Google before saving.
- **GitHub**: asks your GitHub user name (and checks it exists), then walks you through a GitHub
  OAuth app, testing its ID and secret with GitHub before saving.

You can add more than one; rerun the wizard to add another later. See
[Sign-in](manual-setup.md#sign-in).

### 5. Prices

Walks you through a free Alpaca account, step by step, and tests the keys against Alpaca. Then offers
the optional Tiingo token for a second opinion on prices. See [Alpaca](data-sources.md) and
[Tiingo](data-sources.md).

### 6. News and Congress

All optional, all free:

- **SEC contact email**: turns on SEC filings and insider trades in News. No sign-up.
- **Finnhub key**: extra headlines and earnings dates.
- **Congress.gov key**: the few Congress member photos missing from the public collection.

See [all data feeds](data-sources.md).

### 7. Ask AI

Checks whether [Ollama](https://ollama.com) is running. If not, it offers to install it (Homebrew on a
Mac, winget on Windows, Ollama's installer on Linux). Then it suggests the best model for your memory
and offers to download it. Finally it asks for an optional, paid Claude key. See [Local AI](configuration.md)
and [Claude](configuration.md).

### 8. Database setup

Runs `npm run db:setup`, which creates the collections (tables) and indexes Strategy Lab uses. Safe to
run again after any update.

### 9. First prices and app

Downloads daily prices since 2016 for 13 broad and sector funds (SPY, QQQ, IWM, DIA and the sector
funds). This takes about a minute. Then it offers to build and install the
[desktop app](desktop-app.md).

## When it's done

```sh
npm run dev
```

Open <http://localhost:3000> and sign in. Check the setup any time with [npm run doctor](doctor.md).

## Doing it by hand instead

Every step is also documented on its own, for when you want to understand what happened or the wizard
doesn't fit your setup. Start with [Git and Node.js](manual-setup.md) and follow the **Install the
stack** guides in order.
