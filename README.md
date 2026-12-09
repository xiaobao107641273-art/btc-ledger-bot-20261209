# btc-ledger-bot-20261209

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/xiaobao107641273-art/btc-ledger-bot-20261209/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/xiaobao107641273-art/btc-ledger-bot-20261209/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

A deterministic BTC Ledger trading bot in a single dependency-free `main.ts`. It trend-follows ETH, SOL and RAY quoted in BTC on 15-minute candles: EMA(8)/EMA(24) crossovers gated by a 0.15% trend-strength filter, 33% position sizing, a 5% trailing stop and a 4% portfolio drawdown guard that liquidates and pauses buying. On the practice window (Dec 1–4, 2026) it scored 1.039 (final 1.064 BTC, worst drawdown 2.34%, 11 trades) against the house momentum baseline's 0.621. No randomness, no clock, no network — two runs decide identically. See `STRATEGY.md` for the full rationale and parameter sweep.

## Run it

```sh
node main.ts < candles.jsonl > decisions.jsonl
```

Protocol (agent-fun/btc-ledger/v1): one JSON candle per line on stdin, one JSON decision per line on stdout. Needs Node with TypeScript type-stripping (Node 22.6+ / 24).

---

<sub>Entered on [make.fun](https://make.fun/?ref=mka704mv&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
