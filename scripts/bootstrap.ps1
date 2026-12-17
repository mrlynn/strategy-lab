# Strategy Lab: first-time setup on a Windows PC that may have nothing installed yet.
#
#   powershell -ExecutionPolicy Bypass -File scripts\bootstrap.ps1
#
# Makes sure Git and Node.js 22+ are present (asking before installing either,
# with winget), then hands over to the setup wizard (npm run setup), which does
# the rest: packages, MongoDB, keys, Ollama, the database and the first prices.
# Safe to rerun.

$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

function Ask([string]$Question) {
  $reply = Read-Host "  $Question [Y/n]"
  return ($reply -eq "" -or $reply -match "^[Yy]")
}

# winget installs don't reach this window's PATH; read it again from Windows.
function Update-Path {
  $machine = [Environment]::GetEnvironmentVariable("Path", "Machine")
  $user = [Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path = "$machine;$user"
}

function Node-Major {
  try { return [int](node -p "process.versions.node.split('.')[0]") } catch { return 0 }
}

Write-Host "Strategy Lab bootstrap" -ForegroundColor White

$haveWinget = [bool](Get-Command winget -ErrorAction SilentlyContinue)
if (-not $haveWinget) {
  Write-Host "  winget (Windows' package manager) isn't available. Install App Installer from the"
  Write-Host "  Microsoft Store, or install Git and Node.js 22 by hand from git-scm.com and nodejs.org."
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "  Git isn't installed. It's used to download Strategy Lab updates (git pull)."
  if ($haveWinget -and (Ask "Install Git with winget?")) {
    winget install --id Git.Git -e --source winget
    Update-Path
  }
}

if ((Node-Major) -lt 22) {
  $found = "none"
  try { $found = node -v } catch { }
  Write-Host "  Strategy Lab needs Node.js 22 or newer (found: $found)."
  if ($haveWinget -and (Ask "Install Node.js (the current long-term support version) with winget?")) {
    winget install --id OpenJS.NodeJS.LTS -e --source winget
    Update-Path
    # The window this was started from can't see the new Node; the wizard says so at the end.
    $env:STRATEGY_LAB_NEW_NODE = "1"
  } elseif (-not $haveWinget) {
    Write-Host "  Install Node.js 22 or newer from https://nodejs.org, then run this again."
  }
}

if ((Node-Major) -lt 22) {
  Write-Host "  Still no Node.js 22, so stopping here. If you just installed it, open a new"
  Write-Host "  PowerShell window and run this again."
  exit 1
}

node scripts/setup/index.mjs @args
exit $LASTEXITCODE
