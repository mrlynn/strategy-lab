import { collection } from "./docs";

export const TRACKS = [
  "Market basics",
  "Charts and signals",
  "Testing ideas honestly",
  "Research and the real world",
] as const;

export const TRACK_INTRO: Record<string, string> = {
  "Market basics":
    "What a stock is, what the market is, and the arithmetic of gains, losses and risk.",
  "Charts and signals":
    "Reading a chart, and the indicators traders quote: moving averages, RSI, MACD, Bollinger Bands.",
  "Testing ideas honestly":
    "Backtests, costs, overfitting, reading results, sizing and stops, and play money.",
  "Research and the real world":
    "Company filings and insider trades, Congress trades, and the hard truth about day trading.",
};

export const lessons = collection("learn", TRACKS, "learn");

export const LEARN_EXTRA = [
  { href: "/learn/glossary/", label: "Glossary: every term" },
  { href: "/start/", label: "Find your path" },
];
