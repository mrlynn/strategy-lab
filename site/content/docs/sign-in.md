---
title: Sign-in
description: Choose how you sign in to your copy of Strategy Lab (a password, Google or GitHub) and set it up so only you get in.
section: Install the stack
order: 4
---

Strategy Lab will hold what you own and your API keys, so it sits behind a sign-in even though only you
use it. There are three ways to sign in. You need **at least one**; you can turn on more than one, and
each is on only when all its settings are filled in.

| Way | What you need | Time |
| --- | --- | --- |
| [User name and password](#user-name-and-password) | Nothing to sign up for | 1 min |
| [Google](#google) | A Google account and a free Google "OAuth client" | 5 min |
| [GitHub](#github) | A GitHub account and a free GitHub "OAuth app" | 2 min |

Whichever you pick, only **one** account gets in: yours. Everyone else is refused.

The easy way is `npm run setup`: its sign-in step asks which way you want and does the rest. The
steps below are the same thing by hand.

## The secret (needed for every way)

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

## User name and password

The quickest way, and the best one for trying Strategy Lab out. Run:

```sh
npm run password
```

It asks for a user name and a password (twice, nothing shows as you type) and writes them to
`.env.local`:

```env
APP_USERNAME=yourname
APP_PASSWORD_HASH=scrypt:65536:8:1:...
```

Only a scrambled copy of the password (a **hash**) is saved, never the password itself, so someone
who reads `.env.local` still can't see it. Run `npm run password` again any time to change it, then
restart the app.

After 10 wrong passwords in 15 minutes, the app stops accepting tries from that computer for 15
minutes.

## Google

1. Open <https://console.cloud.google.com/auth/clients> (Google Cloud › Google Auth Platform ›
   Clients) and sign in with your Google account.
2. Pick or create a project. If Google asks you to set up the Auth Platform first, give the app a
   name (`Strategy Lab`), your email as the support email, and choose **External**.
3. Under **Audience**, add your own Google email as a **test user**. (While the app is "in testing",
   only test users can sign in, which is exactly what you want.)
4. Under **Clients**, press **Create client**, choose **Web application**, and add this
   **Authorized redirect URI**:

   ```text
   http://localhost:3000/api/auth/callback/google
   ```

5. Press **Create** and copy the **Client ID** and **Client secret**.
6. Put them in `.env.local`, with the email you'll sign in with:

```env
AUTH_GOOGLE_ID=1234567890-abc.apps.googleusercontent.com
AUTH_GOOGLE_SECRET=the-client-secret
ALLOWED_GOOGLE_EMAIL=you@gmail.com
```

`ALLOWED_GOOGLE_EMAIL` can list several emails separated by commas. Google must have confirmed the
email (every Gmail address is).

## GitHub

You need your GitHub user name and a small GitHub **OAuth app**, which is GitHub's way of letting a
website offer "Sign in with GitHub".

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
6. Put them in `.env.local`. `ALLOWED_GITHUB_LOGIN` is your GitHub **user name** (the one in
   `github.com/yourname`), not your email.

```env
ALLOWED_GITHUB_LOGIN=yourgithubname
AUTH_GITHUB_ID=the-client-id
AUTH_GITHUB_SECRET=the-client-secret
```

## Check and sign in

`npm run doctor` checks every way you set up: that the password hash is readable, and that Google
and GitHub accept your client ID and secret.

Start the app (`npm run dev`) and open <http://localhost:3000>. The sign-in page shows a user name
and password form and a button for each other way you turned on.

:::warning Use localhost, not 127.0.0.1
The Google and GitHub callback URLs say `localhost`, so open the app at `http://localhost:3000`.
Opening `http://127.0.0.1:3000` makes them refuse the sign-in.
:::

The desktop app uses the same settings; there's nothing extra to set up for it.

## Problems

- **"No way to sign in is set up"** when the app starts: fill in at least one way above, for
  example with `npm run password`.
- **"Google sign-in is half set up"** (or GitHub, or Password): some of that way's lines are filled in
  and some are empty. Fill in the rest, or clear them all.
- **"That user name and password don't match"**: run `npm run password` to set a new one, then
  restart the app.
- **Google says "Access blocked" or "redirect_uri_mismatch"**: add your email as a test user, and
  make the redirect URI exactly `http://localhost:3000/api/auth/callback/google`.
- **GitHub says "The redirect_uri is not associated with this application"**: the callback URL must
  be exactly `http://localhost:3000/api/auth/callback/github`. Edit it at
  <https://github.com/settings/developers>.
- **"That account isn't allowed to use this app"**: the account you signed in with isn't the one in
  `ALLOWED_GOOGLE_EMAIL` or `ALLOWED_GITHUB_LOGIN`. For GitHub, use the user name, not the email.
- **Signed out after editing `.env.local`**: changing `AUTH_SECRET` does that. Sign in again.
