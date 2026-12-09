# STRATEGY.md — BTC Ledger bot

## Idea in one line

Ride multi-hour trends in ETH, SOL and RAY quoted in BTC, trade rarely,
and cap drawdown — because the score is `final BTC × (1 − worst drawdown)`
and every fill costs 0.3%.

## Why this shape

The house momentum baseline answers every single-candle wiggle. On the
practice window (Dec 1–4, 2026) it makes 440 trades, pays 0.232 BTC in
fees and scores **0.621**. A round trip costs 0.6%, so only moves that last
hours can pay for themselves. This bot therefore trades on slow signals
and holds positions for hours, not candles.

## Rules

- **Signal:** per asset, EMA(8) vs EMA(24) on 15-minute closes (2h vs 6h).
  Buy only when the fast EMA clears the slow one by more than 0.15% *and*
  is still rising *and* the close is above the fast EMA. Sell when the gap
  turns negative by more than 0.15%.
- **Size:** each buy is 33% of total holdings (BTC balance + positions at
  latest closes). At most one position per asset, so at most ~99% invested
  and usually far less. Never commit more BTC than the balance holds once
  pending fills are counted.
- **Exits:** trend flip, or a 3–5% trailing stop from the position's peak
  (5% in the submitted build), or a portfolio drawdown guard: if equity
  falls 4% from its peak, liquidate everything and pause new buys for 2
  hours.
- **Warmup:** no trades in the first 24 candles per asset (EMA needs data).
- **Determinism:** no randomness, no clock, no network. The two grading
  runs see identical decisions. All prices are compared as numbers derived
  from the exact integer strings; the ledger (balance, positions, pending
  fills) mirrors the engine's rules — fills at the next candle's open,
  0.3% fee, sells sized off total holdings at decision time.

## Practice-window results (kit's `grade-local`, process driver)

| build | score | final BTC | worst DD | trades |
|---|---|---|---|---|
| house momentum baseline | 0.621 | 0.788 | 21.2% | 440 |
| this bot, submitted params | **1.039** | **1.064** | **2.34%** | 11 |

Parameter sweep on the same window (11 variants, EMA 6–12 / 24–30,
gap 0–0.3%, trail 2.5–7%, buy 25–40%): scores 0.92–1.04, with the
submitted set at the top and neighbours within ±0.02 — a plateau, not a
knife-edge fit. Split-half check with a local replay that reproduces the
official action log exactly (0 decision diffs): first half 0.980,
second half 1.039. The bot is roughly flat in choppy stretches and wins
in trending stretches, which is the expected profile of a trend bot.

## What it cannot know

The final window (Dec 11–14) is recorded after entries close. Nothing
here is fitted to it; the parameters were picked for robustness across
the sweep, not for the best single practice number. Top 3 of 7,019
entries is a long shot on any honest reading — this bot's claim is only
that it beats the house baseline by a wide margin on the only data
available, with a small drawdown and few fees paid.
