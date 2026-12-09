# Mac app

Strategy Lab can run as a normal Mac app: double-click it and it starts the web app and the worker,
opens its own window, and stops both when you quit.

## Build and install

Do the [setup](README.md) first (the app uses the same folder, `.env.local` and MongoDB). Then:

```sh
npm run app:install
```

This builds **Strategy Lab.app** and copies it into **Applications** (quitting a running copy
first). It takes a few minutes. Open it from Launchpad, Spotlight or the Applications folder, and
sign in with GitHub in its window the first time.

`npm run app:build` builds it without installing (into `apps/desktop/dist/`), and `npm run app`
runs it straight from the code, for working on `apps/desktop` itself.

## How it behaves

- **It runs the code in your checkout.** It doesn't carry its own copy. After a `git pull`, the
  next launch notices the new code and rebuilds (about a minute, with a message in the window).
  Rerun `npm run app:install` only if you move the folder or `apps/desktop` changes.
- **MongoDB must be running.** If it isn't, the app says so and offers **Try again**
  (`brew services start mongodb-community`).
- **Port:** it uses port 3000 when free. If `npm run dev` already has it, the app picks another
  port, so both can run at once.
- **Closing the window** keeps it running in the background, like Mail. Quit with ⌘Q to stop the
  server and worker.
- **Help menu:** Open in Browser, Show Logs (`~/Library/Logs/Strategy Lab`), and Restart Server and
  Worker (use it after editing `.env.local`).

## Node.js

The app runs the server and worker with Homebrew's `node` (`/opt/homebrew/bin` or
`/usr/local/bin`) when there is one, so it behaves exactly like `npm run dev`. Otherwise it uses the
Node built into the app. Nothing to set up either way. (`STRATEGY_LAB_NODE` in the app's
environment overrides the choice; it's rarely needed.)
