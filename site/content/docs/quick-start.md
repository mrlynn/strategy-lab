---
title: Quick start
description: Install and start Strategy Lab with the bootstrap script and the setup wizard, on Mac, Windows or Linux.
section: Getting started
order: 2
---

This is the fast way: a bootstrap script installs Node.js if you don't have it, then hands over to the
setup wizard, which does everything else and tests each key as you enter it. Plan on 20 to 30 minutes,
most of it spent making free accounts.

## 1. Open a terminal

:::os
@mac
Open **Terminal** (press <kbd>⌘</kbd> <kbd>Space</kbd>, type `Terminal`, press <kbd>Return</kbd>).
@windows
Open **PowerShell** (press the Windows key, type `PowerShell`, press <kbd>Enter</kbd>). A normal
window is fine; you don't need "Run as administrator".

No Git yet? Install it first, then close PowerShell and open a new window:

```powershell
winget install Git.Git
```
@linux
Open your terminal. If `git --version` says it isn't installed:

```sh
sudo apt install git        # Debian, Ubuntu
sudo dnf install git        # Fedora
```
:::

## 2. Download and run the wizard

:::os
@mac
```sh
git clone https://github.com/mrlynn/strategy-lab.git
cd strategy-lab
./scripts/bootstrap.sh
```

The first time on a new Mac, `git` asks to install Apple's command line tools: say yes, wait for it
to finish, and run the `git clone` line again. The bootstrap script then offers to install Homebrew
(the usual Mac installer for developer tools) and Node.js 22, asking before each.
@windows
```powershell
git clone https://github.com/mrlynn/strategy-lab.git
cd strategy-lab
powershell -ExecutionPolicy Bypass -File scripts\bootstrap.ps1
```

The bootstrap script installs Node.js with `winget` if it's missing (asking first). The
`-ExecutionPolicy Bypass` part lets this one script run; it doesn't change any setting.
@linux
```sh
git clone https://github.com/mrlynn/strategy-lab.git
cd strategy-lab
./scripts/bootstrap.sh
```

If Node.js 22 or newer is missing, the bootstrap script offers to install it with
[nvm](https://github.com/nvm-sh/nvm), which needs no `sudo`.
:::

Already have Node.js 22 or newer? Skip the bootstrap script and run the wizard directly:

```sh
npm run setup
```

## 3. Answer the wizard

The wizard has nine steps. For each one it explains what it's for, opens a link if you need an
account, asks for the value, and tests it on the spot. You'll go through:

1. **Tools**: checks Node.js, git and your memory.
2. **Libraries**: runs `npm install` (about 1 GB, a few minutes).
3. **Database**: installs and starts MongoDB on your computer, or takes an Atlas connection string.
4. **Sign-in**: makes a secret and sets up how you sign in: a user name and password (quickest),
   Google or GitHub.
5. **Prices**: walks you through a free Alpaca account. Optional Tiingo token.
6. **News and Congress**: SEC contact email, Finnhub and Congress.gov keys, all optional.
7. **Ask AI**: offers to install Ollama and the model that fits your memory. Optional.
8. **Database setup**: creates the collections and indexes.
9. **First prices and app**: downloads 13 funds' prices since 2016 and offers to build the desktop app.

Press <kbd>Enter</kbd> to skip anything optional; you can rerun the wizard any time to add it. The
[setup wizard](setup-wizard.md) guide covers each step in detail.

## 4. Start it

```sh
npm run dev
```

Open <http://localhost:3000> and sign in the way you chose. The app opens on **Start here**, which
walks you through four short steps: add the stocks you own, start a play-money pot, follow a simple
rule, and read the routine. See [your first hour](first-hour.md).

To stop it, press <kbd>Ctrl</kbd> <kbd>C</kbd> in the terminal.

:::tip Prefer a normal app?
`npm run app:install` builds a double-click Strategy Lab app for your Applications folder, Start menu
or applications menu. It starts the web app and worker for you. See [Desktop app](desktop-app.md).
:::

## 5. Check it

```sh
npm run doctor
```

This tests every setting and key without changing anything. A green tick on every "Needed" line means
you're set. See [npm run doctor](doctor.md).

## Something went wrong?

Run `npm run doctor` first: it says what's wrong in plain words. Then see
[troubleshooting](troubleshooting.md), or rerun `npm run setup`, which keeps everything that already
works and only asks about what's missing.
