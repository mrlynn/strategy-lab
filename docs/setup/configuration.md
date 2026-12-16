# Settings file reference (`.env.local`)

Strategy Lab reads its settings from `.env.local` in the repo folder. Both the web app and the
worker read the same file (the worker also reads `.env` if present). `npm run setup` writes it for
you; `.env.example` is the template with every line.

Rules:

- `.env.local` holds secrets. It's in `.gitignore`, so it never goes to GitHub. Keep it that way.
- Secrets live only here, never in MongoDB and never in code sent to the browser.
- The web app and worker check the file when they start and refuse to start with a missing or
  malformed required value, naming the variable (never printing the value).
- After editing it, restart `npm run dev` (or use the desktop app's **Help › Restart Server and
  Worker**).
- Most everyday choices (theme, ticker, news sources, AI model, nightly download time, which years
  to download) live in the app's **Settings** page instead, stored in MongoDB. Settings shows which
  keys are set, never their values.

## Required

| Variable               | Used by     | What it is                                                                                                                        |
| ---------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`          | web, worker | Database connection string. `mongodb://localhost:27017` for MongoDB on your computer, or Atlas's `mongodb+srv://user:password@…`. |
| `MONGODB_DB`           | web, worker | Database name. Default `strategy_lab`.                                                                                            |
| `AUTH_SECRET`          | web         | Random string, 32+ characters, that signs your sign-in cookie. `openssl rand -base64 33`. Changing it signs you out.              |
| `APP_USERNAME`         | web         | Password sign-in: your user name. Set it with `npm run password`.                                                                 |
| `APP_PASSWORD_HASH`    | web         | Password sign-in: a hash of your password made by `npm run password`. Never the password itself.                                  |
| `AUTH_GOOGLE_ID`       | web         | Google sign-in: Client ID of your Google OAuth client (ends in `.apps.googleusercontent.com`).                                    |
| `AUTH_GOOGLE_SECRET`   | web         | Google sign-in: Client secret of that client.                                                                                     |
| `ALLOWED_GOOGLE_EMAIL` | web         | Google sign-in: the Google email allowed in (several: separate with commas).                                                      |
| `AUTH_GITHUB_ID`       | web         | GitHub sign-in: Client ID of your GitHub OAuth app.                                                                               |
| `AUTH_GITHUB_SECRET`   | web         | GitHub sign-in: Client secret of that OAuth app.                                                                                  |
| `ALLOWED_GITHUB_LOGIN` | web         | GitHub sign-in: the one GitHub user name allowed in. Everyone else is refused.                                                    |

## Prices

| Variable                | What it is                                                                                                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ALPACA_API_KEY_ID`     | Alpaca paper trading API key. Without it there are no prices, and the nightly download is skipped.                                                                                |
| `ALPACA_API_SECRET_KEY` | Alpaca secret. `ALPACA_API_SECRET` also works as the name. Set both Alpaca values or neither.                                                                                     |
| `TIINGO_API_TOKEN`      | Optional. Price cross-check (`npm run data:check`) and company descriptions.                                                                                                      |
| `DATA_UNIVERSE`         | Optional. Comma-separated tickers the nightly download always keeps current, on top of your own stocks. Default: 13 broad and sector funds (SPY, QQQ, IWM, DIA and sector SPDRs). |
| `DATA_START`            | Optional. First date to download, default `2016-01-01` (where Alpaca's free history starts). Settings › Market data overrides it.                                                 |

## News, filings and Congress

| Variable               | What it is                                                                                                                                                 |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SEC_CONTACT_EMAIL`    | Your email, sent to the SEC in each request (the SEC asks every program for one). Without it, filings and insider trades are skipped; articles still work. |
| `FINNHUB_API_KEY`      | Optional. Extra headlines and earnings dates.                                                                                                              |
| `NTFY_TOKEN`           | Optional. Access token for a private ntfy server, for phone alerts (Settings > Notifications).                                                             |
| `CONGRESS_GOV_API_KEY` | Optional. api.data.gov key for Congress member photos missing from the public-domain set.                                                                  |

## Ask AI

| Variable            | What it is                                                                                                                         |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `OLLAMA_HOST`       | Where Ollama runs. Default `http://localhost:11434`.                                                                               |
| `AI_MODEL`          | Model to use when Settings › Ask AI says "Automatic". Default: the best installed (Qwen 4 first, then Gemma 4, …).                 |
| `AI_THINK`          | `true` lets a "thinking" model reason before answering: better, slower. Settings › Ask AI overrides it.                            |
| `AI_CONTEXT`        | How much the model reads at once, in tokens. Default 32768 (16384 on computers with less than 24 GB).                              |
| `AI_KEEP_ALIVE`     | How long the model stays loaded after a question, so the next one starts fast. Default `30m`.                                      |
| `ANTHROPIC_API_KEY` | Optional, paid. Lets Ask AI and the morning briefing use Claude. Off until switched on in Settings › Ask AI, with a monthly limit. |

## Use it from Claude (MCP)

| Variable           | What it is                                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `MCP_HIDE_AMOUNTS` | `1` hides your dollar amounts and share counts from Claude, `0` shows them. Default: follows Settings › AI › Hide my amounts. |
| `MCP_APP_URL`      | Where links in Claude's results point. Default `http://localhost:3000`.                                                       |

## Worker and desktop app

| Variable            | What it is                                                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WORKER_ID`         | Name the worker uses on the jobs it claims. Default `hostname:pid`.                                                                                                                                           |
| `WORKER_POLL_MS`    | How often the worker checks for new jobs without a change stream. Default `5000`.                                                                                                                             |
| `STRATEGY_LAB_REPO` | Desktop app only, set in its launch environment (not `.env.local`), rarely needed: which checkout to run. The build bakes this in.                                                                            |
| `STRATEGY_LAB_NODE` | Desktop app only, set in its launch environment (not `.env.local`), rarely needed: path to the `node` to use. Default: the one that built the app, else one on the usual paths, else the app's built-in Node. |

## Tests only

| Variable           | What it is                                                                                                                                         |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MONGODB_TEST_URI` | A MongoDB the tests may use (they create and drop their own databases). Without it, `npm test` downloads and starts a throwaway in-memory MongoDB. |
