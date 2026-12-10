---
title: Claude (optional, paid)
description: Let Ask AI and the morning briefing use Claude instead of the local model, with a monthly spending limit.
section: Data feeds and keys
order: 7
---

Ask AI normally runs on a free model on your own computer. If you'd like better answers, or your
computer doesn't have the memory for a good local model, you can let it use **Claude**, Anthropic's
cloud model. This is the only part of Strategy Lab that costs money, and it's off until you switch it on.

## Cost

| Model | Roughly |
| --- | --- |
| Claude Haiku 5.5 | Less than 1¢ a question |
| Claude Sonnet 5.5 | About 5¢ a question |

It stops at a monthly limit you set ($5 to start). After that, Ask AI goes back to the local model until
next month. Spending is tracked in your own database.

## Turn it on

1. Make an account at <https://console.anthropic.com>, add a little credit, and create a key at
   <https://console.anthropic.com/settings/keys>.
2. Add it to `.env.local` and restart:

```env
ANTHROPIC_API_KEY=sk-ant-...
```

3. In the app, open **Settings › Ask AI › Cloud model**, pick Haiku or Sonnet, and set your monthly limit.

Answers that used the cloud show a **Used the cloud** badge.

## What's sent, and what isn't

- **Hide my dollar amounts** is on by default: the value and share counts of what you own are replaced
  with "(hidden)" before anything is sent.
- Digits that look like account numbers are never sent.
- **Test a hunch** and the news readings always stay on your computer.
- Your key is only ever sent to Anthropic.
