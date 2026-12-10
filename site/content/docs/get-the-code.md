---
title: Get the code
description: Clone the Strategy Lab repository and install its npm packages.
section: Install the stack
order: 2
---

## Clone the repository

Pick a folder to keep it in (the guides use `~/code`, but anywhere works) and clone it:

```sh
mkdir -p ~/code && cd ~/code
git clone https://github.com/mrlynn/strategy-lab.git
cd strategy-lab
```

On Windows, `cd $HOME` first and leave out the `mkdir` line if you like; PowerShell understands the
same `git` and `cd` commands.

:::warning Remember where it is
The desktop app runs the code from this folder. If you move the folder later, run
`npm run app:install` again from the new place.
:::

## Install the npm packages

```sh
npm install
```

This installs every library for every part of Strategy Lab at once. It downloads about 1 GB the first
time and takes a few minutes. It's safe to run again any time.

### What's in the folder

Strategy Lab is one repository with several parts, which npm calls *workspaces*:

| Folder | What it is |
| --- | --- |
| `apps/web` | The web app: every page you see. Next.js and Material UI. |
| `apps/worker` | The background worker: downloads, nightly jobs, backtests. |
| `apps/desktop` | The double-click desktop app (Electron). |
| `packages/engine` | The backtest engine. Pure TypeScript with no network or database access, so every run is reproducible. |
| `packages/db` | Database connection, collections and the job queue. |
| `packages/shared` | Types and lists shared by the web app and worker (the S&P 500 list, the market calendar). |
| `scripts/setup` | The setup wizard and doctor. |
| `docs/setup` | The setup guides, in the repository. |

### If `npm install` fails

- **`EBADENGINE` or odd syntax errors**: Node.js is too old. `node -v` must say 22 or higher. See
  [Git and Node.js](git-and-node.md).
- **An error while building a package**: install the compilers: `xcode-select --install` on a Mac,
  `sudo apt install build-essential` on Linux. Then run `npm install` again.

## Next

[MongoDB](mongodb.md), the database.
