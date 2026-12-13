---
title: Troubleshooting
description: Common problems and their fixes, from installing to sign-in, prices and the desktop app.
section: Reference
order: 6
---

Start with:

```sh
npm run doctor
```

It tests every setting and key and says what's wrong, without changing anything. To fix things step
by step, run `npm run setup` again: it keeps everything that works.

## Installing

**`npm install` fails with `EBADENGINE` or odd syntax errors.** Node is too old. `node -v` must say
22 or higher. `nvm install 22 && nvm use 22`, or `brew install node@22`, or on Windows
`winget install OpenJS.NodeJS.LTS`.

**`npm install` fails while building a package.** On a Mac, install Apple's command line tools:
`xcode-select --install`. On Linux, `sudo apt install build-essential`. Then try again.

**Windows: `running scripts is disabled on this system`.** PowerShell blocks scripts by default.
Run the bootstrap as `powershell -ExecutionPolicy Bypass -File scripts\bootstrap.ps1`, which
allows it for that one run only.

**Windows: `node` or `git` isn't found right after installing it.** Open a new PowerShell window;
the old one doesn't see newly installed programs.

**`npm run doctor` says packages are out of date.** Someone changed the package list (usually after
`git pull`). Run `npm install`.

## The app won't start

**`Invalid environment configuration` followed by a list of names.** Those lines in `.env.local`
are missing or malformed. The message names each variable; [the reference](configuration.md) says
what goes there. `npm run setup` fills them in.

**`Set both ALPACA_API_KEY_ID and ALPACA_API_SECRET_KEY, or neither.`** One Alpaca line is empty.

**`EADDRINUSE: address already in use :::3000`.** Something else is using port 3000, often another
`npm run dev`. Find it with `lsof -i :3000` (Windows: `netstat -ano | findstr :3000`) and stop it,
or quit the desktop app.

## MongoDB

**`connect ECONNREFUSED 127.0.0.1:27017`.** MongoDB isn't running.

- Mac: `brew services start mongodb-community`, then `brew services list` should show it as
  `started`. If it says `error`, look at `/opt/homebrew/var/log/mongodb/mongo.log` (Intel Macs:
  `/usr/local/var/log/mongodb/mongo.log`).
- Windows: open **Services**, find **MongoDB Server**, press **Start**, and set its startup type
  to Automatic. Its log is in `C:\Program Files\MongoDB\Server\<version>\log`.
- Linux: `sudo systemctl start mongod` (`journalctl -u mongod` for its log).
- Docker: `docker start strategy-lab-mongo`.

**Atlas: `bad auth` or `Authentication failed`.** Wrong user name or password in the connection
string. A password with special characters (`@ : / ? #`) must be URL-encoded; easier to make a new
database user with a letters-and-numbers password.

**Atlas: connection times out.** Your IP address isn't allowed. Atlas › Network Access › Add IP
Address › Add Current IP Address.

**Pages say a collection is missing, or a new feature shows nothing after `git pull`.** Run
`npm run db:setup` (safe to rerun).

## Signing in

**GitHub says "The redirect_uri is not associated with this application".** The OAuth app's
callback URL must be exactly `http://localhost:3000/api/auth/callback/github`. Edit it at
<https://github.com/settings/developers>. Also open the app at `http://localhost:3000`, not
`127.0.0.1`.

**"That account isn't allowed to use this app."** The account you signed in with isn't the one in
`ALLOWED_GITHUB_LOGIN` (your GitHub user name, not your email) or `ALLOWED_GOOGLE_EMAIL`.

**"That user name and password don't match."** Set a new one with `npm run password`, then restart
the app. After 10 wrong tries in 15 minutes the app makes you wait 15 minutes.

**Google says "Access blocked" or "redirect_uri_mismatch".** In the Google Auth Platform, add your
email as a test user under **Audience**, and make the client's redirect URI exactly
`http://localhost:3000/api/auth/callback/google`.

**The app won't start: "No way to sign in is set up" or "… sign-in is half set up".** Fill in at
least one way to sign in completely (the quickest is `npm run password`), and either finish or clear
any way that's only partly filled in.

**Signed out after changing `.env.local`.** Changing `AUTH_SECRET` signs everyone out. Just sign in
again.

## Prices

**Pages are empty or say there are no prices.** Check the Alpaca keys (`npm run doctor`), then
`npm run data:backfill`.

**Alpaca refuses the keys (401 or 403).** The keys must come from the **Paper Trading** account
(top-left switcher on alpaca.markets), not a live account, and the secret must be copied whole. If
in doubt, generate new keys there.

**The nightly download didn't happen.** The computer has to be awake with Strategy Lab running
after the close. The worker catches up when it next starts. Check the time and on/off switch in
Settings › Market data, and recent jobs on the System page.

**A ticker shows "Not found".** Alpaca only covers US-listed stocks and funds. Check the spelling
(Berkshire's B shares are `BRK.B`).

## Ask AI and news readings

**"Ollama isn't running".** Open the Ollama app, or `brew services start ollama`, or on Linux
`sudo systemctl start ollama`, or `ollama serve` in a terminal window.
`curl http://localhost:11434/api/tags` should list your models.

**No model.** `ollama pull gemma4:12b` (or the model Settings › Ask AI suggests for your memory).

**Answers are very slow, or the computer grinds.** The model is too big for your memory. Pick a
smaller one in Settings › Ask AI, or set `AI_CONTEXT=16384` in `.env.local`.

**News has articles but no SEC filings.** Set `SEC_CONTACT_EMAIL`.

## Desktop app

**The app says MongoDB isn't answering.** Start MongoDB (see [MongoDB](#mongodb) above), then
**Try again**.

**The app opens on an old version.** It rebuilds when the checkout changes commit. Quit it (⌘Q on
a Mac; close the window elsewhere) and open it again. If that doesn't help, **Help › Show Logs**.

**Linux: the app doesn't open, and running it in a terminal mentions `chrome-sandbox` or
`namespace`.** Rerun `npm run app:install` and let it set up the sandbox helper (it asks for your
password), or run the two `sudo` commands it prints.

**Windows: "Windows protected your PC".** The app isn't code-signed. Choose **More info › Run
anyway**; Windows remembers.

**"The app expects the repo at …".** You moved the folder. Run `npm run app:install` from the new
place.

## Still stuck

- Web app and worker messages: the terminal running `npm run dev`, or **Help › Show Logs** in the
  desktop app (see [where the logs are](desktop-app.md#logs)).
- The **System** page shows recent jobs and their errors.
