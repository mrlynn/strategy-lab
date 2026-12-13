# Contributing to Strategy Lab

Thanks for taking a look. Strategy Lab started as one person's tool for learning about trading
signals, so it favours plain language and honest results over features.

## Getting set up

Follow [docs/setup](docs/setup/README.md): `npm run setup` does most of it, and `npm run doctor`
tells you what's missing. You don't need real API keys to work on most of the code: the tests use
fixtures and an in-memory MongoDB.

## Before you open a pull request

Run the same checks CI runs:

```sh
npm run lint
npm run typecheck
npm test
npm run format:check
```

- Keep pull requests small and focused on one change.
- Add or update tests for engine, indicator and parser changes. Indicator changes need a test that
  the value on day N doesn't change when later days are removed (no look-ahead).
- Write UI text for someone who isn't a finance person: say what a number means, not just what it
  is, and add new terms to the glossary (`packages/shared/src/glossary.ts`).
- Use Material UI for the interface (no Tailwind) and markdown for docs.

## Ground rules

- **Never commit secrets or real account data.** Keys belong in `.env.local`, which git ignores.
  Broker exports (`*.csv`, `*.xlsx`) are ignored too. Test data and screenshots use made-up numbers.
- **No live trading.** Strategy Lab doesn't place real orders. Changes that would need to be
  discussed in an issue first.
- **Respect the data sources' terms.** Some feeds (for example the Senate's eFD site) allow personal
  use only. See [data sources](docs/setup/data-sources.md).

## Reporting bugs and ideas

Open an issue with what you did, what you expected and what happened, plus the output of
`npm run doctor` (it never prints full keys). Remove anything personal before posting.
