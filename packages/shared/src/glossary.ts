/**
 * Plain-English explanations for every number and term the app shows.
 * Written for someone new to trading. The UI uses these for tooltips and
 * the glossary page; the CLI prints them next to results.
 */

export interface GlossaryEntry {
  term: string;
  /** One sentence, no jargon. */
  short: string;
  /** A short paragraph with an example. */
  long: string;
  /** How to judge a value, when that makes sense. */
  goodBad?: string;
}

export const METRIC_GLOSSARY = {
  totalReturn: {
    term: "Total return",
    short: "How much the account grew or shrank over the whole test.",
    long: "Ending money divided by starting money, minus one. $100,000 that ends at $150,000 is a 50% total return. It ignores how long it took, so compare it with CAGR.",
  },
  cagr: {
    term: "CAGR (compound annual growth rate)",
    short:
      "The steady yearly growth rate that would turn the starting money into the ending money.",
    long: "If $100,000 became $200,000 over 7 years, CAGR is about 10.4% a year. It smooths out good and bad years into one number, so you can compare tests of different lengths.",
    goodBad:
      "For context, the US stock market (SPY) has averaged roughly 10% a year over long periods. A strategy that makes less than simply holding SPY needs another reason to exist, such as much smaller drawdowns.",
  },
  maxDrawdown: {
    term: "Max drawdown",
    short: "The biggest drop from a high point to a later low point, before a new high.",
    long: "If the account peaked at $120,000 and later fell to $90,000, that's a 25% drawdown. It's the worst loss you would have had to sit through. People abandon strategies during drawdowns, so ask yourself whether you'd really have held on.",
    goodBad:
      "SPY fell about 34% in early 2020 and about 25% in 2022. Under 15% is gentle, 20 to 35% is stock-market-like, over 40% is painful for most people.",
  },
  longestDrawdownDays: {
    term: "Longest drawdown",
    short: "The longest stretch, in trading days, spent below a previous high.",
    long: "About 252 trading days make a year. A long drawdown can be harder to live with than a deep one, because nothing seems to work for months.",
  },
  sharpe: {
    term: "Sharpe ratio",
    short: "Return per unit of bumpiness: how much you earned for the ups and downs you endured.",
    long: "Average daily return divided by how much daily returns swing around, scaled to a year. Two strategies that both make 10% a year: the one with the smoother ride has the higher Sharpe. This app assumes a 0% risk-free rate to keep it simple.",
    goodBad:
      "Below 0.5 is weak, 0.5 to 1 is ordinary (buy-and-hold SPY is often around 0.6 to 0.9), above 1 is good, and above 2 on daily data usually means something is wrong with the test, like look-ahead or overfitting.",
  },
  sortino: {
    term: "Sortino ratio",
    short: "Like Sharpe, but only counts the downward swings as bad.",
    long: "Big up days don't hurt you, so Sortino only penalizes down days. It's usually higher than Sharpe. A big gap between them means most of the bumpiness was on the upside.",
    goodBad: "Read it like Sharpe: above 1 is good, under 0.5 is weak.",
  },
  winRate: {
    term: "Win rate",
    short: "The share of finished trades that made money.",
    long: "7 winners out of 10 trades is a 70% win rate. It says nothing about size: a strategy can win 30% of the time and still do well if the winners are much bigger than the losers. Trend-following strategies often win only 30 to 45% of trades.",
  },
  profitFactor: {
    term: "Profit factor",
    short: "Dollars won on winning trades divided by dollars lost on losing trades.",
    long: "If winners made $30,000 in total and losers lost $20,000, the profit factor is 1.5. Below 1 means the strategy lost money overall.",
    goodBad:
      "Under 1 loses money, 1 to 1.3 is thin (costs can wipe it out), 1.5 to 2 is solid, above 3 with few trades is probably luck.",
  },
  avgWin: {
    term: "Average win",
    short: "How much a typical winning trade made, as a percent of the money put in.",
    long: "Compare it with the average loss. A good strategy usually either wins often or wins big when it wins.",
  },
  avgLoss: {
    term: "Average loss",
    short: "How much a typical losing trade lost, as a percent of the money put in.",
    long: "Stops exist to keep this number small. If the average loss is bigger than the average win, you need a high win rate to come out ahead.",
  },
  exposure: {
    term: "Exposure",
    short: "The share of days the strategy held at least one position.",
    long: "40% exposure means the money was in the market 40% of the days and sitting in cash the rest. Lower exposure means less time at risk, so a strategy that matches buy-and-hold with 40% exposure is doing something useful.",
  },
  tradeCount: {
    term: "Trade count",
    short: "How many round trips (buy, then sell) the strategy made.",
    long: "Small numbers make every other metric unreliable. With fewer than about 30 trades, one or two lucky trades can make a strategy look great.",
    goodBad:
      "Under 10 trades: treat results as anecdotes. 30 or more: the numbers start to mean something.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export type MetricKey = keyof typeof METRIC_GLOSSARY;

export const EXIT_REASON_GLOSSARY = {
  rule: {
    term: "Exit rule",
    short: "One of the strategy's sell conditions became true at the close.",
    long: "The rules are checked after each day's close, so the sale happens at the next morning's open.",
  },
  stopLoss: {
    term: "Stop loss",
    short:
      "The price fell a set amount below what you paid, so the position was sold to cap the loss.",
    long: "An 8% stop loss on a $100 purchase sells once the price closes at $92 or lower. It's insurance against one bad trade doing a lot of damage.",
  },
  trailingStop: {
    term: "Trailing stop",
    short:
      "The price fell a set amount below its best close since you bought, so the position was sold.",
    long: "A 10% trailing stop follows the price up but never down. If you bought at $100 and the best close since then was $120, the stop sits at $108. It lets winners run and gives back at most a fixed slice of the gains.",
  },
  takeProfit: {
    term: "Take profit",
    short:
      "The price rose a set amount above what you paid, so the position was sold to lock in the gain.",
    long: "A 25% take profit on a $100 purchase sells once the price closes at $125 or higher.",
  },
  timeStop: {
    term: "Time stop",
    short: "The position was held for the maximum number of days the strategy allows.",
    long: "Some ideas only make sense for a short time. A time stop sells after a fixed number of trading days, win or lose.",
  },
  endOfData: {
    term: "Still open",
    short: "The test ended while this position was still held.",
    long: "It's valued at the last close but not counted as a finished trade in win rate or profit factor.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const CONCEPT_GLOSSARY = {
  paperTrading: {
    term: "Paper trading",
    short: "Running a strategy forward on new prices with pretend money, to see if it holds up.",
    long: "A backtest replays the past, where you already know what happened. Paper trading only uses days that hadn't happened yet when you started, so it's the fairest test there is. The catch is time: it takes months to learn much.",
  },
  playMoneyPot: {
    term: "Play-money pot",
    short:
      "A pretend amount of money that follows the strategies you picked, one trading day at a time.",
    long: "Each evening the lab reads the new closing prices, lets the rules decide, and fills their orders at the next day's open with costs, exactly like a backtest but only on new days. No real orders are ever placed. Compare it with the same money simply sitting in SPY.",
  },
  followedRule: {
    term: "Followed rule",
    short: "A tested strategy you've asked to see on the Today page each evening.",
    long: "The Today page replays the rule over all stored history every evening and reports where it stands after the latest close: buy, sell, keep holding or stay out. It's what the rule would do if you had followed it all along, not a prediction.",
  },
  longTermHolding: {
    term: "Long-term holding",
    short: "A stock you mean to keep for years, whatever the short-term rules say.",
    long: "Marking a stock this way keeps its daily signals on the Today page but labels them as information only. Selling long-term winners has real costs: taxes on the gain, and the risk of missing the rebound.",
  },
  rsu: {
    term: "RSU (restricted stock unit)",
    short: "Shares your employer has promised you, which become yours bit by bit on set dates.",
    long: "An employer might grant you 15,000 RSUs that arrive over four years. Until a date arrives the shares aren't yours: if you leave the company, the ones still waiting are usually lost. That's why the lab keeps them apart from what you own.",
  },
  vesting: {
    term: "Vesting",
    short: "The moment promised shares actually become yours.",
    long: "On each vest date a batch of shares lands in your stock plan account (E*TRADE for many employers). They count as pay that day, so tax is usually taken by holding back or selling some of them: expect fewer shares to arrive than the schedule says. A common pattern is a one-year 'cliff' (a big first batch after a year) and then a smaller batch every three months.",
  },
  unvested: {
    term: "Unvested shares",
    short: "Promised shares whose vest date hasn't come yet. Not yours yet.",
    long: "Their value here is just today's price times the number of shares, before tax. The real amount depends on the price on each vest day, which nobody knows ahead of time. When they vest, that day's price becomes their price paid (cost basis).",
  },
  costBasis: {
    term: "Price paid (cost basis)",
    short: "What you paid for your shares, including any you added later.",
    long: "If you bought 10 shares at $100 and later 10 more at $150, you paid $2,500 in total, an average of $125 a share. Brokers call this the cost basis. It's what your gain or loss is measured against, and what taxes are worked out from when you sell.",
  },
  marketValue: {
    term: "Value",
    short: "What your shares are worth at the latest closing price.",
    long: "Shares times the latest price. 40 shares of a $195 stock are worth $7,800. It changes every trading day, and you only get it if you sell.",
  },
  unrealizedGain: {
    term: "Gain since you bought (unrealized)",
    short: "Value now minus what you paid, for shares you still own.",
    long: "Shares bought for $5,000 that are worth $7,800 today show a $2,800 gain, or 56%. It's called unrealized because it's on paper until you sell; it can grow or shrink before then. Dividends you were paid in cash aren't counted.",
  },
  daysGain: {
    term: "Today's change",
    short: "How much your holdings' value moved from the previous close to the latest close.",
    long: "If your stocks were worth $30,000 yesterday and $30,300 at today's close, today's change is +$300, or +1%. Day-to-day moves of 1 or 2% are normal for stocks and say little about the long run.",
  },
  portfolioWeight: {
    term: "Share of your portfolio",
    short: "How much of your invested money is in this one holding.",
    long: "$7,800 in one stock out of $31,000 invested is 25%. A big share in one company means its bad days are your bad days. Many people keep any single stock under 5 to 10%, though funds like an S&P 500 ETF already hold hundreds of companies.",
  },
  momentum: {
    term: "Momentum",
    short: "The tendency of prices that have been rising to keep rising for a while.",
    long: "A momentum strategy buys whatever has gone up most recently, for example over the last 3 months, and moves on when it stalls. It has worked over long periods, but it can reverse sharply when the market turns.",
  },
  shortTermTax: {
    term: "Short-term gains tax",
    short: "In the US, profit on something held a year or less is taxed like ordinary income.",
    long: "Profit on something held more than a year is usually taxed at a lower long-term rate. Strategies that trade often create mostly short-term gains, so in a taxable account they keep less of their profit than the backtest shows. Retirement accounts avoid this.",
  },
  backtest: {
    term: "Backtest",
    short: "Replaying your rules over past prices to see what would have happened.",
    long: "It's a simulation, not a prediction. A good backtest is a filter for bad ideas: if it fails on the past, it's unlikely to work in the future. Passing doesn't guarantee anything.",
  },
  inSample: {
    term: "In-sample",
    short: "The earlier part of the history, where you're allowed to tinker with the rules.",
    long: "You look at these results while you adjust the strategy. Because you tuned the rules on this data, results here are flattering.",
  },
  outOfSample: {
    term: "Out-of-sample",
    short:
      "The later part of the history, kept aside to check the rules on data they weren't tuned on.",
    long: "This is the honest test. If a strategy does well in-sample and badly out-of-sample, it probably memorized the past (overfitting) instead of finding something real.",
  },
  overfitting: {
    term: "Overfitting",
    short: "Tuning rules so closely to past data that they stop working on new data.",
    long: "With enough tweaks, any rule set can look brilliant on history. The tell is a big drop from in-sample to out-of-sample results.",
  },
  settingsGrid: {
    term: "Settings grid (parameter sweep)",
    short:
      "Running the same rules many times, once for each combination of a couple of their numbers.",
    long: "For a 50/200-day golden cross you might try every short average from 20 to 80 and every long average from 100 to 300. Each square of the heatmap is one full backtest. It shows whether the idea works across many settings (a broad hill of good squares) or only at one lucky spot (a lone peak).",
    goodBad:
      "Read the test-period heatmap, not the practice one. Good: the best practice square still sits among good squares in the test period. Bad: the best practice square is surrounded by poor ones, or turns red in the test.",
  },
  heatmap: {
    term: "Heatmap",
    short:
      "A grid of colored squares, one per combination of settings, colored by how well it did.",
    long: "Green squares made money, red squares lost it; the stronger the color, the bigger the number. Look for big smooth patches of the same color. A single bright square in a sea of red is almost always luck.",
  },
  walkForward: {
    term: "Walk-forward test",
    short:
      "Replaying history one year at a time: pick the best setting from the years before, then see how it did the year after.",
    long: "It copies what you'd really do: you can only choose settings from the past, then you have to live with the next year. If walk-forward results are far below what the best square on the heatmap shows, the heatmap was flattering you. It's the most honest number on the page.",
    goodBad:
      "Good: it still beats just holding SPY and keeps most of what the picks showed when they were picked. Bad: it trails SPY, or the picks keep changing every year (no setting is reliably best).",
  },
  practicePeriod: {
    term: "Practice years (walk-forward)",
    short: "How many past years each walk-forward pick looks at.",
    long: "With 3 practice years, the pick for 2022 is the setting that did best in 2019 to 2021. More years means steadier picks that react slower; fewer means quicker but jumpier picks.",
  },
  lookAhead: {
    term: "Look-ahead bias",
    short: "Accidentally using information the strategy couldn't have known at the time.",
    long: "For example, deciding to buy using today's closing price and then buying at today's open, which already happened. This engine decides after the close and always fills at the next day's open, so it can't do that.",
  },
  benchmark: {
    term: "Benchmark (buy and hold SPY)",
    short: "What you'd have made by buying SPY on day one and doing nothing.",
    long: "SPY is a fund that holds the 500 largest US companies. It's the baseline: if a strategy can't beat doing nothing, or at least match it with less pain, it isn't worth the effort.",
  },
  slippage: {
    term: "Slippage",
    short:
      "Getting a slightly worse price than the one you saw, because markets move and there's a gap between buy and sell prices.",
    long: "Measured in basis points (bps). 1 bp is 0.01%. With 5 bps, a $100 share costs $100.05 to buy and sells for $99.95. The engine always makes slippage work against you.",
  },
  commission: {
    term: "Commission",
    short: "The broker's fee per trade.",
    long: "Many US brokers charge $0 for stocks and ETFs today, but including a small amount keeps the test honest about trading often.",
  },
  adjustedPrice: {
    term: "Adjusted price",
    short: "Past prices rescaled so splits and dividends don't look like crashes.",
    long: "When a stock splits 4-for-1, the price drops from $400 to $100 overnight, but nobody lost money. Adjusted prices divide the older history by 4 so charts and indicators stay smooth. Dividends are handled the same way. The rules use adjusted prices; dollar amounts and share counts use the real (raw) prices you would have traded at.",
  },
  nextOpenFill: {
    term: "Next-day open fill",
    short: "Orders decided after today's close are filled at tomorrow's opening price.",
    long: "That's how a person checking signals in the evening would actually trade. It also prevents look-ahead bias.",
  },
  etf: {
    term: "ETF",
    short: "A fund you buy like a single stock that holds a basket of many stocks.",
    long: "SPY holds the S&P 500, QQQ the 100 largest Nasdaq companies, IWM small companies, and the XL* funds each hold one sector, such as XLK for technology.",
  },
  warmUp: {
    term: "Warm-up period",
    short: "The days at the start of a test when indicators don't have enough history yet.",
    long: "A 200-day average needs 200 days of prices before it has a value, so a strategy using it can't trade in its first 200 days.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const INDICATOR_GLOSSARY = {
  sma: {
    term: "SMA (simple moving average)",
    short: "The average closing price over the last N days.",
    long: "A 50-day SMA is the average of the last 50 closes. It smooths out daily noise to show the trend. When the price is above its SMA, the trend is usually up.",
  },
  ema: {
    term: "EMA (exponential moving average)",
    short: "A moving average that gives more weight to recent days.",
    long: "It reacts faster to new moves than an SMA of the same length, at the cost of more false signals.",
  },
  rsi: {
    term: "RSI (relative strength index)",
    short: "A 0 to 100 score of how strongly the price has been rising versus falling lately.",
    long: "Above 70 is often called overbought (it rose a lot, a pullback may come). Below 30 is called oversold. These are rules of thumb, not laws.",
  },
  macd: {
    term: "MACD",
    short: "The gap between a fast and a slow moving average, used to spot changes in momentum.",
    long: "When the MACD line crosses above its signal line, momentum is turning up. The histogram is the distance between the two lines.",
  },
  atr: {
    term: "ATR (average true range)",
    short: "How much the price typically moves in a day, in dollars.",
    long: "An ATR of $2 means the price usually swings about $2 a day. It's handy for setting stops that fit how jumpy a stock is: a 2×ATR stop is wider on a volatile stock.",
  },
  bbands: {
    term: "Bollinger Bands",
    short: "A band around a moving average, two standard deviations above and below.",
    long: "Most closes land inside the bands. A close outside them means an unusually big move. percentB says where the price sits: 0 is the lower band, 1 is the upper band.",
  },
  highest: {
    term: "Highest (rolling high)",
    short: "The highest value over the last N days, including today.",
    long: "Used for breakouts: a close above yesterday's 20-day high means the price just hit a new 20-day high. Compare against yesterday's value (offset 1), or the rule can never be true.",
  },
  stochastic: {
    term: "Stochastic",
    short:
      "0 to 100: where today's close sits between the highest and lowest prices of the last 14 days.",
    long: "100 means it closed at the top of that two-week range, 0 at the bottom. Over 80 is often read as 'stretched up', under 20 as 'stretched down'. Traders also watch the fast line (%K) crossing the slow one (%D) as a sign momentum is turning. In a strong trend it can sit above 80 for weeks, so it's a clue, not a sell signal.",
  },
  adx: {
    term: "ADX (average directional index)",
    short: "How strong the trend is, 0 to 100, whether it's going up or down.",
    long: "Under 20 the price is mostly drifting sideways; over 25 there's a real trend; over 40 it's a strong one. ADX doesn't say which way: the green +DI line above the red −DI line means the push is upward, the other way round means downward. Useful for deciding whether trend-following rules (like moving-average crosses) are worth trusting right now.",
  },
  obv: {
    term: "OBV (on-balance volume)",
    short: "A running total of volume: up days add their volume, down days take it away.",
    long: "The number itself means nothing; its direction does. OBV rising while the price goes sideways suggests buyers are quietly piling in. The price making new highs while OBV doesn't suggests fewer people are behind the move.",
  },
  supertrend: {
    term: "Supertrend",
    short:
      "A line that follows the price: green below it in an uptrend, red above it in a downtrend.",
    long: "It sits three 'typical daily swings' (ATR) away from the price and only moves in the trend's direction, so it works like a trailing stop. When the price closes through it, it flips color: that's when the trend is said to have changed. It's slow on purpose, so it ignores small wiggles but also reacts late.",
  },
  psar: {
    term: "Parabolic SAR",
    short: "Dots that trail the price and flip sides when the trend turns.",
    long: "Dots under the price mean an uptrend, dots above it a downtrend. The dots creep closer the longer a trend runs, so a pause soon touches them and flips them. Many people use the dots as a trailing stop. It works best in clear trends and flips a lot when the price goes sideways.",
  },
  donchian: {
    term: "Donchian channel (20-day high and low)",
    short: "The highest high and lowest low of the last 20 days, with the middle between them.",
    long: "A close above the top line is a new 20-day high, which is the classic 'breakout' signal used by trend followers; a close below the bottom is a breakdown. The channel's width shows how much the stock has been moving.",
  },
  lowest: {
    term: "Lowest (rolling low)",
    short: "The lowest value over the last N days, including today.",
    long: "The mirror of Highest, used for breakdowns and some stop rules.",
  },
  crossesAbove: {
    term: "Crosses above",
    short: "Line A was at or below line B yesterday and is above it today.",
    long: "The classic example is the golden cross: the 50-day average crossing above the 200-day average, read as the start of an uptrend.",
  },
  crossesBelow: {
    term: "Crosses below",
    short: "Line A was at or above line B yesterday and is below it today.",
    long: "The 50-day average crossing below the 200-day is called a death cross.",
  },
} as const satisfies Record<string, GlossaryEntry>;

/** Basic vocabulary from the rule format spec's "Start here" section. */
export const BASICS_GLOSSARY = {
  bar: {
    term: "Bar",
    short:
      "One day of trading for one ticker: the open, high, low and close prices, plus how many shares traded (volume).",
    long: 'Everything in the app is calculated from daily bars. "OHLCV" is short for open, high, low, close, volume.',
  },
  symbol: {
    term: "Ticker (symbol)",
    short: "The short code for something you can buy, like SPY or QQQ.",
    long: "Rules run separately on each ticker in your universe.",
  },
  universe: {
    term: "Universe",
    short: "The list of tickers the strategy is allowed to buy.",
    long: "A smaller universe is easier to follow and check by hand. For now the app uses a fixed list of ETFs.",
  },
  strategy: {
    term: "Strategy",
    short: "A written set of rules for when to buy, when to sell and how much to buy.",
    long: "Writing rules down means you can test them on past data instead of guessing.",
  },
  signal: {
    term: "Signal",
    short: 'The moment a rule says "buy" or "sell" for a ticker.',
    long: "Signals are what paper trading will alert you about later.",
  },
  position: {
    term: "Position",
    short: "Shares of a ticker you currently own.",
    long: "The app holds at most one position per ticker.",
  },
  longOnly: {
    term: "Long only",
    short: "You only make money when prices go up. You buy first and sell later.",
    long: 'Betting on prices falling ("shorting") has unlimited risk and is left out for now.',
  },
  equity: {
    term: "Equity (account value)",
    short: "Your cash plus the current value of everything you own.",
    long: "Position sizes and returns are measured against equity.",
  },
  indicator: {
    term: "Indicator",
    short: "A number calculated from recent prices that summarizes what the price has been doing.",
    long: 'Rules compare indicators ("is the short-term average above the long-term one?") instead of reading charts by eye.',
  },
  period: {
    term: "Period",
    short: 'How many past days an indicator looks at, like the 50 in "50-day average".',
    long: "Short periods react quickly but are jumpy. Long periods are smoother but slow to react.",
  },
  survivorship: {
    term: "Survivorship bias",
    short: "Testing only on tickers that still exist today, which leaves out the ones that failed.",
    long: "It flatters results. Using broad ETFs keeps it small.",
  },
} as const satisfies Record<string, GlossaryEntry>;

/** Words used in the rule builder. */
export const RULES_GLOSSARY = {
  entryRule: {
    term: "Buy rules (entry)",
    short: "The conditions that must all be true to buy.",
    long: "Defines what an opportunity looks like to you. They're checked after each day's close; the buy happens at the next morning's open.",
  },
  exitRule: {
    term: "Sell rules (exit)",
    short: "The conditions where any one being true means sell.",
    long: "Deciding the exit before you buy is how you avoid holding a loser out of hope. Stops (below) are another way to sell.",
  },
  crossover: {
    term: "Crossover",
    short: "The day one line moves from below another line to above it (or the reverse).",
    long: "It marks the moment something changes, like the start of an uptrend, instead of every day it stays true. Without it you'd buy over and over.",
  },
  goldenCross: {
    term: "Golden cross / death cross",
    short: "The 50-day average crossing above the 200-day average (golden) or below it (death).",
    long: "A well-known, simple trend signal. It's slow, so it catches big trends and misses quick moves.",
  },
  offset: {
    term: "Days ago (offset)",
    short: "Look back this many days. 0 means today's close, 1 means yesterday.",
    long: "Lets a rule compare today to the past, like \"today's close is above yesterday's 20-day high\".",
  },
  parameter: {
    term: "Parameter",
    short:
      "A number in your rules that you can change without rewriting them, like the 50 and 200 in a golden cross.",
    long: "Lets you try variations. Careful: trying many and keeping the best is exactly how overfitting happens.",
  },
  sizing: {
    term: "Position sizing",
    short: "How much to buy when a buy signal fires.",
    long: "Small, consistent sizes keep one bad trade from wiping out many good ones.",
  },
  percentEquity: {
    term: "Percent of account",
    short: "Spend a fixed share of your account, like 10%, on each new position.",
    long: "Simple, and positions grow or shrink as your account does.",
  },
  riskPercent: {
    term: "Risk percent",
    short:
      "Size the trade so that if the stop is hit you lose a fixed share of your account, like 1%.",
    long: "Every trade risks the same amount, whether the ticker is calm or jumpy.",
  },
  maxPositions: {
    term: "Max positions",
    short: "The most tickers you'll hold at once.",
    long: "Caps how spread out, or how concentrated, you are.",
  },
  initialCapital: {
    term: "Starting money",
    short: "The pretend account balance the test starts with.",
    long: "It only matters for dollar amounts and whole-share rounding. Percent results barely change with it.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const RESEARCH_GLOSSARY = {
  sp500: {
    term: "S&P 500",
    short: "A list of about 500 of the biggest US companies, picked by a committee.",
    long: "When people say 'the market went up 1% today' they usually mean the S&P 500. SPY is a fund that holds all of them, so its price tracks the index. It's the usual yardstick: if a stock or a rule can't beat simply holding SPY, it needs another reason to exist.",
  },
  sector: {
    term: "Sector",
    short: "The broad kind of business a company is in, such as Technology or Health Care.",
    long: "The S&P 500 sorts companies into 11 sectors (the official name is GICS). Stocks in the same sector often move together, because the same news affects them: oil prices for Energy, interest rates for Financials and Utilities.",
  },
  week52High: {
    term: "1-year high (52-week high)",
    short: "The highest closing price over the past year.",
    long: "'12% below its 1-year high' means the price would have to rise about 14% to get back there. Near the high often means investors have been keen lately; far below it means something went wrong or the mood soured. This app uses closing prices adjusted for splits and dividends, so the numbers can differ a little from a quote site.",
  },
  volatility: {
    term: "Volatility",
    short: "How much the price usually swings, as a yearly percentage.",
    long: "Worked out from a year of daily moves. Divide by about 16 to get a typical day: 32% volatility means a typical day moves around 2% up or down. Higher volatility means a bumpier ride and bigger possible drops, in both directions.",
    goodBad:
      "The whole S&P 500 is usually 12 to 20%. Many big, steady companies are 15 to 25%; 35% or more is bumpy; over 50% is wild.",
  },
  beta: {
    term: "Beta",
    short: "How much a stock tends to move when the whole market (S&P 500) moves.",
    long: "Beta 1.5 means that on days the S&P 500 rose 1%, this stock rose about 1.5% on average, and fell about 1.5% on its 1% down days. Beta 0.5 means it moved about half as much. It describes the past year only and is an average: on any single day the stock can do something completely different.",
    goodBad:
      "Around 1 moves with the market. Under 0.8 is calmer than the market; over 1.3 amplifies it.",
  },
  correlation: {
    term: "Correlation",
    short: "From −1 to 1: how often two things move in the same direction on the same day.",
    long: "1 means they always move together, 0 means there's no link, −1 means one goes up when the other goes down. Two stocks with a correlation of 0.9 give you little protection from each other: when one has a bad day, the other usually does too. Owning things with low correlation is what people mean by diversification.",
    goodBad:
      "Most big US stocks are 0.4 to 0.7 with the S&P 500. Above 0.8 is very tied to it; under 0.3 marches to its own drum.",
  },
  steadiness: {
    term: "Steadiness",
    short: "From 0 to 1: how close the past year's prices were to a straight line.",
    long: "The app draws the best straight line through a year of prices (on a percentage scale) and measures how well it fits. 0.9 means the price mostly marched in one direction; 0.2 means it wandered up and down. It says nothing about the direction by itself, so read it next to the 1-year change.",
  },
  trend200: {
    term: "Trend (200-day average)",
    short:
      "Whether the price is above or below its average of the last 200 trading days, and which way that average is heading.",
    long: "The 200-day average (about 10 months) smooths out the daily noise. Above a rising average is the usual meaning of 'in an uptrend'; below a falling one is a downtrend. It looks backwards: trends can end at any time.",
  },
  dollarVolume: {
    term: "Daily trading volume",
    short: "Roughly how many dollars' worth of the stock change hands on a typical day.",
    long: "Shares traded times the price, averaged over three months. Big numbers mean it's easy to buy or sell at a fair price. Under about $5 million a day, the gap between buying and selling prices can be wide, and the costs a backtest assumes may be too low.",
  },
  screener: {
    term: "Screener",
    short: "A filter that lists the stocks matching some conditions you pick.",
    long: "'Within 3% of its 1-year high' or 'calmer than average' are screens. A screen is a way to find stocks worth reading about, not a recommendation: matching says what has happened, not what will. Test any idea from a screen with a rule and a backtest before trusting it.",
  },
  pullback: {
    term: "Pullback (dip)",
    short: "A drop of roughly 5 to 20% in a stock that has been rising for a while.",
    long: "Some investors look for pullbacks as a chance to buy something they like at a lower price. The risk: you only know afterwards whether it was a pause in a rise or the start of a long fall.",
  },
  similarDays: {
    term: "Days like today",
    short:
      "Earlier days when the stock was in a similar spot: about as far from its 200-day average and its 1-year high, after a similar 3 months.",
    long: "The app scores every past day on those three things, keeps the 25 closest (at least a month apart so one long stretch doesn't count many times), and shows what happened next. It's a small sample from one stock's own history, and the reasons the price was there back then were different. Treat it as 'this has happened before, and here is how it went', never as a forecast.",
  },
  rangeOfOutcomes: {
    term: "Range of outcomes",
    short:
      "The spread of results: the middle one, and the ones that 1 in 10 did worse or better than.",
    long: "If 20 past buys returned between −30% and +60% a year later, the middle (median) might be +8%, with 1 in 10 worse than −18% and 1 in 10 better than +40%. The middle is a typical result; the bad end is what you should be ready to sit through.",
  },
  concentration: {
    term: "Concentration",
    short: "How much of everything you own rides on one company.",
    long: "If one stock is 40% of your money, a 50% fall in that stock costs you 20% of everything. Stock awards from an employer count too: unvested shares aren't yours yet, but your future money (and often your job) already depends on that company. Many people keep any single company under 10 to 20% of their total.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const CHART_GLOSSARY = {
  candlestick: {
    term: "Candlestick",
    short: "One bar per day showing where the price opened, closed, and how high and low it went.",
    long: "The thick body runs from the day's opening price to its closing price. Green (hollow on some apps) means it closed higher than it opened; red means it closed lower. The thin lines above and below, called wicks, reach the day's highest and lowest prices. A long wick means the price went somewhere during the day and got pushed back.",
  },
  ohlc: {
    term: "Open, high, low, close",
    short: "The four prices that sum up a trading day.",
    long: "Open is the first trade of the day, close the last, high and low the extremes in between. Most daily charts, rules and returns use the close, because it's the price the whole market agreed on at the end of the day.",
  },
  volume: {
    term: "Volume",
    short: "How many shares changed hands that day.",
    long: "Volume bars sit under the price. A big move on much higher volume than usual means lots of buyers or sellers acted on it, which traders read as a more serious move. A move on thin volume is easier to reverse. Volume is adjusted for splits, so a 4-for-1 split doesn't look like a sudden jump in trading.",
  },
  logScale: {
    term: "Log scale",
    short:
      "A price axis where equal distances mean equal percent changes, not equal dollar changes.",
    long: "On a normal axis a move from $10 to $20 looks tiny next to a move from $100 to $110, even though the first doubled your money and the second made 10%. On a log axis $10 to $20 and $100 to $200 look the same height. Use it for long periods, when a stock has grown a lot.",
  },
  percentScale: {
    term: "Percent scale",
    short: "The price axis shows the change since the first day on screen, in percent.",
    long: "Handy for reading 'how much did it move over this stretch' straight off the chart. Drag or zoom and the zero point moves to the new first day.",
  },
  crosshair: {
    term: "Crosshair",
    short: "The cross that follows your pointer, with that day's exact numbers in the corner.",
    long: "Point at any day to read its open, high, low, close, volume and indicator values. On a phone, press and hold.",
  },
  measure: {
    term: "Measure",
    short: "Pick two days on the chart and see how much the price changed between them.",
    long: "Turn on Measure, click a starting day, then an ending day. You get the change in percent and dollars, the number of days, and the S&P 500's change over the same days for comparison.",
  },
  trendLine: {
    term: "Trend line",
    short: "A straight line you draw through two turning points of the price.",
    long: "Draw it through two lows in a rising stock, or two highs in a falling one. If the price keeps bouncing off it, people treat it as the trend's floor (or ceiling); a close through it hints the trend may be over. It's your own drawing, so it only means what you put into it.",
  },
  priceLevel: {
    term: "Price level (support and resistance)",
    short: "A flat line at a price where the stock turned before.",
    long: "Prices often stall near old highs (called resistance) and old lows (called support), because many people remember those prices and buy or sell there. Mark them to see how the price behaves when it gets back to them.",
  },
  fibonacci: {
    term: "Fibonacci retracement",
    short: "Lines at 23.6%, 38.2%, 50%, 61.8% and 78.6% of a big move.",
    long: "After a big rise, the price usually gives some back before going on. Traders watch these levels for where that pullback might stop; 38.2% to 61.8% is the zone people watch most. The numbers come from a famous math sequence, and they work mostly because so many people watch them. Treat them as places to look, not predictions.",
  },
  splitAdjusted: {
    term: "Split-adjusted price",
    short:
      "Prices before a stock split are divided by the split, so the chart doesn't fall off a cliff on split day.",
    long: "After a 4-for-1 split each share is worth a quarter as much, but you own four times as many: nothing really changed. Trading apps divide older prices by 4 so the line stays smooth. 'As traded' on this chart means split-adjusted only, like most trading apps; 'with dividends' also lowers older prices a little for each dividend paid, which is what the rules and returns in this app use.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const WHATIF_GLOSSARY = {
  lumpSum: {
    term: "Lump sum",
    short: "Investing all your money at once, on one day.",
    long: "The opposite of spreading it out over time. Historically a lump sum has usually ended up ahead, because markets rise more often than they fall, but it hurts more if you happen to invest right before a big drop.",
  },
  dca: {
    term: "Dollar-cost averaging",
    short: "Investing the same amount on a schedule, such as $500 every month, whatever the price.",
    long: "Your fixed amount buys more shares when the price is low and fewer when it's high. It takes the guesswork out of picking a day, and it softens the blow of investing right before a drop. Most retirement plans work this way.",
  },
  recovery: {
    term: "Recovery time",
    short: "How long it took to climb back to the previous high after a drop.",
    long: "A 30% drop needs a 43% gain to get back to even, and that can take months or years. Recovery time tells you how long your money would have been under water.",
  },
  ruleOf72: {
    term: "Rule of 72",
    short:
      "Divide 72 by a yearly return to get roughly how many years it takes to double your money.",
    long: "At 10% a year, 72 / 10 is about 7 years to double. At 4% it's 18 years. It works the other way too: to double in 3 years you'd need about 24% a year, every year, which almost nothing does reliably without a big risk of losing a lot along the way.",
  },
  pastStarts: {
    term: "Past starting days",
    short: "Every day in the past you could have started from, each replayed with your amounts.",
    long: "The goal page pretends you invested your money on a past day (one start every week), adds your monthly amount, and watches whether the balance reached your goal and how long it took. Counting how many of those starts made it by each year shows the range of luck you could have had, not just one average. A start only counts for year N if there are N full years of prices after it.",
  },
  rebalance: {
    term: "Setting a mix back to its split",
    short:
      "Once a year, selling a little of what grew and buying what lagged so the mix is back to, say, 70/30.",
    long: "If you put 70% in an S&P 500 fund and 30% in your own stocks, the split drifts as prices move: a great year for your stocks might leave you at 60/40. Setting it back (people call it rebalancing) keeps the risk you chose. The mix builder does this once a year, which is what most people realistically do.",
  },
  diversification: {
    term: "Not all eggs in one basket",
    short: "Spreading money over many companies so one bad one can't sink the whole goal.",
    long: "An S&P 500 fund owns 500 companies, so a single one collapsing barely shows. A handful of your own picks can grow faster, but one bad year in one company can take a big bite. Mixing the two is a common middle road: some of the upside of your picks, with a cushion under it. Diversification is the textbook word for it.",
  },
  bearMarket: {
    term: "Bear market",
    short: "A fall of 20% or more from a recent high in a stock or the whole market.",
    long: "A 10% fall is usually called a correction, 20% a bear market. The S&P 500 has had several since 2016: early 2020 (COVID), 2022 (inflation and rising interest rates), and a near miss in spring 2025.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const POLITICIAN_GLOSSARY = {
  stockAct: {
    term: "STOCK Act report",
    short:
      "A public form members of Congress must file within 45 days of buying or selling a stock, for themselves, their spouse or their children.",
    long: 'The 2012 STOCK Act made members of Congress report each trade over $1,000 on a "periodic transaction report". The House Clerk and the Senate publish them for free. The lab downloads them each evening and reads the online-filed ones; paper forms are scanned pictures it can\'t read, so those are listed with a link.',
  },
  reportDelay: {
    term: "Reporting delay",
    short: "Days between the trade and the day the report went public.",
    long: 'The law allows up to 45 days, and some reports are later still. Nobody outside knew about the trade until the report, so anything you copy starts on the report day. A big part of any "they beat the market" story often happens in the weeks before the public finds out.',
    goodBad:
      "Under 10 days is quick. 30 to 45 days is common. Over 45 days is late (a small fine applies).",
  },
  amountRange: {
    term: "Amount range",
    short: "Reports give a dollar band, such as $1,001 to $15,000, never the exact amount.",
    long: "So you can tell a small trade from a large one, but not much more. The lab's copy-trades put the same fixed amount into every purchase instead of guessing their size.",
  },
  copyTrade: {
    term: "Copy-trading",
    short: "Buying what someone else reported buying, after their report becomes public.",
    long: "Here each reported purchase is bought at the next market open after the report day, with your chosen amount; each reported sale sells what you copied from that same person. It is play money only. People in Congress trade for many reasons (taxes, gifts to charity, a spouse's manager), and a report says nothing about why.",
  },
  sameDaysBenchmark: {
    term: "Same days in SPY",
    short:
      "The same dollars, put into SPY on the same days instead of the stock, and taken out on the same days.",
    long: "This is the fair test of copy-trading. If copying them ended with $1,200 but the same money in SPY on the same days ended with $1,250, copying didn't help; the market did the work.",
  },
  tradeOwner: {
    term: "Whose account",
    short: "Self, spouse, joint or child: whose money the trade was made with.",
    long: "Many of the best-known trades are in a spouse's account, managed by them or an adviser. They still have to be reported.",
  },
  estimatedPrice: {
    term: "Estimated price",
    short:
      "The stock's closing price on the day they traded. Reports don't say what they paid, so this is an estimate.",
    long: "Underneath is today's price and the change since. Open a trade to see the day's low-to-high range, the price when the report went public, and a rough share count: the reported dollar range divided by that day's price.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const NEWS_GLOSSARY = {
  newsLeaning: {
    term: "News leaning",
    short:
      "The AI's read of whether recent news looks good or bad for the stock, on a five-step scale.",
    long: "It weighs what happened (results, deals, share sales, insider trades), not how cheerful the headline sounds. It is not a forecast: the price usually reacts to public news within minutes, so by the time you read it, the market may already have priced it in. Treat it as a summary to check, not a signal to act on.",
    goodBad:
      "Look at the confidence and the case against. Low confidence with a thin news week means there's little to go on.",
  },
  aiConfidence: {
    term: "How sure the AI is",
    short: "Low, medium or high: how much the reading rests on solid, company-specific news.",
    long: "Low when there are only a few items, mostly press releases, or they point different ways. High only when several solid items agree. Even high confidence is the AI's reading of the news, not knowledge of the future.",
  },
  marketReaction: {
    term: "How the price reacted",
    short:
      "The stock's move on the first trading day the news could affect, and five trading days later.",
    long: "News after the 4pm close counts toward the next day. The move compares with the close before the news. Other things move prices the same day (the whole market, other news), so a move isn't proof the news caused it.",
  },
  secFiling: {
    term: "SEC filing",
    short:
      "An official report a public company (or its insiders) must file with the US Securities and Exchange Commission.",
    long: "They're free on the SEC's EDGAR site. Unlike articles, filings are the company's own legal statements, so they're the most reliable source, though written in dense legal language. The lab translates the important parts.",
  },
  form8k: {
    term: "8-K (big-event report)",
    short:
      "A report a company must file within four business days of something important happening.",
    long: "Results, a big contract, a new loan, an executive leaving, a deal to buy or sell a business. Each 8-K lists numbered items (2.02 is results, 5.02 is an executive change, 1.01 is a major agreement), which the lab turns into words.",
  },
  form4: {
    term: "Form 4 (insider trade)",
    short:
      "A report an executive, director or big owner must file within two business days of trading the company's stock.",
    long: "Only some lines mean much. An open-market purchase (code P) is someone spending their own money on the stock, often read as confidence. Sales (S) happen for many reasons. Awards (A), tax withholding (F) and option exercises (M) are mostly pay, not a view on the stock.",
  },
  form144: {
    term: "Form 144 (planned sale)",
    short: "Advance notice that an insider plans to sell shares.",
    long: "Filed before the sale; the sale itself shows up later on a Form 4. Several at once can mean insiders are cashing out, though often it's routine.",
  },
  dilution: {
    term: "Dilution (selling new shares)",
    short:
      "When a company creates and sells new shares, each existing share becomes a smaller slice of the company.",
    long: "Companies do it to raise cash. It's often read as bad for the price, especially when the company needs the money, unless the cash funds something clearly worthwhile. Registration forms (S-1, S-3) and 424B filings are how it shows up.",
  },
  pricedIn: {
    term: "Priced in",
    short: "When the market has already moved the price to reflect news everyone knows.",
    long: "Big traders read news in seconds. By the evening, the price usually already includes it. That's why good news can come with a falling price: the result was expected, or the market hoped for more.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const MARKET_GLOSSARY = {
  nasdaq: {
    term: "Nasdaq Composite",
    short:
      "An index of about 3,000 companies listed on the Nasdaq stock exchange, heavy in technology.",
    long: "Because Apple, Microsoft, Nvidia, Amazon and Google make up a big slice of it, it usually swings more than the S&P 500 on tech news. QQQ is a fund that holds the 100 biggest Nasdaq companies, so it moves very nearly the same way.",
  },
  dow: {
    term: "Dow Jones Industrial Average (the Dow)",
    short: "An index of 30 famous large US companies, around since 1896.",
    long: "It's weighted by share price rather than company size, which is old-fashioned, so a $500 stock matters more than a $50 one. People still quote it on the news; the S&P 500 is the better yardstick. DIA is a fund that holds the 30 Dow stocks.",
  },
  smallCaps: {
    term: "Small caps (small companies)",
    short:
      "Smaller public companies, usually worth a few hundred million to a few billion dollars.",
    long: "The Russell 2000 index tracks 2,000 of them, and IWM is a fund that holds it. They borrow more and sell mostly at home, so they're more sensitive to interest rates and the US economy than giants like Apple.",
  },
  tenYearYield: {
    term: "10-year Treasury yield",
    short: "The yearly interest the US government pays to borrow money for 10 years.",
    long: "It's set every day by people buying and selling government bonds. Mortgage rates follow it, and companies borrow at a bit above it. When it climbs, safe bonds compete harder with stocks for investors' money, so stock prices (especially fast-growing companies) often slip. Moves are quoted in percentage points: 4.10% to 4.20% is a rise of 0.10 points, which counts as a big day.",
    goodBad:
      "A move of 0.10 points or more in a day is large. Between about 3.5% and 4.5% has been normal for the last few years.",
  },
  vix: {
    term: "VIX (the fear gauge)",
    short:
      "How much traders expect the S&P 500 to swing over the next month, as a yearly percentage.",
    long: "It's worked out from the prices of options, which are like insurance contracts on the market. When people rush to buy protection against a drop, the VIX jumps. A VIX of 16 means traders expect the S&P 500 to move about 1% on a typical day (divide by 16).",
    goodBad:
      "Under 15 calm; 15 to 20 normal; 20 to 30 nervous; over 30 fearful. It spiked above 80 in March 2020.",
  },
  oil: {
    term: "Oil (WTI crude)",
    short: "The price of a barrel of US crude oil, the benchmark for American oil.",
    long: "Oil feeds into gas, shipping, plastics and airline tickets, so it moves inflation and company costs. Energy stocks usually rise with it; airlines and retailers usually suffer. USO is a fund that follows oil futures, so it tracks the daily direction, though not the exact price.",
  },
  gold: {
    term: "Gold",
    short: "The metal people buy as a safe store of value when they're worried.",
    long: "It often rises when fear is high, when the dollar weakens or when interest rates fall. GLD is a fund that holds real gold bars in a vault; one GLD share is worth about a tenth of an ounce of gold, so its price moves the same way as gold's.",
  },
  dollarIndex: {
    term: "US dollar index",
    short:
      "The dollar's value against a basket of other currencies such as the euro, yen and pound.",
    long: "A stronger dollar makes imports cheaper for Americans but shrinks the overseas profits of big US companies once they're converted back. The Federal Reserve publishes a broad index; UUP is a fund that rises when the dollar strengthens.",
  },
  bitcoin: {
    term: "Bitcoin",
    short: "The largest cryptocurrency: digital money with no central bank behind it.",
    long: "It trades 24 hours a day, 7 days a week, so it reacts to news before the stock market opens. It's far bumpier than stocks (a 5% day is ordinary) and tends to rise and fall with investors' appetite for risk.",
  },
  fomc: {
    term: "Fed meeting (FOMC)",
    short: "The eight-times-a-year meeting where the Federal Reserve sets its key interest rate.",
    long: "The Federal Open Market Committee decides the rate banks charge each other overnight. It ripples into mortgages, car loans, savings accounts and the price of stocks and bonds. The decision is published at 2:00 PM New York time on the meeting's last day, then the Fed chair holds a press conference.",
  },
  cpi: {
    term: "CPI (consumer price index)",
    short: "The government's monthly measure of how fast everyday prices are rising: inflation.",
    long: "The Bureau of Labor Statistics prices a basket of goods and services every month. The Fed aims for about 2% inflation a year. When CPI comes in hotter than economists expected, traders assume rates will stay high and stocks usually fall; cooler than expected usually helps.",
  },
  jobsReport: {
    term: "Jobs report",
    short:
      "The monthly count of jobs the US added and the unemployment rate, usually out on the first Friday.",
    long: "Officially the Employment Situation report from the Bureau of Labor Statistics. Markets react to the surprise against economists' forecasts. Very weak numbers raise recession fears; very strong ones can mean the Fed keeps rates high.",
  },
  earnings: {
    term: "Earnings report",
    short: "A company's results for the last three months: sales, profit, and often a forecast.",
    long: "Companies report four times a year, either before the market opens or after it closes. The stock reacts to the surprise against what analysts expected, so a big profit can still mean a falling price. Moves of 5 to 10% the next day are common.",
  },
  heatmap: {
    term: "Sector heatmap",
    short: "A grid of the market's 11 sectors, coloured green for gains and red for losses.",
    long: "The stronger the colour, the bigger the move. It shows at a glance where money went: if utilities and groceries are green while tech is red, investors are playing it safe. Each square is a sector fund (XLK for technology and so on), all the same size.",
  },
  standIn: {
    term: "Stand-in fund",
    short: "A fund shown in place of a number the lab can't get for free, or that isn't out yet.",
    long: "Official index levels and the Treasury yield come from the St. Louis Fed's free FRED site the morning after. Until then, or when there's no free source at all (gold's price, the small-company index), the hub shows a fund that tracks the same thing. Its daily % move is very close; its price is not the index level.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const DAY_TRADING_GLOSSARY = {
  dayTrading: {
    term: "Day trading",
    short:
      "Buying and selling the same stock within one day, to profit from moves of minutes or hours.",
    long: "Day traders end most days with no positions, so nothing can surprise them overnight. It's hard: studies of real accounts find most day traders lose money after costs. The tools on the Trading desk help you watch and practice; the app never places orders.",
    goodBad:
      "If you try it, start with play money or tiny amounts, set a daily loss limit, and keep a record of every trade.",
  },
  intraday: {
    term: "Intraday chart",
    short: "A chart of one day's trading, where each candle covers minutes instead of a whole day.",
    long: "A 5-minute chart of a full session has 78 candles (6½ hours × 12). Shorter candles show every wiggle; longer ones show the shape of the day. The candles here come from the free IEX feed, so their volume is IEX's share of trading only.",
  },
  timeframe: {
    term: "Timeframe (1, 5, 15 minutes)",
    short: "How much time each candle on the chart covers.",
    long: "On a 1-minute chart each candle is one minute of trading; on a 15-minute chart it's fifteen. Many day traders watch a 5-minute chart to decide and a 1-minute chart to time the entry.",
  },
  vwap: {
    term: "VWAP (volume-weighted average price)",
    short: "The average price paid for every share traded so far today.",
    long: "Every trade counts by how many shares changed hands, so busy moments count more. It restarts at each day's opening bell. Big funds judge their own buying against it, which is why day traders watch it: above VWAP, today's buyers are on average making money; below it, they're losing.",
    goodBad:
      "Price holding above a rising VWAP is a sign of strength; repeatedly failing to get back above it is a sign of weakness. It's a guide, not a rule.",
  },
  ema9: {
    term: "9-period EMA",
    short: "A fast average of the last 9 candles, with recent ones counting more.",
    long: "On a 5-minute chart that's the last 45 minutes. Day traders use it to see the short-term direction: candles riding above it mean the stock is moving up now.",
  },
  extendedHours: {
    term: "Pre-market and after-hours",
    short:
      "Trading before the 9:30 AM open (from 4 AM) and after the 4 PM close (until 8 PM), New York time.",
    long: "Fewer people trade then, so prices jump around more and the gap between buy and sell prices is wider. News like earnings often comes out in these hours. The intraday chart draws these candles faded.",
  },
  prevClose: {
    term: "Previous close",
    short: "Yesterday's final price, which today's change is measured from.",
    long: "The dashed line on the intraday chart. A stock that's above it is up on the day.",
  },
  gap: {
    term: "Gap",
    short: "When a stock opens well above or below where it closed the day before.",
    long: "If it closed at $100 and opens at $105, it 'gapped up' 5%. Gaps usually come from overnight news: earnings, an upgrade, a deal. Day traders watch whether a gap keeps going ('gap and go') or slides back toward yesterday's close ('gap fill').",
  },
  dayChange: {
    term: "Change on the day",
    short: "How far the price has moved since yesterday's close.",
    long: "A stock at $103 that closed yesterday at $100 is up 3% on the day.",
  },
  relativeVolume: {
    term: "Relative volume",
    short: "How busy a stock is compared with normal for this time of day.",
    long: "1× is a normal day; 3× means three times more shares have traded than usually have by now. The comparison allows for the fact that trading is heaviest right after the open and before the close. A stock trading far more than usual is usually reacting to news.",
    goodBad: "Over 2× is unusual, over 5× is a big event. Here both sides come from the IEX feed.",
  },
  overnight: {
    term: "Overnight",
    short: "The stretch between the 4 PM close and the next 9:30 AM opening bell.",
    long: "US stocks trade a little after the close (until 8 PM) and before the open (from 4 AM), and news keeps coming: earnings, company announcements, events abroad. Markets in Asia and Europe trade while New York sleeps. Together these decide whether stocks open higher or lower than they closed.",
  },
  eps: {
    term: "EPS (earnings per share)",
    short: "A company's profit for the quarter divided by its number of shares.",
    long: "If a company made $1 billion and has 500 million shares, EPS is $2. Analysts publish a forecast beforehand; the stock reacts to whether the real number beat or missed it, and to what the company says about the next few months. The forecasts and results here come from Finnhub and use the company's 'adjusted' numbers.",
    goodBad:
      "Beating the forecast is good news, but a stock can still fall if sales disappoint or the company lowers its outlook.",
  },
  beatMiss: {
    term: "Beat or miss",
    short: "Whether a company's results came in above or below what analysts expected.",
    long: "Analysts' average forecast is called the consensus. Coming in above it is a beat, below it a miss. Within about 2% for profit (0.5% for sales) counts as 'as expected' here. Markets care about the surprise, not the size of the profit.",
  },
  futures: {
    term: "Stock futures",
    short: "Contracts on the S&P 500 and other indexes that trade almost around the clock.",
    long: "Professionals watch S&P 500 futures overnight to see where the market will open. Live futures prices cost money, so this app uses the pre-market price of funds like SPY instead. Those only trade from 4 AM, but by then they tell much the same story.",
  },
  countryFund: {
    term: "Country fund",
    short: "A US-listed fund that holds one country's stocks, like EWJ for Japan.",
    long: "You can't easily get free live prices for Tokyo's or Frankfurt's stock indexes, but funds holding those stocks trade in New York, including pre-market from 4 AM. By then Asia has closed and Europe is half way through its day, so the fund's move tracks how that market did.",
  },
  thinTrading: {
    term: "Thin trading",
    short: "Very few shares changing hands, so one small trade can move the price a lot.",
    long: "Outside regular hours most stocks trade only a few thousand shares. A price of +6% on 200 shares may just be one person's order. This page marks such prices 'few trades' and leaves them out of the movers lists.",
  },
  scanner: {
    term: "Scanner",
    short: "A list that finds stocks matching a condition right now, like 'opened 3% higher'.",
    long: "Day traders scan a few hundred stocks every morning for the handful that are moving or busy, then study those on a chart. The Scanner page checks the S&P 500 or your own stocks about every 30 seconds while the market is open.",
  },
  liveAlert: {
    term: "Live alert",
    short:
      "An alert checked about every 30 seconds while the market is open, not just at the close.",
    long: "It pops up in the app (and as a system notification if you allow it) the moment the condition is met: a price, a big move on the day, a cross of VWAP, or unusual volume. It fires once; turn it back on from the Watchlist if you want it again.",
  },
  positionSize: {
    term: "Position size",
    short: "How many shares to buy, worked out from how much you're willing to lose.",
    long: "Decide your stop (where you're wrong) and the most you'll lose (say 1% of $10,000 = $100). If you buy at $50 with a stop at $48, each share can lose $2, so you buy 50 shares. Size comes from the risk, not from a hunch.",
    goodBad: "Most professionals risk 0.5% to 2% of their account on one trade.",
  },
  riskPerTrade: {
    term: "Risk per trade",
    short: "The most you'll lose on one trade if your stop is hit, as a share of your account.",
    long: "Risking 1% means ten losing trades in a row cost you about 10%, which you can recover from. Risking 10% means the same streak takes two-thirds of the account.",
  },
  rMultiple: {
    term: "R (reward-to-risk)",
    short: "Profit measured in units of what you risked: 2R means you made twice what you risked.",
    long: "If you risked $100 and made $200, that's +2R; a stopped-out loss is −1R. With winners of 2R, you only need to be right more than a third of the time to come out ahead.",
  },
  dailyLossLimit: {
    term: "Daily loss limit",
    short: "A dollar amount where you stop trading for the day, no matter what.",
    long: "Bad days lead to revenge trades: bigger, faster bets to win the money back. A loss limit set in a calm moment protects you from yourself. The desk counts the trades you type in (and optionally what you own) and warns you at 75% and at the limit.",
  },
  patternDayTrader: {
    term: "Pattern day trader rule",
    short:
      "A US broker rule: 4 or more day trades in 5 business days in a margin account needs at least $25,000 in it.",
    long: "A day trade is buying and selling (or selling short and buying back) the same stock on the same day. Under $25,000, brokers limit you to 3 in any 5 days or restrict the account. Cash accounts avoid the rule but must wait for money from a sale to settle (one business day) before reusing it.",
  },
  linkedCharts: {
    term: "Linked charts",
    short: "Charts that all switch to the same stock when you pick one.",
    long: "On the Trading desk, charts with the link turned on follow whatever you click in the watchlist, so you can see one stock on a 1-minute and a 5-minute chart at once while other charts keep showing the market.",
  },
  iexFeed: {
    term: "IEX feed (free live data)",
    short: "Live prices from one US stock exchange, IEX, which Alpaca gives away free.",
    long: "IEX sees roughly 2 to 3% of US stock trading. Its prices track the whole market within cents, but its volume is only IEX's share, so this app compares it with IEX's own averages. The full feed of every exchange (SIP) costs money; the paid deep order-book data (Level 2) isn't used.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const RETIREMENT_GLOSSARY = {
  retirementAccount: {
    term: "Retirement account",
    short: "A savings account with tax breaks, meant to be left alone until about age 59½.",
    long: "IRAs, 401(k)s and similar accounts hold stocks, funds or annuities like any other account, but the tax rules are different: you either skip tax on the money going in (traditional) or on the money coming out (Roth). Taking money out early usually costs a 10% penalty on top of any tax.",
  },
  traditionalIra: {
    term: "Traditional IRA",
    short:
      "A retirement account where tax is paid when you take money out, not when you put it in.",
    long: "Money goes in before tax (or you get a deduction), grows untaxed, and every dollar you later take out is taxed as income. So a $100,000 traditional IRA is worth less than $100,000 to spend: maybe $75,000 to $80,000 after tax, depending on your tax bracket then. From age 73 or 75, depending on the year you were born, you must take some out each year (required minimum distributions).",
  },
  rothIra: {
    term: "Roth IRA",
    short: "A retirement account where tax is paid before money goes in, so it comes out tax-free.",
    long: "You put in money you've already paid tax on. It grows untaxed, and after age 59½ (and 5 years) withdrawals are tax-free, including all the growth. $100,000 in a Roth is $100,000 to spend.",
  },
  k401: {
    term: "401(k)",
    short: "Your employer's retirement plan, usually funded straight from your paycheck.",
    long: "Like a traditional IRA, contributions usually go in before tax and are taxed when taken out. Many employers add a 'match' (for example 50 cents per dollar you put in, up to 6% of pay), which is free money. The choice of funds is limited to the plan's menu.",
  },
  annuity: {
    term: "Annuity",
    short:
      "A contract with an insurance company: you give it money and it promises certain results.",
    long: "Some annuities pay a fixed income for life. Others, like 'structured' or 'buffered' annuities, follow a stock index but limit both the gains (a cap) and the losses (a buffer). Money is usually tied up for years: taking out more than about 10% a year early costs a surrender charge.",
  },
  segment: {
    term: "Segment",
    short: "One slice of a structured annuity, tied to one index for a set number of years.",
    long: "A segment named 'S&P 500 Standard 6 Year -10% Buffer July 01, 2032' follows the S&P 500, lasts 6 years, protects you from the first 10% of any fall, and ends on July 1, 2032. On that day the insurer measures how far the index moved since the start and credits your result. Nothing is settled in between.",
  },
  buffer: {
    term: "Buffer",
    short: "How much of an index's fall the insurer absorbs before you lose anything.",
    long: "With a -10% buffer, if the index is down 8% at the end you lose nothing; if it's down 25% you lose 15% (the part beyond 10%). It only protects money held until the segment ends. A buffer is not a floor: big crashes still cost you.",
  },
  capRate: {
    term: "Cap (performance cap rate)",
    short: "The most a segment can earn over its whole life, however much the index rises.",
    long: "With a 10% cap on a 1-year segment, if the index rises 30% you get 10%. On a 6-year segment the cap is for all 6 years together, so a 100% cap there is about 12% a year at most. The cap is the price of the buffer's protection. Index returns also leave out dividends, which add roughly 1 to 2% a year to owning the stocks directly.",
  },
  stepUp: {
    term: "Step Up segment",
    short: "Pays a fixed rate if the index ends flat or up by any amount.",
    long: "If the step-up rate is 9% and the index rises 2%, you get 9%. If it rises 40%, you still get 9%. If it falls, the buffer works as usual. It suits a market you expect to drift sideways or up a little.",
  },
  dualDirection: {
    term: "Dual Direction segment",
    short: "Turns a small loss into a gain of the same size.",
    long: "With a -10% buffer, an index down 7% credits you +7%. Gains are paid up to the cap. A fall bigger than the buffer still loses the part beyond it.",
  },
  dualStepUp: {
    term: "Dual Step Up segment",
    short: "Pays a fixed rate if the index ends up, flat, or down by no more than the buffer.",
    long: "With an 8% rate and a -10% buffer, an index up 25%, flat, or down 9% all pay 8%. Down 15% loses 5% (the part beyond the buffer).",
  },
  interimValue: {
    term: "Segment interim value",
    short: "What a segment is worth today if you took the money out before it ends.",
    long: "Before maturity the insurer values a segment with a formula (based on option prices) that can be below what you'd get by waiting, even when the index is up. It moves with the market, but more slowly. It's the number your statement uses for the account's value, but the buffer and cap only apply on the maturity date.",
  },
  cashValue: {
    term: "Cash value (surrender value)",
    short: "What you'd actually receive if you closed the account that day.",
    long: "It's the account value minus surrender charges, which many annuities apply for the first several years. A $100,000 annuity with a 7% surrender charge has a cash value of about $93,000. The charge usually shrinks each year until it disappears.",
  },
  indexStandIn: {
    term: "Index stand-in",
    short:
      "A fund that tracks the same index, used to estimate how a segment is doing between statements.",
    long: "Insurers only report once a quarter. The lab uses a fund that follows the same index, such as SPY for the S&P 500, to show roughly how far the index has moved since the segment started. It's an estimate: the fund includes dividends and fees slightly differently from the index itself.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const TAX_GLOSSARY = {
  realizedGain: {
    term: "Realized gain or loss",
    short: "The profit or loss on shares you actually sold. Only sold shares are taxed.",
    long: "Bought 10 shares for $1,000 and sold them for $1,400: a $400 realized gain. Shares you still own can be up or down, but that's on paper (unrealized) and isn't taxed until you sell.",
  },
  shortTermGain: {
    term: "Short term",
    short: "Shares held one year or less when sold. The gain is taxed like your pay.",
    long: "Bought 3 Mar 2026 and sold 3 Mar 2027 is still short term: it has to be more than a year, so 4 Mar 2027 would be long term. Short-term gains go on top of your salary at your normal rate, which for many people is 22% to 35% federal.",
  },
  longTermGain: {
    term: "Long term",
    short: "Shares held more than a year when sold. Taxed at lower rates: 0%, 15% or 20% federal.",
    long: "Most people pay 15% federal on long-term gains. Waiting past the one-year mark before selling a winner can cut the federal tax on it by half or more. Pennsylvania taxes both kinds the same (3.07%).",
  },
  washSale: {
    term: "Wash sale",
    short:
      "Selling at a loss and buying the same stock within 30 days before or after. The loss doesn't count yet.",
    long: "Sell 100 shares at a $500 loss on 1 June, then buy 100 again on 10 June, and the IRS sets the loss aside: it's added to the price paid for the new shares, so it comes back when you sell those. Brokers only catch this within one account, but the rule covers all your accounts, including IRAs (where the loss is lost for good) and stock award vests, which count as buying.",
  },
  lossCarryover: {
    term: "Loss carried forward",
    short:
      "Losses bigger than your gains: up to $3,000 a year comes off your other income, the rest waits for next year.",
    long: "Lose $10,000 net in a year with no gains, and $3,000 lowers this year's taxable income. The other $7,000 carries to next year, where it can cancel gains or take another $3,000 off income. Your tax return (Schedule D) says how much carried over.",
  },
  vestIncome: {
    term: "Stock award pay",
    short: "When RSUs vest, their value that day counts as pay, just like salary.",
    long: "1,000 shares vesting at $50 adds $50,000 to your W-2. Your employer withholds tax, usually by keeping back some shares. That $50 also becomes those shares' price paid, so if you sell later at $60 you're only taxed again on the $10 rise.",
  },
  supplementalWithholding: {
    term: "22% withholding on vests",
    short:
      "Employers usually hold back a flat 22% federal tax on stock award pay, whatever your real rate is.",
    long: "If your income puts you in the 32% or 35% bracket, 22% isn't enough, and the difference is due when you file (and can bring an underpayment penalty). Over $1 million of such pay in a year, the rate is 37%. Many people with large vests make an estimated tax payment or raise their withholding.",
  },
  niit: {
    term: "Net investment income tax",
    short: "An extra 3.8% federal tax on investment gains for higher incomes.",
    long: "It applies to the smaller of your net investment income and how far your income is above $200,000 (single) or $250,000 (married filing jointly). Those thresholds don't rise with inflation. Stock award pay isn't investment income, but it can push your income over the line.",
  },
  taxLossHarvesting: {
    term: "Tax-loss harvesting",
    short:
      "Selling something that's down to use the loss against gains, then not buying it back for 31 days.",
    long: "Selling a stock that's $2,000 below what you paid creates a $2,000 loss that can cancel $2,000 of gains this year. To keep the loss, don't buy the same stock (or let an award of it vest) in the 30 days either side of the sale.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export const GLOSSARY_SECTIONS = [
  { title: "The basics", entries: BASICS_GLOSSARY },
  { title: "The markets", entries: MARKET_GLOSSARY },
  { title: "Testing honestly", entries: CONCEPT_GLOSSARY },
  { title: "Indicators", entries: INDICATOR_GLOSSARY },
  { title: "Rules and sizing", entries: RULES_GLOSSARY },
  { title: "Why a trade was sold", entries: EXIT_REASON_GLOSSARY },
  { title: "Results", entries: METRIC_GLOSSARY },
  { title: "Researching stocks", entries: RESEARCH_GLOSSARY },
  { title: "Reading a chart", entries: CHART_GLOSSARY },
  { title: "Day trading", entries: DAY_TRADING_GLOSSARY },
  { title: "What-ifs", entries: WHATIF_GLOSSARY },
  { title: "Retirement accounts", entries: RETIREMENT_GLOSSARY },
  { title: "Taxes on investments", entries: TAX_GLOSSARY },
  { title: "Politicians' trades", entries: POLITICIAN_GLOSSARY },
  { title: "News and filings", entries: NEWS_GLOSSARY },
] as const;

const ALL_ENTRIES: Record<string, GlossaryEntry> = Object.assign(
  {},
  ...GLOSSARY_SECTIONS.map((s) => s.entries),
);

/** Look up any term by key, e.g. "sma", "sharpe", "trailingStop". */
export function glossaryEntry(key: string): GlossaryEntry | undefined {
  return ALL_ENTRIES[key];
}

/**
 * A one-line "is this good?" range for each metric, and a rough rating.
 * The thresholds are rules of thumb for daily-bar strategies, not laws.
 */
export const METRIC_RANGES: Record<MetricKey, string> = {
  totalReturn: "Compare with holding SPY over the same dates.",
  cagr: "SPY averages roughly 10% a year. Under 5% is weak.",
  maxDrawdown: "Under 15% is gentle, 20–35% is stock-market-like, over 40% is painful.",
  longestDrawdownDays: "252 days is a year. Over a year underwater is hard to sit through.",
  sharpe: "Under 0.5 weak, 0.5–1 ordinary, over 1 good, over 2 suspicious.",
  sortino: "Read like Sharpe: over 1 is good, under 0.5 is weak.",
  winRate: "Means little alone: trend strategies often win only 30–45% of trades.",
  profitFactor: "Under 1 loses money, 1–1.3 thin, 1.5–2 solid, over 3 is likely luck.",
  avgWin: "Compare with the average loss: you want wins bigger, or more frequent.",
  avgLoss: "Stops keep this small. Should be smaller than the average win.",
  exposure: "Lower means less time at risk. Not good or bad by itself.",
  tradeCount: "Under 10: anecdotes. 30 or more: the numbers start to mean something.",
};

export type Rating = "good" | "ok" | "bad";

export function rateMetric(key: MetricKey, v: number | null | undefined): Rating | null {
  if (v == null || !Number.isFinite(v)) return null;
  switch (key) {
    case "cagr":
      return v >= 0.08 ? "good" : v >= 0.03 ? "ok" : "bad";
    case "totalReturn":
      return v > 0 ? "ok" : "bad";
    case "maxDrawdown":
      return v >= -0.15 ? "good" : v >= -0.35 ? "ok" : "bad";
    case "longestDrawdownDays":
      return v <= 126 ? "good" : v <= 252 ? "ok" : "bad";
    case "sharpe":
    case "sortino":
      return v > 2 ? "ok" : v >= 1 ? "good" : v >= 0.5 ? "ok" : "bad";
    case "profitFactor":
      return v > 3 ? "ok" : v >= 1.5 ? "good" : v >= 1 ? "ok" : "bad";
    case "tradeCount":
      return v >= 30 ? "good" : v >= 10 ? "ok" : "bad";
    default:
      return null;
  }
}
