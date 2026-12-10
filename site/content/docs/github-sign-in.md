---
title: GitHub sign-in
description: Create the GitHub OAuth app and sign-in settings that keep your copy of Strategy Lab private to you.
section: Install the stack
order: 4
---

Strategy Lab will hold what you own and your API keys, so it sits behind a sign-in even though only you
use it. You sign in with GitHub, and the app lets exactly one GitHub account in: yours. Everyone else is
refused.

You need three things: a random secret, your GitHub user name, and a small GitHub **OAuth app**, which is
GitHub's way of letting a website offer "Sign in with GitHub".

## 1. Make a secret

`AUTH_SECRET` signs your sign-in cookie. Any random string of 32 or more characters works:

:::os
@mac
```sh
openssl rand -base64 33
```
@windows
```powershell
node -e "console.log(require('crypto').randomBytes(33).toString('base64'))"
```
@linux
```sh
openssl rand -base64 33
```
:::

Changing it later just signs you out.

## 2. Your GitHub user name

`ALLOWED_GITHUB_LOGIN` is your GitHub **user name** (the one in `github.com/yourname`), not your email.
No account yet? Make one at <https://github.com/signup>.

## 3. Create the OAuth app

1. Open <https://github.com/settings/applications/new> (GitHub › Settings › Developer settings › OAuth
   Apps › New OAuth App).
2. Fill it in exactly like this:

| Field | Value |
| --- | --- |
| Application name | `Strategy Lab (local)` |
| Homepage URL | `http://localhost:3000` |
| Authorization callback URL | `http://localhost:3000/api/auth/callback/github` |

3. Press **Register application**.
4. Copy the **Client ID**.
5. Press **Generate a new client secret** and copy it straight away; GitHub shows it only once.

## 4. Put them in `.env.local`

```env
AUTH_SECRET=paste-the-random-string
ALLOWED_GITHUB_LOGIN=yourgithubname
AUTH_GITHUB_ID=the-client-id
AUTH_GITHUB_SECRET=the-client-secret
```

Then check them: `npm run doctor` asks GitHub whether the user exists and whether the client ID and
secret go together.

## Signing in

Start the app (`npm run dev`), open <http://localhost:3000> and press **Sign in with GitHub**. The first
time, GitHub asks you to authorize your own OAuth app.

:::warning Use localhost, not 127.0.0.1
The callback URL says `localhost`, so open the app at `http://localhost:3000`. Opening
`http://127.0.0.1:3000` makes GitHub refuse the sign-in.
:::

The desktop app uses the same OAuth app and the same settings; there's nothing extra to set up for it.

## Problems

- **"The redirect_uri is not associated with this application"**: the callback URL in the OAuth app
  must be exactly `http://localhost:3000/api/auth/callback/github`. Edit it at
  <https://github.com/settings/developers>.
- **"That GitHub account isn't allowed to use this app"**: `ALLOWED_GITHUB_LOGIN` doesn't match the
  account you signed in with. Use the user name, not the email.
- **Signed out after editing `.env.local`**: changing `AUTH_SECRET` does that. Sign in again.
