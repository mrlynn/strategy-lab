---
title: Git and Node.js
description: Install Git and Node.js 22 or newer, the two tools everything else needs.
section: Install the stack
order: 1
---

**Git** downloads the code and its updates. **Node.js** runs the web app, the worker and the setup
scripts. Strategy Lab needs Node.js **22 or newer**. The [bootstrap script](quick-start.md) installs
both for you; this page is the by-hand version.

## Check what you have

```sh
git --version
node -v
```

If `node -v` prints `v22` or higher, you're done with this page.

## Install Git

:::os
@mac
```sh
xcode-select --install
```

This installs Apple's command line tools, which include Git and the compilers a few libraries need.
A window opens; press **Install** and wait a few minutes.
@windows
```powershell
winget install Git.Git
```

Then close PowerShell and open a new window, so it can find `git`.
@linux
```sh
sudo apt install git build-essential     # Debian, Ubuntu
sudo dnf install git gcc-c++ make        # Fedora
```

`build-essential` (or the compilers on Fedora) lets npm build the few libraries that need it.
:::

## Install Node.js 22

:::os
@mac
With [Homebrew](https://brew.sh) (the usual Mac installer for developer tools):

```sh
brew install node@22
```

Or with [nvm](https://github.com/nvm-sh/nvm), which lets you switch Node versions per folder:

```sh
nvm install 22
```

No Homebrew yet? Install it with the command on [brew.sh](https://brew.sh); it asks for your Mac
password.
@windows
```powershell
winget install OpenJS.NodeJS.LTS
```

Then open a new PowerShell window and check with `node -v`. You can also use the installer from
[nodejs.org](https://nodejs.org).
@linux
[nvm](https://github.com/nvm-sh/nvm) is the simplest and needs no `sudo`:

```sh
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/master/install.sh | bash
# open a new terminal, then:
nvm install 22
```

Your distribution's own `nodejs` package is often too old; check with `node -v`.
:::

The repo has an `.nvmrc` file, so with nvm, running `nvm use` inside the Strategy Lab folder picks the
right version.

## Optional: the GitHub CLI

Not needed, but handy for keeping up with updates and reporting problems:

:::os
@mac
```sh
brew install gh && gh auth login
```
@windows
```powershell
winget install GitHub.cli
gh auth login
```
@linux
See [cli.github.com](https://cli.github.com) for your distribution, then `gh auth login`.
:::

## Next

[Get the code](get-the-code.md).
