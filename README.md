# VANTIQ V6 — Market Engine Edition

**Understand the market. Master your strategy.**

Professional-grade **educational** paper trading simulator. Not a broker. Not investment advice. No real money.

## Architecture

V6 is built around a **centralized VANTIQ Market Engine** (`market-engine.js`) — the single source of truth for:

| Domain | Engine responsibility |
|--------|----------------------|
| Prices | Mid, last, bid, ask |
| History | Multi-timeframe candles (regime-aware) |
| Liquidity | Simulated order book / depth |
| Sessions | Regular, pre, post, closed (venue-aware) |
| Regimes | Bull, bear, sideways, high-vol, recovery |
| Events | Simulated news, economic prints, halts |
| Execution | Market / limit / stop / stop-limit, TIF, partials |
| Portfolio | Multi-account positions, fees, equity curve, analytics |
| Replay & backtest | Cursor without lookahead; cost-aware crossover test |

Charts, order ticket, book, portfolio, replay, and backtests all consume the same engine state.

## What's new in V6 (Stage 1 foundation)

### Market realism
- Bid/ask pricing with session- and regime-sensitive spreads  
- Simulated multi-level order book  
- Trading sessions for equities, futures-style venues, forex weekend model, 24/7 crypto  
- Market regimes that change drift and volatility  
- Simulated events (earnings-style, economic, news, brief halts)  

### Realistic execution
- Market orders walk depth with slippage + size impact  
- Limit, stop, stop-limit with DAY / GTC / IOC / FOK  
- Commissions (per-share and notional models)  
- Trailing stops, SL/TP with gap risk on stop triggers  
- Partial fills and pending order queue  

### Portfolio analytics
- Equity curve, max drawdown, win rate, profit factor  
- Avg win/loss, best/worst, fees, exposure  
- Multiple independent paper accounts  

### Asset classes
- Stocks, ETFs, crypto, forex (carried forward)  
- **Commodities** (gold, silver, crude, nat gas, copper, corn)  
- **Bonds** (yields + bond ETFs)  
- **Futures** (ES, NQ, YM, RTY style symbols)  

### Scenarios
- Switch regimes and spread stress from the Scenarios tab  
- Inject rally/selloff/halt/vol shocks for decision practice  

### Replay & backtest
- Candle-by-candle replay with hidden future bars (no lookahead)  
- Adjustable play speed  
- Engine backtest applies spread model + commissions  

### Visual strategy builder
- Block-based **entry / exit / risk** rules (AND/OR logic)  
- Indicators: EMA/SMA crosses, RSI levels & crosses, breakouts, ATR stops, trailing exits  
- Position sizing: fixed units, % of equity, or risk-% with stop distance  
- Presets: EMA cross, RSI reversion, breakout, trend pullback  
- Backtest on Market Engine series with **spreads + fees**, equity curve, trade list  
- Save / load / delete strategies in local library (persisted with account state)  
- No lookahead: rules evaluate only bars ≤ current index  

## Stages roadmap

| Stage | Focus | Status in this build |
|-------|--------|----------------------|
| 1 | Engine, history, bid/ask, sessions, vol, spreads, execution | **Implemented** |
| 2 | Advanced orders, brackets, richer impact models | Core TIF/stops/trailing in; brackets next |
| 3 | Deeper analytics, calendar journal, multi-account polish | Equity/DD/Sharpe proxy + multi-account in |
| 4 | Strategy builder, OOS tests, benchmarks | **Visual builder + cost-aware runner in**; OOS/benchmarks next |
| 5 | Options, calendars, workspaces, cloud sync | Commodities/bonds/futures in; options later |

## Run locally

```bash
# from this folder
npx serve .
# or
python -m http.server 8080
```

Open the HTTPS/localhost URL. Optional: **Install app** (PWA).

## Files

| File | Purpose |
|------|---------|
| `index.html` | UI shell |
| `market-engine.js` | Centralized Market Engine |
| `manifest.webmanifest` | PWA |
| `sw.js` | Offline shell cache |
| `icon.svg` | App icon (V6 mark) |
| `README.md` | This file |

## Data policy

- Default history and non-crypto ticks are **simulated** for education.  
- Crypto may use Coinbase **public** WebSocket ticker when connected.  
- Never embed private API keys in the frontend.  
- Paper P/L is not evidence of live edge.  

## Disclaimer

VANTIQ is for education only. Illustrative returns and paper results are not predictions and are not real financial performance. Do your own research; consider professional advice for real-money decisions.
