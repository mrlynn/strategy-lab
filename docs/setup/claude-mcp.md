# Use Strategy Lab from Claude (MCP)

Strategy Lab can act as an **MCP server**. MCP (Model Context Protocol) is the standard way AI
assistants plug into other apps. Once it's connected, you can ask Claude Desktop or Claude Code
things like:

- "What do I own, and how spread out is it?"
- "I'm thinking of putting $2,000 into NVDA. What does Strategy Lab's check say?"
- "Did any of my rules say to do something today?"
- "Run a backtest of my trend filter strategy and explain the result."
- "Test this hunch: buy QQQ after it drops 8%, sell after a 15% gain."

Claude calls Strategy Lab, reads the numbers the app worked out, and explains them. Any other
assistant that speaks MCP works too.

## What it can and can't do

- **It reads.** Every tool is a lookup over your own Strategy Lab data: holdings, stock awards,
  retirement accounts, play-money pots, backtests, today's signals, the screener, news, Congress
  trades and market numbers.
- **It can queue a backtest** of a strategy you've already saved (`run_backtest`), and quick-test
  a rule without saving it (`test_rule`). If you ask about a ticker the app hasn't stored yet, it
  starts the same price download a stock page would.
- **It can't trade.** There's no tool that places orders, moves money, or changes or deletes
  anything you saved.

## Your data and privacy

The server runs on your computer and reads your local MongoDB. Nothing is uploaded by Strategy
Lab itself. But whatever Claude reads becomes part of your Claude chat, which is processed by
Anthropic like any other conversation.

So it follows the same switch as the app's cloud AI: **Settings → AI → Hide my dollar amounts**
(on by default). While it's on, dollar amounts and share counts of what you own show as
"(hidden)", and Claude still sees percentages, gains and stock prices. Long digit runs that look
like account numbers are always hidden.

To choose separately for Claude, set `MCP_HIDE_AMOUNTS=0` (show) or `MCP_HIDE_AMOUNTS=1` (hide)
in `.env.local`.

## Set it up

You need Strategy Lab already set up (`npm run setup`) and MongoDB running. The app itself doesn't
have to be open for lookups. Backtests need the worker, which starts with `npm run dev` or the
desktop app.

### Claude Desktop

In the `strategy-lab` folder, run:

```sh
npm run mcp:config -- --install
```

That adds Strategy Lab to Claude Desktop's settings file (it saves a copy of the old file first).
Then quit Claude Desktop completely (Cmd-Q on a Mac) and open it again. You'll see Strategy Lab
under the tools button in a new chat.

To do it by hand instead, run `npm run mcp:config` (without `--install`). It prints the lines to
paste into `claude_desktop_config.json`, with this computer's paths filled in:

```json
{
  "mcpServers": {
    "strategy-lab": {
      "command": "/opt/homebrew/bin/npm",
      "args": ["run", "--silent", "--prefix", "/Users/you/code/strategy-lab", "mcp"],
      "env": { "PATH": "/opt/homebrew/bin:/usr/bin:/bin" }
    }
  }
}
```

The full paths matter: Claude Desktop doesn't load your Terminal's settings, so it can't find
`npm` by name.

### Claude Code

Inside the `strategy-lab` folder it's already set up: the repo's `.mcp.json` lists it, and Claude
Code asks once whether to allow it. To use it from any folder, run the `claude mcp add` line that
`npm run mcp:config` prints. It looks like this:

```sh
claude mcp add --scope user strategy-lab -e PATH=/opt/homebrew/bin:/usr/bin:/bin -- /opt/homebrew/bin/npm run --silent --prefix /Users/you/code/strategy-lab mcp
```

### Other assistants

Point any MCP client at this command, using stdio:

```sh
npm run --silent --prefix /path/to/strategy-lab mcp
```

`--silent` matters: MCP talks over the program's output, and npm's usual header line would
confuse the assistant.

## The tools

| Tool                                    | What it gives Claude                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------ |
| `my_holdings`, `everything_i_own`       | What you own: values, share of the total, gains, concentration.                      |
| `my_stock_awards`, `my_retirement`      | Stock award vesting and retirement accounts.                                         |
| `my_play_money_pots`                    | Your paper-trading pots against the S&P 500.                                         |
| `todays_signals`                        | What your followed rules say to do today.                                            |
| `thinking_of_buying`                    | The "Thinking of buying?" check for a ticker and an amount.                          |
| `list_strategies`                       | Your saved strategies, their rules in words, and the last result.                    |
| `run_backtest`, `backtest_status`       | Queue a backtest of a saved strategy, then read its result when it's done.           |
| `my_backtests`, `backtest_details`      | Past backtests and the full result of one, earlier part against later test part.     |
| `test_rule`                             | Quick-test a rule on past prices, with an overfitting check. Not saved.              |
| `stock_overview`, `compare_stocks`      | One stock's numbers, or several side by side.                                        |
| `big_drops`, `invest_what_if`           | Worst falls and how long they took to recover; what an amount invested would be now. |
| `everything_about_ticker`, `stock_news` | Everything the app knows about a ticker; recent news read by the local AI.           |
| `market_today`, `market_pulse`          | How the market did, indexes, yields, oil, headlines.                                 |
| `screen_sp500`, `find_ticker`           | The S&P 500 screener; look up a ticker by company name.                              |
| `politician_trades`                     | Stock trades disclosed by members of Congress.                                       |
| `my_stocks_overview`                    | Your My stocks list at a glance.                                                     |

Each result ends with links (`http://localhost:3000/...`) that open the same view in the app. If
the app runs at another address, set `MCP_APP_URL` in `.env.local`.

## Troubleshooting

**Claude Desktop doesn't show Strategy Lab.** Quit it fully and reopen. Then check its log:
Settings → Developer → Strategy Lab → Open logs. "command not found" means the path to `npm` is
wrong: run `npm run mcp:config -- --install` again.

**"Invalid environment configuration: MONGODB_URI".** The server reads `.env.local` from the
strategy-lab folder. Run `npm run doctor` there.

**A backtest stays "waiting to start".** The worker isn't running. Start the app (`npm run dev`
or the desktop app) and ask again.

**Test it without Claude.** `npx @modelcontextprotocol/inspector npm run --silent mcp` opens a page
where you can call each tool by hand.
