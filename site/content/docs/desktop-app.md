---
title: Desktop app
description: Build and install the double-click Strategy Lab app for Mac, Windows or Linux.
section: Install the stack
order: 7
---

Strategy Lab can run as a normal desktop app: double-click it and it starts the web app and the worker,
opens its own window, and stops both when you quit. It works the same way on a Mac, Windows and Linux.

Do the setup first (the [quick start](quick-start.md) or the guides before this one). The app uses the
same folder, `.env.local` and MongoDB as `npm run dev`.

## Build and install

In the Strategy Lab folder:

```sh
npm run app:install
```

It takes a few minutes, quits a running copy first, and puts the app here:

:::os
@mac
**Applications** (`/Applications/Strategy Lab.app`). Open it from Launchpad, Spotlight or the
Applications folder.
@windows
`%LOCALAPPDATA%\Programs\Strategy Lab`, with Start menu and desktop shortcuts. No admin rights needed.

There's no code-signing certificate, so the first time Windows SmartScreen may say it "protected your
PC". Choose **More info**, then **Run anyway**. Windows remembers.
@linux
`~/.local/share/strategy-lab`, with an entry and icon in your applications menu.

On Ubuntu 24.04 and later, Ubuntu restricts the window sandbox the app uses, so the installer makes its
small `chrome-sandbox` helper owned by root. It asks for your password once. If you'd rather do it
yourself, it prints the two commands.
:::

Sign in in its window the first time, the same way as in a browser.

## How it behaves

- **It runs the code in your folder.** It doesn't carry its own copy. After a `git pull`, the next launch
  notices the new code and rebuilds (about a minute, with a message in the window). Rerun
  `npm run app:install` only if you move the folder or the update says `apps/desktop` changed.
- **MongoDB must be running.** If it isn't, the app says so, says how to start it on your computer, and
  offers **Try again**.
- **Port**: it uses port 3000 when it's free. If `npm run dev` already has it, the app picks another, so
  both can run at once.
- **Closing the window**: on a Mac it keeps running in the background, like Mail; quit with
  <kbd>⌘</kbd> <kbd>Q</kbd>. On Windows and Linux, closing the window quits (unless the tray
  ticker below is on).
- **Ticker in the menu bar** (optional, off by default): switch it on in **Settings > Price
  ticker**. On a Mac the ticker's prices slide across the menu bar next to a small flask icon (or
  show one stock at a time), even with the window closed; click it for every price, pause it, or
  open a stock. It holds still while the pointer is over it, the screen is locked or the Mac
  sleeps. Windows and Linux can't show moving text in the tray, so there it's a tray icon: hover
  for a line of prices, click for the full list, and closing the window keeps the app running in
  the tray (choose **Quit** there to stop it).
- **Help menu**: **Open in Browser**, **Show Logs**, and **Restart Server and Worker** (use it after
  editing `.env.local`). Settings is under the app menu on a Mac (<kbd>⌘</kbd> <kbd>,</kbd>) and under
  **File** elsewhere (<kbd>Ctrl</kbd> <kbd>,</kbd>).

## Logs

| Computer | Where |
| --- | --- |
| Mac | `~/Library/Logs/Strategy Lab` |
| Windows | `%APPDATA%\Strategy Lab\logs` |
| Linux | `~/.config/Strategy Lab/logs` |

## Which Node.js it uses

The app runs the server and worker with the same `node` you used for `npm run app:install` (it remembers
the path), so it behaves exactly like `npm run dev`, even with nvm. If that one is gone, it looks in the
usual places, and otherwise uses the Node built into the app. Nothing to set up.

## Other commands

| Command | Does |
| --- | --- |
| `npm run app:build` | Builds the app without installing it (into `apps/desktop/dist/`) |
| `npm run app` | Runs it straight from the code, for working on the app itself |

## Problems

- **"MongoDB isn't answering"**: start MongoDB (see [MongoDB](mongodb.md)), then **Try again**.
- **It opens an old version**: quit it completely and open it again; it rebuilds when the code changed.
  Still old? **Help › Show Logs**.
- **"The app expects the repo at …"**: you moved the folder. Run `npm run app:install` from the new place.
