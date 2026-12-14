# Desktop app (Mac, Windows, Linux)

Strategy Lab can run as a normal desktop app: double-click it and it starts the web app and the
worker, opens its own window, and stops both when you quit. It works the same way on a Mac, on
Windows and on Linux.

## Build and install

Do the [setup](README.md) first (the app uses the same folder, `.env.local` and MongoDB). Then, in
the repo folder:

```sh
npm run app:install
```

It takes a few minutes, quits a running copy first, and puts the app here:

| Computer | Where it goes                                                   | Open it from                                    |
| -------- | --------------------------------------------------------------- | ----------------------------------------------- |
| Mac      | **Applications** (`/Applications/Strategy Lab.app`)             | Launchpad, Spotlight or the Applications folder |
| Windows  | `%LOCALAPPDATA%\Programs\Strategy Lab` (no admin rights needed) | the Start menu, or the shortcut on your desktop |
| Linux    | `~/.local/share/strategy-lab`, plus a menu entry and icon       | your applications menu                          |

Sign in in its window the first time, the same way as in a browser.

`npm run app:build` builds it without installing (into `apps/desktop/dist/`), and `npm run app`
runs it straight from the code, for working on `apps/desktop` itself.

**Linux, Ubuntu 24.04 and later:** Ubuntu restricts the window sandbox Electron uses, so the
installer makes the app's small `chrome-sandbox` helper owned by root. It asks for your password
once (sudo). If you'd rather do it yourself, it prints the two commands.

**Windows:** there's no code-signing certificate (this is a private tool), so the first time
Windows SmartScreen may say it "protected your PC". Choose **More info › Run anyway**.

## How it behaves

- **It runs the code in your checkout.** It doesn't carry its own copy. After a `git pull`, the
  next launch notices the new code and rebuilds (about a minute, with a message in the window).
  Rerun `npm run app:install` only if you move the folder or `apps/desktop` changes.
- **MongoDB must be running.** If it isn't, the app says so, says how to start it on your kind of
  computer, and offers **Try again**.
- **Port:** it uses port 3000 when free. If `npm run dev` already has it, the app picks another
  port, so both can run at once.
- **Closing the window:** on a Mac it keeps running in the background, like Mail; quit with ⌘Q to
  stop the server and worker. On Windows and Linux, closing the window quits (unless the tray
  ticker below is on).
- **Ticker in the menu bar (optional, off by default):** switch it on in **Settings > Price
  ticker**. On a Mac the ticker's prices slide across the menu bar next to a small flask icon
  (or show one stock at a time), even with the window closed; click it for every price, pause it,
  or open a stock. It holds still while the pointer is over it, the screen is locked or the Mac
  sleeps. Windows and Linux can't show moving text in the tray, so there it's a tray icon: hover
  for a line of prices, click for the full list, and closing the window keeps the app running in
  the tray (choose **Quit** there to stop it).
- **Help menu:** Open in Browser, Show Logs, and Restart Server and Worker (use it after editing
  `.env.local`). Settings is under the app menu on a Mac (⌘,) and under **File** elsewhere
  (Ctrl+,).

Logs are here:

| Computer | Logs                          |
| -------- | ----------------------------- |
| Mac      | `~/Library/Logs/Strategy Lab` |
| Windows  | `%APPDATA%\Strategy Lab\logs` |
| Linux    | `~/.config/Strategy Lab/logs` |

## Node.js

The app runs the server and worker with the same `node` you used for `npm run app:install` (it
remembers the path), so it behaves exactly like `npm run dev`, even with nvm. If that one is gone,
it looks on the usual paths (Homebrew on a Mac, `Program Files\nodejs` on Windows, `/usr/bin` and
`/usr/local/bin` on Linux), and otherwise uses the Node built into the app. Nothing to set up
either way. (`STRATEGY_LAB_NODE` in the app's environment overrides the choice; it's rarely needed.)

## Custom app icon

The app uses Strategy Lab's **Chart in a Flask** icon. Its editable SVG, colors,
usage guidance and export instructions are in the [icon guide](../../apps/desktop/assets/ICON-GUIDE.md).

Run `npm run app:icons` on a Mac to create a standalone icon package without building or
restarting the app. The ZIP at `apps/desktop/build/Strategy-Lab-Mac-Icons.zip` includes
the `.icns`, PNG sizes, editable SVG, `.iconset`, Xcode asset catalog and standalone marks.
`npm run app:build` regenerates these assets automatically; use `npm run app:install`
to apply the new icon to the copy in Applications.
