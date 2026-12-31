#!/usr/bin/env bash
# Strategy Lab: first-time setup on a Mac or Linux computer that may have
# nothing installed yet. (On Windows, use scripts\bootstrap.ps1 instead.)
#
#   ./scripts/bootstrap.sh
#
# Makes sure Node.js 22+ is present (on a Mac, via Homebrew; on Linux, via
# nvm), asking before installing anything, then hands over to the setup wizard
# (npm run setup), which does the rest: packages, MongoDB, keys, Ollama, the
# database and the first prices. Safe to rerun.
set -euo pipefail

cd "$(dirname "$0")/.."

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
ask() { # ask "question" -> 0 for yes (default yes)
  local reply
  read -r -p "  $1 [Y/n] " reply </dev/tty || reply=""
  [[ -z "$reply" || "$reply" =~ ^[Yy] ]]
}

bold "Strategy Lab bootstrap"

if [[ "$(uname)" == "Darwin" ]]; then
  if ! xcode-select -p >/dev/null 2>&1; then
    echo "  Apple's command line tools (git, compilers) aren't installed."
    if ask "Install them now? A macOS window will open."; then
      xcode-select --install || true
      echo "  Finish the install in that window, then run ./scripts/bootstrap.sh again."
      exit 0
    fi
  fi

  if ! command -v brew >/dev/null 2>&1; then
    for p in /opt/homebrew/bin/brew /usr/local/bin/brew; do
      [[ -x "$p" ]] && eval "$("$p" shellenv)"
    done
  fi
  if ! command -v brew >/dev/null 2>&1; then
    echo "  Homebrew (the usual Mac package manager, https://brew.sh) isn't installed."
    echo "  It's used to install Node.js, MongoDB and Ollama."
    if ask "Install Homebrew now? It asks for your Mac password."; then
      /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
      for p in /opt/homebrew/bin/brew /usr/local/bin/brew; do
        [[ -x "$p" ]] && eval "$("$p" shellenv)"
      done
    fi
  fi
fi

node_major() { node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }

if [[ "$(node_major)" -lt 22 ]]; then
  echo "  Strategy Lab needs Node.js 22 or newer (found: $(node -v 2>/dev/null || echo none))."
  if [[ "$(uname)" != "Darwin" && ! -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]] && command -v curl >/dev/null 2>&1; then
    echo "  nvm (https://github.com/nvm-sh/nvm) installs Node.js in your home folder, no password needed."
    if ask "Install nvm now?"; then
      curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh | bash
    fi
  fi
  if [[ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]]; then
    # nvm isn't written for this script's strict mode, and loading it here
    # returns an error when the version in .nvmrc isn't installed yet.
    set +eu
    # shellcheck disable=SC1091
    source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
    if ask "Install Node 22 with nvm?"; then nvm install 22 && nvm use 22; fi
    set -eu
    # The terminal this was started from can't see the new Node; the wizard says so at the end.
    export STRATEGY_LAB_NEW_NODE=1
  elif command -v brew >/dev/null 2>&1; then
    if ask "Install Node 22 with Homebrew?"; then
      brew install node@22
      export PATH="$(brew --prefix node@22)/bin:$PATH"
      echo "  Tip: add Node 22 to your PATH for new Terminal windows with:"
      echo "    echo 'export PATH=\"$(brew --prefix node@22)/bin:\$PATH\"' >> ~/.zshrc"
    fi
  else
    echo "  Install Node 22 from https://nodejs.org, then run this again."
    if [[ "$(uname)" != "Darwin" ]] && ! command -v curl >/dev/null 2>&1; then
      echo "  Or install curl (sudo apt install curl, or sudo dnf install curl) and run this again:"
      echo "  it can then install Node for you."
    fi
  fi
fi

if [[ "$(node_major)" -lt 22 ]]; then
  echo "  Still no Node 22, so stopping here."
  exit 1
fi

exec node scripts/setup/index.mjs "$@"
