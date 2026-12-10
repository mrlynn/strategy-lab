---
title: Never used a terminal?
description: Five minutes on the one tool the install needs: how to open it, paste a command, and tell whether it worked.
section: Getting started
order: 0
---

Installing Strategy Lab means typing (or pasting) a handful of commands into a **terminal**: a window
where you talk to your computer in text instead of clicks. You only need it for setup. Once the
[desktop app](desktop-app.md) is built, you can open Strategy Lab with a double-click like any other app.

## Open it

:::os
@mac
Press <kbd>⌘</kbd> <kbd>Space</kbd>, type **Terminal**, press <kbd>Return</kbd>. A window with a line like
`yourname@MacBook ~ %` appears. That line is the **prompt**: it's waiting for you.
@windows
Press the Windows key, type **PowerShell**, press <kbd>Enter</kbd>. A window with a line like
`PS C:\Users\yourname>` appears. That's the **prompt**.
@linux
Press <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>T</kbd> on most distributions, or find **Terminal** in your
applications menu.
:::

## Run a command

1. Copy a command from these guides (every grey box has a **Copy** button).
2. Click in the terminal window and paste: <kbd>⌘</kbd> <kbd>V</kbd> on a Mac, <kbd>Ctrl</kbd>
   <kbd>V</kbd> or a right-click in PowerShell, <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>V</kbd> in most Linux
   terminals.
3. Press <kbd>Enter</kbd> (<kbd>Return</kbd> on a Mac).
4. Wait until the prompt comes back. That means it finished.

Try this one; it prints the version of Git, or says Git isn't installed yet:

```sh
git --version
```

Anything after a `#` in the guides is a comment for you to read; the terminal ignores it.

## Did it work?

- **Silence, then the prompt** usually means success. Many commands only speak up when something's wrong.
- **Words like `error`, `not found` or `permission denied`** mean it didn't. Copy the message and look it
  up in [troubleshooting](troubleshooting.md).
- **It asks a question** (`[Y/n]`): press <kbd>Enter</kbd> for the capital-letter answer (here, yes), or
  type `n`.
- **It asks for your password** (Mac, Linux): type your computer's login password. Nothing appears as you
  type; that's normal. Press <kbd>Enter</kbd>.

## Folders

The terminal is always "in" a folder. `cd` changes folder:

```sh
cd strategy-lab       # go into the strategy-lab folder
cd ..                 # go back up one
```

Most Strategy Lab commands (`npm run …`) must be run **inside the strategy-lab folder**. If one says it
can't find `package.json`, you're in the wrong folder: `cd strategy-lab` and try again.

## Stop something

A command that keeps running, like `npm run dev`, holds the window until you stop it: press
<kbd>Ctrl</kbd> <kbd>C</kbd> (also on a Mac). Closing the window stops it too.

## That's all you need

Now follow the [quick start](quick-start.md). The setup wizard explains each step as it goes and asks
before installing anything.
