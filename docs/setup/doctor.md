# npm run doctor

`npm run doctor` tests your whole setup and says what's wrong in plain words. It never changes
anything, so run it whenever something seems off, after an update, or just to be sure.

```sh
npm run doctor
```

## What it checks

**Computer**

- Node.js is version 22 or newer.
- The npm packages are installed, and up to date with the package list (after a `git pull`, it tells
  you if `npm install` is needed).
- `.env.local` exists.

**Needed** (a red cross here means something won't work)

- **MongoDB**: connects with your `MONGODB_URI` and pings the database.
- **AUTH_SECRET**: is set and at least 32 characters.
- **Sign-in**: at least one way to sign in is fully set up. Then, only for the ways you use:
  - **Password sign-in**: `APP_USERNAME` is set and `APP_PASSWORD_HASH` is a hash made by
    `npm run password`.
  - **Google email** and **Google sign-in app**: `ALLOWED_GOOGLE_EMAIL` looks like an email, and Google
    accepts your Client ID and secret.
  - **GitHub user** and **GitHub OAuth app**: `ALLOWED_GITHUB_LOGIN` is a real GitHub account, and
    GitHub accepts your Client ID and secret.
- **Alpaca (prices)**: Alpaca accepts your keys.

**Optional** (only tested if set)

- Tiingo, SEC contact email, Finnhub, Congress.gov, and the paid Anthropic key.
- **Ollama**: running, and has at least one model. If it's running with no model, it tells you which
  one to pull for your memory.

## Reading the result

```text
Strategy Lab: checking your setup (nothing is changed)

Computer
  ✓ Node.js: v22.12.0
  ✓ Packages: installed
  ✓ .env.local: found

Needed
  ✓ MongoDB: MongoDB 8.2.1, single server
  ✓ AUTH_SECRET: set
  ✓ GitHub user: found The Octocat on GitHub
  ✓ GitHub OAuth app: GitHub accepted the client ID and secret
  ✓ Alpaca (prices): paper account ACTIVE

Optional
  · Tiingo: not set (optional)
  ✓ SEC contact email: looks like an email address
  · Finnhub: not set (optional)
  · Congress.gov: not set (optional)
  ! Ollama: running, but no models: ollama pull gemma4:12b
  · Anthropic (paid, optional): not set (optional)

Everything needed is in place.
```

| Mark | Means                                                                  |
| ---- | ---------------------------------------------------------------------- |
| ✓    | Works                                                                  |
| ✗    | Broken or missing, and needed. The doctor ends with "N things to fix". |
| !    | Works partly, or an optional piece needs attention                     |
| ·    | Optional and not set; that feature just stays off                      |

The wording after each mark comes from the test itself, so it may differ slightly from the example.
The doctor exits with an error code when anything needed is broken, so you can use it in a script.

## Fixing what it finds

Run `npm run setup`. It keeps everything that works and walks you through only what's missing or
broken. Or fix the line in `.env.local` by hand (see [the settings file](configuration.md)) and run
the doctor again. [Troubleshooting](troubleshooting.md) covers the common errors.
