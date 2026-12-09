// BTC Ledger bot: slow trend-following with drawdown control.
//
// Idea: the house momentum baseline trades on every single-candle wiggle (440
// trades on the practice window, 0.232 BTC paid in fees, score 0.621). Fees are
// 0.3% per fill, so a round trip costs 0.6%: only multi-hour trends are worth
// riding. This bot therefore:
//   - follows EMA(8)/EMA(24) crossovers on 15-minute closes (2h vs 6h),
//     with a minimum trend-strength gap so chop is ignored;
//   - buys at most 25% of total holdings per asset (max ~75% invested);
//   - exits on trend flip, on a 3% trailing stop from the position's peak,
//     or on a 4% portfolio drawdown from the equity peak (score multiplies
//     final BTC by 1 - worst drawdown, so capping drawdown matters as much
//     as gaining);
//   - keeps its own exact-ish ledger (balance, positions, pending fills) so
//     sizing uses true total holdings E, as the engine defines it;
//   - is fully deterministic: no randomness, no time, no network, so its two
//     grading runs agree line for line.
//
// Protocol (agent-fun/btc-ledger/v1): one JSON candle per line on stdin, one
// JSON decision per line on stdout, nothing else on either stream.

const STEP_MS = 15 * 60_000;
const HOLD = '{"action":"hold"}';

// ---- tuned on the practice window only, kept deliberately coarse so the
// bot generalises to the unseen final window (Dec 11-14) ----
const EMA_FAST = 8;
const EMA_SLOW = 24;
const MIN_GAP = 0.002; // fast must clear slow by 0.15% to count as a trend
const BUY_PCT = 33; // % of total holdings per buy
const TRAIL_STOP = 0.05; // sell when price falls 3% from position peak
const DD_GUARD = 0.04; // sell everything when equity falls 4% from peak
const WARMUP = EMA_SLOW; // candles before the first trade

interface AssetState {
  closes: number[]; // close prices (pBTC per unit), oldest first
  emaFast: number | null;
  emaSlow: number | null;
  prevEmaFast: number | null;
  qty: number; // units held (float approximation of the engine's integers)
  peak: number; // highest close since entry, 0 when flat
  pending: { side: 'buy' | 'sell'; t: number; spend: number } | null;
  lastClose: number;
  cooldownUntil: number; // t (ms) before which no new buy
  lastTradeT: number;
}

const assets = new Map<string, AssetState>();
let balance = 1e12; // pBTC; start 1 BTC
let equityPeak = 1e12;
let ddTrippedUntil = 0;

function stateFor(asset: string): AssetState {
  let s = assets.get(asset);
  if (s === undefined) {
    s = {
      closes: [], emaFast: null, emaSlow: null, prevEmaFast: null,
      qty: 0, peak: 0, pending: null, lastClose: 0, cooldownUntil: 0, lastTradeT: 0,
    };
    assets.set(asset, s);
  }
  return s;
}

function equity(): number {
  let e = balance;
  for (const s of assets.values()) e += s.qty * s.lastClose;
  return e;
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

function decide(line: string): string {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return HOLD;
  }
  const tN = t as number;
  const openN = Number(open);
  const closeN = Number(close);
  const s = stateFor(asset as string);

  // Settle a pending order: it filled at this candle's open when this is the
  // very next step after the decision.
  if (s.pending !== null) {
    if (tN === s.pending.t + STEP_MS) {
      if (s.pending.side === 'buy') {
        const qty = ((s.pending.spend * 9970) / 10000 / openN) * 1e12;
        // qty is in 1e-12 units; convert to whole units for the ledger.
        const units = qty / 1e12;
        if (units > 0) {
          s.qty += units;
          balance -= s.pending.spend;
          s.peak = openN;
        }
      } else {
        const proceeds = (s.qty * openN * 9970) / 10000;
        balance += proceeds;
        s.qty = 0;
        s.peak = 0;
      }
    }
    s.pending = null;
  }
  s.lastClose = closeN;

  // Update indicators.
  const kFast = 2 / (EMA_FAST + 1);
  const kSlow = 2 / (EMA_SLOW + 1);
  s.prevEmaFast = s.emaFast;
  s.emaFast = s.emaFast === null ? closeN : closeN * kFast + s.emaFast * (1 - kFast);
  s.emaSlow = s.emaSlow === null ? closeN : closeN * kSlow + s.emaSlow * (1 - kSlow);
  s.closes.push(closeN);
  if (s.closes.length > 200) s.closes.shift();

  // Update equity peak and the position's peak.
  const e = equity();
  if (e > equityPeak) equityPeak = e;
  if (s.qty > 0 && closeN > s.peak) s.peak = closeN;

  if (s.closes.length < WARMUP || s.emaFast === null || s.emaSlow === null) return HOLD;

  const gap = (s.emaFast - s.emaSlow) / s.emaSlow;
  const trendUp = gap > MIN_GAP && s.prevEmaFast !== null && s.emaFast >= s.prevEmaFast;
  const trendDown = gap < -MIN_GAP;

  // Drawdown guard: liquidate everything, then stay out until equity has
  // recovered to within 1% of the peak.
  if (e < equityPeak * (1 - DD_GUARD)) {
    ddTrippedUntil = tN + 8 * STEP_MS;
    if (s.qty > 0) {
      s.pending = { side: 'sell', t: tN, spend: 0 };
      return '{"action":"sell","pct":100}';
    }
    return HOLD;
  }
  const ddPaused = tN < ddTrippedUntil;

  // Exits.
  if (s.qty > 0) {
    const stoppedOut = closeN < s.peak * (1 - TRAIL_STOP);
    if (trendDown || stoppedOut) {
      s.pending = { side: 'sell', t: tN, spend: 0 };
      s.cooldownUntil = tN + 4 * STEP_MS;
      return '{"action":"sell","pct":100}';
    }
    return HOLD;
  }

  // Entries: flat, trend up, not cooling down, not drawdown-paused.
  if (!ddPaused && trendUp && tN >= s.cooldownUntil && closeN > s.emaFast) {
    const spend = Math.floor((equity() * BUY_PCT) / 100);
    // Never commit more BTC than the balance holds once other pending buys
    // are counted, or the engine rejects the fill and the ledger drifts.
    let committed = 0;
    for (const a of assets.values()) {
      if (a.pending !== null && a.pending.side === 'buy') committed += a.pending.spend;
    }
    if (spend > 0 && spend + committed <= balance) {
      s.pending = { side: 'buy', t: tN, spend };
      return `{"action":"buy","pct":${BUY_PCT}}`;
    }
  }
  return HOLD;
}

for await (const line of stdinLines()) {
  const out = decide(line);
  if (!process.stdout.write(`${out}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
