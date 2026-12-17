# Manual setup

Everything `npm run setup` does, by hand. Use this when something in the wizard doesn't fit your
setup, or just to understand what's going on. Commands are for a Mac with
[Homebrew](https://brew.sh); Windows and Linux equivalents are noted. On Windows, run them in
PowerShell.

## 1. Install the tools

| Tool                | Why                                  | Mac                                                                                      | Windows                            | Linux                                            |
| ------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------ |
| git                 | download the code and updates        | `xcode-select --install`                                                                 | `winget install Git.Git`           | `sudo apt install git`                           |
| Node.js 22 or newer | runs the web app, worker and scripts | `brew install node@22` or [nvm](https://github.com/nvm-sh/nvm): `nvm install 22`         | `winget install OpenJS.NodeJS.LTS` | nvm, or [nodejs.org](https://nodejs.org)         |
| MongoDB 8           | the database                         | see step 4                                                                               | see step 4                         | see step 4                                       |
| Ollama (optional)   | local AI for Ask AI and news         | `brew install ollama` or the app from [ollama.com/download](https://ollama.com/download) | `winget install Ollama.Ollama`     | `curl -fsSL https://ollama.com/install.sh \| sh` |

On Windows, open a new PowerShell window after a `winget install`, so it sees the new program.

The repo has an `.nvmrc`, so with nvm, `nvm use` in the folder picks the right Node version.

## 2. Download the code

```sh
git clone https://github.com/mrlynn/strategy-lab.git ~/code/strategy-lab
cd ~/code/strategy-lab
```

## 3. Install the libraries

```sh
npm install
```

This installs every package for the web app, worker, database code and desktop app (npm workspaces:
`apps/*` and `packages/*`). It downloads about 1 GB the first time.

## 4. Start MongoDB

**On this computer (recommended, free):**

```sh
brew tap mongodb/brew
brew install mongodb-community
brew services start mongodb-community   # also starts it every time the Mac starts
```

Windows: `winget install MongoDB.Server` installs it as a Windows service that starts with
Windows (Windows asks for permission). If it isn't running afterwards, open **Services**, find
**MongoDB Server**, and press **Start**. MongoDB only makes an Intel/AMD (x64) version for Windows. On an ARM PC, or Windows in a virtual
machine on an Apple silicon Mac, use MongoDB Atlas if the local one won't start.

Linux: follow [MongoDB's install guide](https://www.mongodb.com/docs/manual/administration/install-on-linux/)
(then `sudo systemctl enable --now mongod`).

Anywhere with Docker, this is the same MongoDB in a container (it's what the wizard runs):

```sh
docker run -d --name strategy-lab-mongo --restart unless-stopped -p 127.0.0.1:27017:27017 -v strategy-lab-mongo:/data/db mongo:8
```

Your connection string is then `mongodb://localhost:27017`.

A single local server works fine. The worker then checks for new jobs every 5 seconds; with a
replica set (Atlas always is one) it hears about them instantly.

**Or in the cloud (MongoDB Atlas):** create a free cluster at
<https://www.mongodb.com/cloud/atlas/register>, add a database user, allow your IP address under
Network Access, then press **Connect › Drivers** and copy the `mongodb+srv://…` string.

## 5. Create the settings file

```sh
cp .env.example .env.local
chmod 600 .env.local      # Mac and Linux; on Windows, files in your user folder are already private
```

(Windows PowerShell: `Copy-Item .env.example .env.local`.)

Fill it in using the sections below. Every variable is explained in the
[settings file reference](configuration.md).

### Database

```sh
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=strategy_lab
```

### Sign-in

The app makes you sign in and only lets in one account: yours. Set `AUTH_SECRET`, then at least
one of the three ways below. Each way is on only when all its lines are filled in, and the app
refuses to start with none.

`AUTH_SECRET`: a random string. Make one with `openssl rand -base64 33`, or on any computer with
`node -e "console.log(require('crypto').randomBytes(33).toString('base64'))"`.

**User name and password** (quickest, nothing to sign up for). Run `npm run password`. It asks for
a user name and a password and writes `APP_USERNAME` and `APP_PASSWORD_HASH` to `.env.local`. Only
a hash (a scrambled copy) of the password is saved, never the password itself.

**Google.**

1. Open <https://console.cloud.google.com/auth/clients> and pick or create a project. If asked to set
   up the Google Auth Platform, give it a name, your email, and choose **External**.
2. Under **Audience**, add your own Google email as a test user.
3. Under **Clients**, press **Create client**, choose **Web application**, and add the Authorized
   redirect URI `http://localhost:3000/api/auth/callback/google`.
4. Copy the **Client ID** into `AUTH_GOOGLE_ID` and the **Client secret** into `AUTH_GOOGLE_SECRET`.
5. `ALLOWED_GOOGLE_EMAIL`: the Google email you sign in with (several: separate with commas).

**GitHub.**

1. `ALLOWED_GITHUB_LOGIN`: your GitHub user name.
2. Create an OAuth app at <https://github.com/settings/applications/new>:
   - Application name: `Strategy Lab (local)`
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL: `http://localhost:3000/api/auth/callback/github`
3. Press **Register application**, copy the **Client ID** into `AUTH_GITHUB_ID`, then press
   **Generate a new client secret** and copy it into `AUTH_GITHUB_SECRET`.

### Prices (Alpaca, free)

1. Sign up at <https://app.alpaca.markets/signup>.
2. In the top-left account switcher, choose the **Paper Trading** account. (Paper trading means
   play money. Strategy Lab never places orders, real or pretend; it only reads prices.)
3. On that account's home page, find **API Keys** and press **Generate New Keys**.
4. Copy the key into `ALPACA_API_KEY_ID` and the secret into `ALPACA_API_SECRET_KEY`. The secret is
   shown only once; if you lose it, generate new keys.

### Optional extras

All free. Leave a line empty to skip it; the matching feature just stays off.

| Variable               | Adds                                                                                                      | Get it                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `TIINGO_API_TOKEN`     | a second opinion on prices (`npm run data:check`) and short company descriptions                          | <https://www.tiingo.com/account/api/token> |
| `SEC_CONTACT_EMAIL`    | SEC filings and insider trades in News. No sign-up: the SEC just asks for a contact email in each request | your email                                 |
| `FINNHUB_API_KEY`      | about a year of extra headlines per stock, and earnings dates on the Market page                          | <https://finnhub.io/register>              |
| `CONGRESS_GOV_API_KEY` | the few Congress member photos the public-domain collection lacks                                         | <https://api.data.gov/signup/>             |

### Ask AI (optional)

1. Install Ollama and start it (`brew services start ollama`, or open the Ollama app; on Linux
   its installer starts it as a service).
2. Download a model that fits your memory:

   | Memory        | Model                         | Command                  |
   | ------------- | ----------------------------- | ------------------------ |
   | 48 GB or more | Qwen 4 (best, about 36 GB)    | `ollama pull qwen4`      |
   | 24 to 47 GB   | Gemma 4 26B                   | `ollama pull gemma4:26b` |
   | 16 to 23 GB   | Gemma 4 12B                   | `ollama pull gemma4:12b` |
   | 8 to 15 GB    | Gemma 4 E4B (simpler answers) | `ollama pull gemma4:e4b` |

3. Nothing to add to `.env.local`: the app finds Ollama at `http://localhost:11434` and uses the
   best installed model. Settings › Ask AI can pick another.

Optional and paid: `ANTHROPIC_API_KEY` from <https://console.anthropic.com/settings/keys> lets
Ask AI use Claude instead. It stays off until you switch it on in Settings › Ask AI, with a monthly
limit ($5 by default).

## 6. Create the collections and download the first prices

```sh
npm run db:setup          # collections and indexes; safe to rerun
npm run data:backfill     # 13 broad and sector funds since 2016, about a minute
npm run data:check        # optional: compares stored prices with Alpaca (and Tiingo, if set)
```

## 7. Start it

```sh
npm run dev               # web app on http://localhost:3000 plus the worker
```

Sign in. **Start here** walks you through adding your stocks and a first play-money
pot. To check the worker, open **System** in the sidebar and press **Queue test job**: its progress
bar should fill in about five seconds.

Want a double-click app instead? See [Desktop app](desktop-app.md).

## 8. Check it

```sh
npm run doctor            # tests every setting and key; changes nothing
npm run typecheck && npm test   # optional, the same checks CI runs
```

## Keeping it up to date

After pulling new code:

```sh
git pull
npm install               # only needed when package-lock.json changed, but always safe
npm run db:setup          # new features sometimes add collections; safe to rerun
```

Then restart `npm run dev`, or just reopen the desktop app (it rebuilds itself on launch).
`npm run doctor` tells you if `npm install` is needed.
