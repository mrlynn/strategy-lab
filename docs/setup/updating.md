# Updating

Strategy Lab gets new features often. To update:

```sh
cd ~/code/strategy-lab        # or wherever you cloned it
git pull
npm install                   # only needed when the package list changed, but always safe
npm run db:setup              # new features sometimes add collections; safe to rerun
```

Then restart `npm run dev` (<kbd>Ctrl</kbd> <kbd>C</kbd>, then `npm run dev` again), or just quit and
reopen the desktop app: it notices the new code and rebuilds itself on launch, which takes about a
minute.

## Check it

```sh
npm run doctor
```

It tells you if `npm install` is still needed.

## When to rerun other steps

| If the update…                                   | Run                                                        |
| ------------------------------------------------ | ---------------------------------------------------------- |
| changed `apps/desktop` (the update notes say so) | `npm run app:install`                                      |
| added a new setting or data source you want      | `npm run setup` (it only asks about what's new or missing) |
| mentions a new local AI model                    | `ollama pull <name>`, or pick it in Settings › Ask AI      |

## If `git pull` complains

`git pull` refuses if you've edited files that the update also changed. If you didn't mean to change
anything, `git stash` sets your changes aside, then `git pull` again. Your `.env.local` and your data
are never touched by an update: the settings file isn't part of the code, and the data lives in MongoDB.
