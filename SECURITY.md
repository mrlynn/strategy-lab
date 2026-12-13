# Security

Strategy Lab runs on your own computer and holds API keys and, if you import them, your brokerage
holdings. Please report security problems privately rather than in a public issue.

## Reporting a problem

Use GitHub's private vulnerability reporting: open the repository's **Security** tab and choose
**Report a vulnerability**. Include what you found, how to reproduce it, and what it could expose.
You'll get a reply as soon as possible; please give a reasonable time to fix it before sharing
details publicly.

## How the app protects your data

- Secrets live only in `.env.local` (ignored by git, created with owner-only permissions) and are
  never stored in MongoDB or sent to the browser.
- Sign-in is limited to the single GitHub account named in `ALLOWED_GITHUB_LOGIN`.
- Holdings and stock awards stay in your own MongoDB. Ask AI runs on your computer by default; the
  optional cloud model is off until you turn it on, and long account numbers are removed before
  anything is sent.
- The app never places real trades.
