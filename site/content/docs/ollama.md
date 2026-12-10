---
title: Local AI (Ollama)
description: Install Ollama and pick a free model for Ask AI, the morning briefing and news readings. Nothing leaves your computer.
section: Install the stack
order: 6
---

**Ask AI**, the morning briefing, the Market page's story and the news readings all use an AI model
that runs on your own computer through [Ollama](https://ollama.com). It's free, and nothing you ask or
own leaves your machine. It's optional: without it, those features stay off and everything else works.

## 1. Install Ollama

:::os
@mac
```sh
brew install ollama
brew services start ollama
```

Or download the app from [ollama.com/download](https://ollama.com/download) and open it.
@windows
```powershell
winget install Ollama.Ollama
```

Ollama starts by itself and sits in the system tray.
@linux
```sh
curl -fsSL https://ollama.com/install.sh | sh
```

This installs it as a `systemd` service. Start it with `sudo systemctl start ollama` if it isn't
running.
:::

Check it's running:

```sh
curl http://localhost:11434/api/tags
```

## 2. Download a model that fits your memory

Bigger models give better answers but need more memory. The setup wizard and **Settings › Ask AI**
suggest one for your computer and warn if the one you picked is too big.

| Your computer's memory | Model | Download |
| --- | --- | --- |
| 48 GB or more | Qwen 4 (best, about 36 GB) | `ollama pull qwen4` |
| 24 to 47 GB | Gemma 4 26B | `ollama pull gemma4:26b` |
| 16 to 23 GB | Gemma 4 12B | `ollama pull gemma4:12b` |
| 8 to 15 GB | Gemma 4 E4B (simpler answers) | `ollama pull gemma4:e4b` |

Not sure how much memory you have? The wizard's first step tells you. On a Mac: Apple menu › About This
Mac. On Windows: Settings › System › About.

## 3. That's it

There's nothing to add to `.env.local`. The app finds Ollama at `http://localhost:11434` and uses the
best model you have installed. To pick another, use **Settings › Ask AI**.

## Optional settings

| Variable | What it does |
| --- | --- |
| `OLLAMA_HOST` | Where Ollama runs. Default `http://localhost:11434`. |
| `AI_MODEL` | The model "Automatic" uses. Default: the best installed, Qwen 4 first. |
| `AI_THINK` | `true` lets a thinking model reason before answering: better, slower. |
| `AI_CONTEXT` | How much the model reads at once, in tokens. Default 32768 (16384 under 24 GB). |

## How it stays honest

- The app works out every number first (trends, drops, indicators, past backtests) and gives the model
  only that numbered fact sheet. Answers cite facts as chips you can hover.
- It's told never to predict prices or say buy or sell. Any number in an answer that isn't in the facts
  gets a warning under the answer.
- **Test a hunch** has the model write your idea as rules in a small, checked vocabulary. The app then
  runs a normal backtest with its own costs and shows you the exact rules first.

## Scoring your model

```sh
npm run ai:bench
```

Asks 30 fixed questions on your own data and scores the model on picking the right lookups, citing
correctly, not making up numbers, not giving advice, and speed. Add `-- --model gemma4:12b` to try
another model. Reports go to `out/ai-bench/`.

## Want Claude instead?

Ask AI can optionally use Claude, a paid cloud model, for better answers. See [Claude](claude.md).

## Problems

- **"Ollama isn't running"**: open the Ollama app, or `brew services start ollama` on a Mac,
  `sudo systemctl start ollama` on Linux, or `ollama serve` in a terminal.
- **No model**: `ollama pull gemma4:12b`, or the one Settings › Ask AI suggests.
- **Very slow answers, or the computer grinds**: the model is too big. Pick a smaller one in Settings ›
  Ask AI, or set `AI_CONTEXT=16384`.
