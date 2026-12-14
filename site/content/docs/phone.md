---
title: Your phone
description: Get alerts on your phone, and open Strategy Lab on it, without putting anything on the internet.
section: Using Strategy Lab
order: 3
---

Strategy Lab runs on your own computer, and that doesn't change here. Your data, keys and holdings stay
on the computer. There's no website and nothing to host. There are two separate things your phone can
do, and both are off until you switch them on in **Settings**.

1. **Get alerts.** The computer sends your phone a one-line message when something happens.
2. **Open the app.** The phone opens the app from your computer over your home Wi-Fi or, away from
   home, over Tailscale (a free private network between your own devices).

## Alerts on your phone

In the app, open **Settings > Notifications** and turn on **Send alerts to my phone**. Then pick how
they get there.

**Messages (Mac only).** Your Mac sends an iMessage to your own phone number or Apple ID. Apple carries
it, end-to-end encrypted, and there's no new app to install. Type your number with its country code
(like `+1 555 123 4567`) and press **Send test**. The first time, your Mac asks whether Strategy Lab may
control Messages: say **OK**. If you said no by mistake, turn it on in **System Settings > Privacy &
Security > Automation**.

Messages has to be signed in to iMessage on the Mac (open Messages once to check). A message from you
to you shows up in your own conversation on the phone. If your phone doesn't buzz for those, use ntfy
below instead, or as well.

**ntfy (any computer).** [ntfy](https://ntfy.sh) is a free push app for iPhone and Android.

1. Install the ntfy app on your phone.
2. In **Settings > Notifications**, turn on ntfy and press **Make one up** to get a long, random topic
   name. Anyone who knows the topic can read its messages, so keep it to yourself.
3. In the ntfy app, subscribe to that topic, then press **Send test** in Strategy Lab.

The message passes through the ntfy server. The free public one is `https://ntfy.sh`. To keep even the
one-line message off other people's servers, run ntfy on your own computer and reach it over
Tailscale; if your server needs a password, put its access token in `.env.local` as `NTFY_TOKEN`.

**What gets sent.** Only one short line, such as:

```text
Strategy Lab: NVDA closed above $140.00
```

Never your holdings, balances or anything else. Turn on **Hide dollar amounts** and it becomes
`NVDA closed above $•••`. You choose which kinds arrive: price alerts you set, your rules' buy and sell
signals each evening, heads-ups during the day, and the daily loss limit.

**Quiet at night** (on by default) holds messages from 10 PM to 7 AM and sends what came in as one
message in the morning. A busy day is capped (12 messages an hour by default); extra alerts are bundled.

Messages go out only while Strategy Lab is running on the computer: the desktop app, or `npm run dev`.

## The app on your phone

In **Settings > Use on your phone**, turn on **Let my phone open the app**. The app opens a second door
(port 3100 unless you change it) that only devices on your home network or your Tailscale network can
use. Then pair your phone:

1. On the computer, press **Pair a phone**. A QR code appears.
2. Point the phone's camera at it and tap the link.
3. The phone opens Strategy Lab, signed in. Use your browser's **Add to Home Screen** for an app icon.

Each code works once, for five minutes. A paired phone stays signed in while you keep using it (a week
at a time). Lost a phone? **Sign out every phone** on the same Settings page.

On a phone the app has a tab bar along the bottom for the pages you'll check most: Market, Today,
Pots, Alerts and Watchlist. The full menu is behind the menu button at the top.

### Away from home: Tailscale

Your home Wi-Fi address only works at home. For anywhere else, use
[Tailscale](https://tailscale.com/download). It's free for personal use and links your own devices into
a private, encrypted network. Nothing is opened to the internet.

1. Install Tailscale on the computer that runs Strategy Lab, and sign in.
2. Install Tailscale on your phone, and sign in with the same account.
3. Back in **Settings > Use on your phone**, the Tailscale address shows up (it starts with `100.`).
   Pair with it: in the QR window, pick **Tailscale (anywhere)**.

Now the phone reaches the app wherever it has Tailscale switched on. Only the page you're looking at
travels between the two, encrypted by Tailscale; your data stays on the computer.

## How it's kept safe

- **Off by default.** Until you switch it on, the app only answers on the computer itself (`127.0.0.1`).
- **Private networks only.** The phone door turns away any connection that isn't from your home
  network, your Tailscale network or the computer itself, even if a router forwards the port by mistake.
- **No look-alike addresses.** It only answers to the computer's own address or name (an IP address, a
  `.local` name or a Tailscale name), so a web page can't point its own domain at your computer to
  reach the app.
- **Signed in by pairing only.** A phone can't use a password or GitHub sign-in through the door; it
  needs a one-time code from the computer's screen. Only a scrambled copy (hash) of each code is
  stored.
- **The computer stays in charge.** Phones are signed out the moment you switch the door off or press
  **Sign out every phone**.

At home, traffic between the phone and the computer isn't encrypted by the app itself. On your own
Wi-Fi that's usually fine; if you'd rather it were always encrypted, pair over Tailscale even at home.

## If something doesn't work

- **The phone can't open the address.** Check both are on the same Wi-Fi (or both on Tailscale), and
  that the switch shows **Open on port 3100**. A firewall on the computer may ask to allow incoming
  connections for Strategy Lab (or Node): allow it.
- **"Port 3100 is already used".** Pick another port in Settings.
- **"That code has expired".** Codes last five minutes and work once. Press **New code**.
- **Messages says it's blocked.** See **System Settings > Privacy & Security > Automation** on the Mac.
