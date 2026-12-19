/**
 * VANTIQ Market Engine V6
 * Single source of truth for prices, candles, bid/ask, order book,
 * sessions, regimes, events, execution, positions, and accounts.
 * Educational paper trading only — not a broker, not advice.
 */
(function (global) {
  "use strict";

  // ---------- Utilities ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
  const gaussian = () => {
    let u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const usd = (n) =>
    (n < 0 ? "-" : "") +
    "$" +
    Math.abs(n).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const id = () =>
    "id_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  const dayMs = 86400000;

  // ---------- Symbol Catalog ----------
  const CATALOG = {
    stocks: [
      ["AAPL", "Apple Inc.", 185, 0.018, "NYSE"],
      ["MSFT", "Microsoft", 420, 0.016, "NYSE"],
      ["GOOGL", "Alphabet", 175, 0.02, "NYSE"],
      ["AMZN", "Amazon", 185, 0.022, "NYSE"],
      ["NVDA", "NVIDIA", 900, 0.035, "NYSE"],
      ["META", "Meta Platforms", 520, 0.025, "NYSE"],
      ["TSLA", "Tesla", 250, 0.04, "NYSE"],
      ["JPM", "JPMorgan Chase", 195, 0.015, "NYSE"],
      ["V", "Visa", 280, 0.012, "NYSE"],
      ["JNJ", "Johnson & Johnson", 155, 0.01, "NYSE"],
    ],
    etfs: [
      ["SPY", "S&P 500 ETF", 520, 0.01, "NYSE"],
      ["QQQ", "Nasdaq 100 ETF", 450, 0.014, "NYSE"],
      ["IWM", "Russell 2000 ETF", 200, 0.016, "NYSE"],
      ["DIA", "Dow Jones ETF", 390, 0.009, "NYSE"],
      ["GLD", "Gold ETF", 220, 0.008, "NYSE"],
      ["TLT", "20+ Year Treasury", 95, 0.01, "NYSE"],
      ["XLE", "Energy Select", 90, 0.018, "NYSE"],
      ["ARKK", "ARK Innovation", 50, 0.03, "NYSE"],
    ],
    crypto: [
      ["BTC-USD", "Bitcoin", 95000, 0.035, "CRYPTO"],
      ["ETH-USD", "Ethereum", 3500, 0.04, "CRYPTO"],
      ["SOL-USD", "Solana", 180, 0.055, "CRYPTO"],
      ["XRP-USD", "XRP", 2.2, 0.05, "CRYPTO"],
      ["ADA-USD", "Cardano", 0.9, 0.045, "CRYPTO"],
      ["DOGE-USD", "Dogecoin", 0.35, 0.06, "CRYPTO"],
      ["AVAX-USD", "Avalanche", 40, 0.05, "CRYPTO"],
      ["LINK-USD", "Chainlink", 18, 0.045, "CRYPTO"],
    ],
    forex: [
      ["EURUSD", "Euro / US Dollar", 1.08, 0.005, "FOREX"],
      ["GBPUSD", "Pound / US Dollar", 1.27, 0.006, "FOREX"],
      ["USDJPY", "US Dollar / Yen", 155, 0.005, "FOREX"],
      ["AUDUSD", "Aussie / US Dollar", 0.66, 0.007, "FOREX"],
      ["USDCAD", "US Dollar / Canadian", 1.36, 0.005, "FOREX"],
      ["USDCHF", "US Dollar / Swiss", 0.88, 0.005, "FOREX"],
    ],
    commodities: [
      ["GC", "Gold Futures", 2650, 0.012, "COMEX"],
      ["SI", "Silver Futures", 31, 0.018, "COMEX"],
      ["CL", "Crude Oil WTI", 75, 0.025, "NYMEX"],
      ["NG", "Natural Gas", 3.2, 0.04, "NYMEX"],
      ["HG", "Copper", 4.2, 0.02, "COMEX"],
      ["ZC", "Corn", 450, 0.015, "CBOT"],
    ],
    bonds: [
      ["US10Y", "US 10-Year Yield", 4.2, 0.008, "OTC"],
      ["US2Y", "US 2-Year Yield", 4.5, 0.006, "OTC"],
      ["BND", "Total Bond Market ETF", 72, 0.005, "NYSE"],
      ["AGG", "iShares Core US Aggregate", 98, 0.005, "NYSE"],
    ],
    futures: [
      ["ES", "E-mini S&P 500", 5200, 0.012, "CME"],
      ["NQ", "E-mini Nasdaq", 18500, 0.015, "CME"],
      ["YM", "E-mini Dow", 39000, 0.01, "CBOT"],
      ["RTY", "E-mini Russell", 2100, 0.016, "CME"],
    ],
  };

  const SESSION_PROFILES = {
    NYSE: {
      timezone: "America/New_York",
      preOpen: { h: 4, m: 0 },
      open: { h: 9, m: 30 },
      close: { h: 16, m: 0 },
      postClose: { h: 20, m: 0 },
      weekend: true,
    },
    CRYPTO: { alwaysOpen: true },
    FOREX: {
      alwaysOpen: false,
      // Simplified: closed Sat 17:00 ET – Sun 17:00 ET
      weekendClose: true,
    },
    COMEX: {
      timezone: "America/New_York",
      open: { h: 8, m: 0 },
      close: { h: 17, m: 0 },
      weekend: true,
    },
    NYMEX: {
      timezone: "America/New_York",
      open: { h: 9, m: 0 },
      close: { h: 14, m: 30 },
      weekend: true,
    },
    CBOT: {
      timezone: "America/Chicago",
      open: { h: 9, m: 30 },
      close: { h: 14, m: 20 },
      weekend: true,
    },
    CME: {
      timezone: "America/Chicago",
      open: { h: 8, m: 30 },
      close: { h: 15, m: 15 },
      weekend: true,
    },
    OTC: { alwaysOpen: true },
  };

  const REGIMES = {
    bull: { drift: 0.00035, volMult: 0.85, name: "Bull market" },
    bear: { drift: -0.0004, volMult: 1.25, name: "Bear market" },
    sideways: { drift: 0.00002, volMult: 0.7, name: "Consolidation" },
    highvol: { drift: 0.00005, volMult: 2.1, name: "High volatility" },
    recovery: { drift: 0.00025, volMult: 1.4, name: "Recovery" },
  };

  const SPREAD_MODELS = {
    tight: { pct: 0.00015, ticks: 1 },
    normal: { pct: 0.0004, ticks: 2 },
    wide: { pct: 0.001, ticks: 4 },
    stressed: { pct: 0.0025, ticks: 8 },
  };

  // ---------- Market Engine ----------
  class MarketEngine {
    constructor(opts = {}) {
      this.version = "6.0";
      this.regime = opts.regime || "sideways";
      this.spreadModel = opts.spreadModel || "normal";
      this.commissionPerShare = opts.commissionPerShare ?? 0.005; // $0.005/share educational
      this.commissionMin = opts.commissionMin ?? 1.0;
      this.commissionPct = opts.commissionPct ?? 0.0005; // 5 bps for forex/crypto style
      this.slippageBps = opts.slippageBps ?? 2;
      this.marketImpactCoeff = opts.marketImpactCoeff ?? 0.00002;

      // State
      this.now = Date.now();
      this.prices = {}; // symbol -> { mid, bid, ask, last, ts, session }
      this.candles = {}; // symbol|rangeKey -> array
      this.orderBooks = {}; // symbol -> { bids, asks }
      this.events = []; // simulated news / earnings / halts
      this.halted = {}; // symbol -> until timestamp
      this.accounts = {};
      this.activeAccountId = null;
      this.listeners = new Set();
      this._tickTimer = null;
      this._simLive = true;
      this._cryptoLive = false;
      this._cryptoSocket = null;
      this._seed = opts.seed || 42;

      this._initDefaultAccount();
      this._seedPrices();
      this._generateInitialEvents();
    }

    // ----- Accounts -----
    _initDefaultAccount() {
      const aid = "acct_default";
      this.accounts[aid] = this._newAccount(aid, "Primary Paper", 10000);
      this.activeAccountId = aid;
    }

    _newAccount(id, name, cash) {
      return {
        id,
        name,
        cash,
        startingCash: cash,
        positions: {}, // symbol -> { qty, avg, side, sl, tp, trail, openedAt }
        pendingOrders: [],
        history: [],
        equityCurve: [{ t: Date.now(), equity: cash }],
        dailyPnL: {},
        feesPaid: 0,
        createdAt: Date.now(),
      };
    }

    createAccount(name, cash = 10000) {
      const aid = id();
      this.accounts[aid] = this._newAccount(aid, name || "Paper " + Object.keys(this.accounts).length, cash);
      this._emit("account");
      return aid;
    }

    setActiveAccount(aid) {
      if (this.accounts[aid]) {
        this.activeAccountId = aid;
        this._emit("account");
      }
    }

    getAccount(aid) {
      return this.accounts[aid || this.activeAccountId];
    }

    // ----- Catalog helpers -----
    listMarkets() {
      return Object.keys(CATALOG);
    }

    listSymbols(market) {
      return (CATALOG[market] || []).map(([sym, name, base, vol, venue]) => ({
        symbol: sym,
        name,
        base,
        vol,
        venue,
        market,
      }));
    }

    findSymbol(symbol) {
      for (const [market, list] of Object.entries(CATALOG)) {
        const row = list.find((r) => r[0] === symbol);
        if (row) {
          return {
            symbol: row[0],
            name: row[1],
            base: row[2],
            vol: row[3],
            venue: row[4],
            market,
          };
        }
      }
      return null;
    }

    // ----- Pricing seed & memory -----
    _seedPrices() {
      for (const list of Object.values(CATALOG)) {
        for (const [sym, , base] of list) {
          if (!this.prices[sym]) {
            const mid = base * (1 + (Math.random() - 0.5) * 0.04);
            this._setQuote(sym, mid);
          }
        }
      }
    }

    _tickSize(symbol) {
      const info = this.findSymbol(symbol);
      if (!info) return 0.01;
      if (info.market === "forex") return info.base > 50 ? 0.01 : 0.0001;
      if (info.market === "crypto") {
        if (info.base > 1000) return 0.1;
        if (info.base > 10) return 0.01;
        return 0.0001;
      }
      if (info.market === "bonds" && info.symbol.includes("Y")) return 0.001;
      return info.base > 100 ? 0.01 : 0.01;
    }

    _spreadFor(symbol) {
      const model = SPREAD_MODELS[this.spreadModel] || SPREAD_MODELS.normal;
      const info = this.findSymbol(symbol);
      const mid = this.prices[symbol]?.mid || info?.base || 100;
      let pct = model.pct;
      // Widen in high vol / after hours / stressed regime
      if (this.regime === "highvol") pct *= 1.8;
      if (this.regime === "bear") pct *= 1.3;
      const session = this.getSessionState(symbol);
      if (session === "pre" || session === "post") pct *= 1.6;
      if (session === "closed") pct *= 2.5;
      const half = Math.max(this._tickSize(symbol) * model.ticks, mid * pct) / 2;
      return half;
    }

    _setQuote(symbol, mid, opts = {}) {
      const half = this._spreadFor(symbol);
      const bid = mid - half;
      const ask = mid + half;
      const last = opts.last ?? mid;
      this.prices[symbol] = {
        mid,
        bid,
        ask,
        last,
        ts: this.now,
        session: this.getSessionState(symbol),
      };
      this._buildOrderBook(symbol);
    }

    getQuote(symbol) {
      return this.prices[symbol] || null;
    }

    // ----- Sessions -----
    getSessionState(symbol) {
      const info = this.findSymbol(symbol);
      if (!info) return "closed";
      const profile = SESSION_PROFILES[info.venue] || SESSION_PROFILES.NYSE;
      if (profile.alwaysOpen) return "regular";

      const d = new Date(this.now);
      // Approximate ET for simplicity
      const etOffset = -5 * 60; // fixed EST approximation
      const utcMin = d.getUTCHours() * 60 + d.getUTCMinutes();
      const etMin = ((utcMin + etOffset) % (24 * 60) + 24 * 60) % (24 * 60);
      const day = d.getUTCDay(); // 0 Sun

      if (info.market === "forex" || profile.weekendClose) {
        // Forex roughly closed Fri 17:00 ET – Sun 17:00 ET
        if (day === 6) return "closed";
        if (day === 0 && etMin < 17 * 60) return "closed";
        if (day === 5 && etMin >= 17 * 60) return "closed";
        return "regular";
      }

      if (profile.weekend && (day === 0 || day === 6)) return "closed";

      const openM = (profile.open?.h || 9) * 60 + (profile.open?.m || 30);
      const closeM = (profile.close?.h || 16) * 60 + (profile.close?.m || 0);
      const preM = profile.preOpen
        ? profile.preOpen.h * 60 + profile.preOpen.m
        : openM;
      const postM = profile.postClose
        ? profile.postClose.h * 60 + profile.postClose.m
        : closeM;

      if (etMin >= openM && etMin < closeM) return "regular";
      if (etMin >= preM && etMin < openM) return "pre";
      if (etMin >= closeM && etMin < postM) return "post";
      return "closed";
    }

    isTradable(symbol) {
      if (this.halted[symbol] && this.halted[symbol] > this.now) return false;
      const s = this.getSessionState(symbol);
      // Allow pre/post with wider spreads for educational practice
      return s === "regular" || s === "pre" || s === "post";
    }

    // ----- Order book (simulated depth) -----
    _buildOrderBook(symbol) {
      const q = this.prices[symbol];
      if (!q) return;
      const tick = this._tickSize(symbol);
      const levels = 8;
      const bids = [];
      const asks = [];
      let sizeBase = 50 + Math.floor(Math.random() * 200);
      if (this.findSymbol(symbol)?.market === "crypto") sizeBase *= 5;
      for (let i = 0; i < levels; i++) {
        const bPx = q.bid - i * tick * (1 + (i > 3 ? 2 : 0));
        const aPx = q.ask + i * tick * (1 + (i > 3 ? 2 : 0));
        const bSz = Math.round(sizeBase * (1 + rnd(0, 2)) * Math.pow(0.85, i));
        const aSz = Math.round(sizeBase * (1 + rnd(0, 2)) * Math.pow(0.85, i));
        bids.push({ price: +bPx.toFixed(6), size: bSz });
        asks.push({ price: +aPx.toFixed(6), size: aSz });
      }
      this.orderBooks[symbol] = { bids, asks, ts: this.now };
    }

    getOrderBook(symbol) {
      return this.orderBooks[symbol] || { bids: [], asks: [], ts: this.now };
    }

    // ----- Candles / history -----
    _regimeParams() {
      return REGIMES[this.regime] || REGIMES.sideways;
    }

    generateCandles(symbol, rangeKey, count) {
      const info = this.findSymbol(symbol);
      if (!info) return [];
      const key = symbol + "|" + rangeKey;
      if (this.candles[key] && this.candles[key].length >= count) {
        return this.candles[key].slice(-count);
      }

      const intervals = {
        "1m": 60e3,
        "5m": 300e3,
        "15m": 900e3,
        "1h": 3600e3,
        "4h": 14400e3,
        "1D": dayMs,
        "1W": 7 * dayMs,
        "1M": 30 * dayMs,
        "3M": 90 * dayMs,
        "1Y": 365 * dayMs,
      };
      const step = intervals[rangeKey] || dayMs;
      const n = count || this._defaultCount(rangeKey);
      const reg = this._regimeParams();
      const baseVol = info.vol * reg.volMult;
      let price = this.prices[symbol]?.mid || info.base;
      // Walk backward then reverse for path consistency
      const bars = [];
      let t = this.now - n * step;
      // Use deterministic-ish path from current mid walking back
      let p = price;
      const path = [p];
      for (let i = 0; i < n; i++) {
        const ret =
          reg.drift * (step / dayMs) +
          baseVol * Math.sqrt(step / dayMs) * gaussian() * 0.4;
        p = p / (1 + ret); // reverse walk
        path.push(p);
      }
      path.reverse();
      // Rebuild forward with OHLC
      p = path[0];
      for (let i = 0; i < n; i++) {
        const target = path[i + 1] || p;
        const open = p;
        const close = target;
        const wiggle = Math.abs(close - open) * 0.6 + p * baseVol * 0.15 * Math.sqrt(step / dayMs);
        const high = Math.max(open, close) + Math.abs(gaussian()) * wiggle;
        const low = Math.min(open, close) - Math.abs(gaussian()) * wiggle;
        const vol =
          (info.market === "crypto" ? 1e6 : 1e5) *
          (0.5 + Math.random()) *
          (1 + (this.regime === "highvol" ? 1.5 : 0));
        bars.push({
          t: t + i * step,
          o: +open.toFixed(6),
          h: +high.toFixed(6),
          l: +low.toFixed(6),
          c: +close.toFixed(6),
          v: Math.round(vol),
        });
        p = close;
      }
      // Align last close to current mid
      if (bars.length) {
        const last = bars[bars.length - 1];
        const mid = this.prices[symbol]?.mid || last.c;
        const scale = mid / last.c;
        last.c = mid;
        last.h = Math.max(last.h * scale, mid);
        last.l = Math.min(last.l * scale, mid);
        last.o = last.o * scale;
      }
      this.candles[key] = bars;
      return bars;
    }

    _defaultCount(rangeKey) {
      const map = {
        "1m": 240,
        "5m": 200,
        "15m": 180,
        "1h": 160,
        "4h": 120,
        "1D": 180,
        "1W": 104,
        "1M": 60,
        "3M": 40,
        "1Y": 30,
      };
      return map[rangeKey] || 120;
    }

    getCandles(symbol, rangeKey, count) {
      return this.generateCandles(symbol, rangeKey, count);
    }

    // ----- Live simulation -----
    startSimLive(intervalMs = 1200) {
      this.stopSimLive();
      this._simLive = true;
      this._tickTimer = setInterval(() => this._tickAll(), intervalMs);
    }

    stopSimLive() {
      this._simLive = false;
      if (this._tickTimer) {
        clearInterval(this._tickTimer);
        this._tickTimer = null;
      }
    }

    _tickAll() {
      this.now = Date.now();
      // Advance regime occasionally
      if (Math.random() < 0.002) {
        const keys = Object.keys(REGIMES);
        this.regime = keys[Math.floor(Math.random() * keys.length)];
        this._emit("regime");
      }
      // Random micro events
      if (Math.random() < 0.008) this._spawnMicroEvent();

      for (const list of Object.values(CATALOG)) {
        for (const [sym] of list) {
          if (this.halted[sym] && this.halted[sym] > this.now) continue;
          this._tickSymbol(sym);
        }
      }
      this._processPendingOrders();
      this._checkStopsAndTargets();
      this._recordEquityPoint();
      this._emit("tick");
    }

    _tickSymbol(symbol) {
      const q = this.prices[symbol];
      if (!q) return;
      const info = this.findSymbol(symbol);
      const reg = this._regimeParams();
      const session = this.getSessionState(symbol);
      let volScale = 1;
      if (session === "pre" || session === "post") volScale = 0.45;
      if (session === "closed") volScale = 0.08;
      const dt = 1.2 / 86400; // ~1.2s bar
      const ret =
        reg.drift * dt * 20 +
        info.vol * reg.volMult * volScale * gaussian() * Math.sqrt(dt * 40);
      let mid = q.mid * (1 + ret);
      // Soft mean reversion toward catalog base
      mid = mid * 0.9997 + info.base * 0.0003;
      this._setQuote(symbol, mid, { last: mid });
      // Update latest candle in memory
      this._updateLiveCandle(symbol, mid);
    }

    _updateLiveCandle(symbol, price) {
      for (const rangeKey of ["1m", "5m", "15m", "1h", "1D"]) {
        const key = symbol + "|" + rangeKey;
        const bars = this.candles[key];
        if (!bars || !bars.length) continue;
        const last = bars[bars.length - 1];
        last.c = price;
        last.h = Math.max(last.h, price);
        last.l = Math.min(last.l, price);
        last.v += Math.round(Math.random() * 50);
      }
    }

    // ----- Events -----
    _generateInitialEvents() {
      const types = ["earnings", "economic", "news", "fed"];
      const now = this.now;
      for (let i = 0; i < 12; i++) {
        const t = now + (i - 2) * dayMs * (0.5 + Math.random());
        this.events.push({
          id: id(),
          t,
          type: types[i % types.length],
          title: this._eventTitle(types[i % types.length]),
          impact: ["low", "medium", "high"][Math.floor(Math.random() * 3)],
          symbols: this._randomSymbols(2),
        });
      }
      this.events.sort((a, b) => a.t - b.t);
    }

    _eventTitle(type) {
      const map = {
        earnings: ["Quarterly results", "EPS guidance update", "Revenue beat/miss scenario"],
        economic: ["CPI release", "Jobs report", "GDP print", "Retail sales"],
        news: ["Sector rotation headline", "Geopolitical note", "M&A rumor (sim)"],
        fed: ["FOMC decision window", "Rate path commentary", "Balance sheet note"],
      };
      const arr = map[type] || ["Market note"];
      return arr[Math.floor(Math.random() * arr.length)];
    }

    _randomSymbols(n) {
      const all = [];
      for (const list of Object.values(CATALOG)) for (const r of list) all.push(r[0]);
      const out = [];
      for (let i = 0; i < n; i++) out.push(all[Math.floor(Math.random() * all.length)]);
      return out;
    }

    _spawnMicroEvent() {
      const sym = this._randomSymbols(1)[0];
      const shock = (Math.random() - 0.5) * 0.012;
      const q = this.prices[sym];
      if (q) this._setQuote(sym, q.mid * (1 + shock));
      if (Math.random() < 0.15) {
        // brief halt
        this.halted[sym] = this.now + 8000 + Math.random() * 12000;
        this.events.push({
          id: id(),
          t: this.now,
          type: "halt",
          title: "Trading pause (simulated) — " + sym,
          impact: "medium",
          symbols: [sym],
        });
        this._emit("event");
      }
    }

    getUpcomingEvents(limit = 10) {
      return this.events.filter((e) => e.t >= this.now - dayMs).slice(0, limit);
    }

    setRegime(name) {
      if (REGIMES[name]) {
        this.regime = name;
        this._emit("regime");
      }
    }

    setSpreadModel(name) {
      if (SPREAD_MODELS[name]) {
        this.spreadModel = name;
        this._emit("spread");
      }
    }

    // ----- Execution -----
    _commission(symbol, qty, notional) {
      const info = this.findSymbol(symbol);
      if (!info) return this.commissionMin;
      if (info.market === "forex" || info.market === "crypto") {
        return Math.max(this.commissionMin * 0.5, Math.abs(notional) * this.commissionPct);
      }
      return Math.max(this.commissionMin, Math.abs(qty) * this.commissionPerShare);
    }

    _slippage(symbol, side, qty, px) {
      const impact = this.marketImpactCoeff * Math.sqrt(Math.abs(qty)) * px;
      const bps = this.slippageBps / 10000;
      const dir = side === "BUY" ? 1 : -1;
      return dir * (px * bps + impact);
    }

    /**
     * Place order
     * @param {object} o
     * side: BUY|SELL
     * type: MARKET|LIMIT|STOP|STOP_LIMIT
     * tif: DAY|GTC|IOC|FOK
     * qty, limitPrice, stopPrice, sl, tp, trailPct, accountId
     */
    placeOrder(o) {
      const acct = this.getAccount(o.accountId);
      if (!acct) return { ok: false, error: "No account" };
      const symbol = o.symbol;
      const info = this.findSymbol(symbol);
      if (!info) return { ok: false, error: "Unknown symbol" };
      if (!this.isTradable(symbol) && o.type === "MARKET") {
        return { ok: false, error: "Market closed or halted for " + symbol };
      }
      const qty = +o.qty;
      if (!(qty > 0)) return { ok: false, error: "Invalid quantity" };

      const order = {
        id: id(),
        symbol,
        side: o.side,
        type: (o.type || "MARKET").toUpperCase(),
        tif: (o.tif || "DAY").toUpperCase(),
        qty,
        filled: 0,
        limitPrice: o.limitPrice != null ? +o.limitPrice : null,
        stopPrice: o.stopPrice != null ? +o.stopPrice : null,
        sl: o.sl != null && o.sl !== "" ? +o.sl : null,
        tp: o.tp != null && o.tp !== "" ? +o.tp : null,
        trailPct: o.trailPct != null && o.trailPct !== "" ? +o.trailPct : null,
        status: "PENDING",
        createdAt: this.now,
        accountId: acct.id,
        note: o.note || "",
      };

      if (order.type === "MARKET") {
        return this._executeMarket(acct, order);
      }
      // Pending
      acct.pendingOrders.push(order);
      this._emit("orders");
      // Try immediate for limit if already marketable
      this._processPendingOrders();
      return { ok: true, order };
    }

    _executeMarket(acct, order, pxOverride) {
      const q = this.getQuote(order.symbol);
      if (!q) return { ok: false, error: "No quote" };
      let px = order.side === "BUY" ? q.ask : q.bid;
      if (pxOverride != null) px = pxOverride;
      px += this._slippage(order.symbol, order.side, order.qty, px);
      px = +px.toFixed(6);

      const remaining = order.qty - order.filled;
      // Partial fill simulation: large orders fill in chunks against book
      const book = this.getOrderBook(order.symbol);
      let toFill = remaining;
      let notional = 0;
      let filled = 0;
      if (order.side === "BUY") {
        for (const lvl of book.asks) {
          if (toFill <= 0) break;
          const take = Math.min(toFill, lvl.size * (0.3 + Math.random() * 0.7));
          notional += take * (lvl.price + this._slippage(order.symbol, "BUY", take, lvl.price) * 0.3);
          filled += take;
          toFill -= take;
        }
      } else {
        for (const lvl of book.bids) {
          if (toFill <= 0) break;
          const take = Math.min(toFill, lvl.size * (0.3 + Math.random() * 0.7));
          notional += take * (lvl.price + this._slippage(order.symbol, "SELL", take, lvl.price) * 0.3);
          filled += take;
          toFill -= take;
        }
      }
      if (filled < remaining * 0.2) {
        // Fallback full at quote
        filled = remaining;
        notional = remaining * px;
      } else {
        px = notional / filled;
      }

      const fee = this._commission(order.symbol, filled, notional);
      return this._applyFill(acct, order, filled, px, fee);
    }

    _applyFill(acct, order, qty, px, fee) {
      const side = order.side;
      const sym = order.symbol;
      let pos = acct.positions[sym];

      if (side === "BUY") {
        const cost = qty * px + fee;
        if (cost > acct.cash + 1e-6) {
          return { ok: false, error: "Insufficient cash (need " + usd(cost) + ")" };
        }
        acct.cash -= cost;
        acct.feesPaid += fee;
        if (!pos) {
          pos = {
            symbol: sym,
            qty: 0,
            avg: 0,
            side: "LONG",
            sl: order.sl,
            tp: order.tp,
            trailPct: order.trailPct,
            trailPeak: px,
            openedAt: this.now,
          };
          acct.positions[sym] = pos;
        }
        const newQty = pos.qty + qty;
        pos.avg = (pos.avg * pos.qty + px * qty) / newQty;
        pos.qty = newQty;
        if (order.sl != null) pos.sl = order.sl;
        if (order.tp != null) pos.tp = order.tp;
        if (order.trailPct != null) {
          pos.trailPct = order.trailPct;
          pos.trailPeak = Math.max(pos.trailPeak || px, px);
        }
      } else {
        // SELL / reduce
        if (!pos || pos.qty <= 0) {
          // Allow short for educational advanced mode — simple short
          const proceeds = qty * px - fee;
          acct.cash += proceeds;
          acct.feesPaid += fee;
          if (!pos) {
            pos = {
              symbol: sym,
              qty: 0,
              avg: px,
              side: "SHORT",
              sl: order.sl,
              tp: order.tp,
              trailPct: order.trailPct,
              trailPeak: px,
              openedAt: this.now,
            };
            acct.positions[sym] = pos;
          }
          pos.qty -= qty; // negative for short
          pos.avg = px;
        } else {
          const closeQty = Math.min(qty, pos.qty);
          const pnl = (px - pos.avg) * closeQty - fee;
          acct.cash += closeQty * px - fee;
          acct.feesPaid += fee;
          const day = new Date(this.now).toISOString().slice(0, 10);
          acct.dailyPnL[day] = (acct.dailyPnL[day] || 0) + pnl;
          acct.history.push({
            id: id(),
            date: new Date(this.now).toLocaleString(),
            ts: this.now,
            symbol: sym,
            side: "SELL",
            qty: closeQty,
            price: px,
            pnl,
            fee,
            note: order.note,
          });
          pos.qty -= closeQty;
          if (pos.qty <= 1e-10) delete acct.positions[sym];
        }
      }

      order.filled += qty;
      order.status =
        order.filled >= order.qty - 1e-10
          ? "FILLED"
          : "PARTIAL";
      if (order.status === "FILLED") {
        acct.pendingOrders = acct.pendingOrders.filter((x) => x.id !== order.id);
      }

      if (side === "BUY") {
        acct.history.push({
          id: id(),
          date: new Date(this.now).toLocaleString(),
          ts: this.now,
          symbol: sym,
          side: "BUY",
          qty,
          price: px,
          pnl: 0,
          fee,
          note: order.note,
        });
      }

      this._recordEquityPoint(acct);
      this._emit("fill");
      this._emit("account");
      return { ok: true, order, fillPrice: px, fee, qty };
    }

    _processPendingOrders() {
      for (const acct of Object.values(this.accounts)) {
        const still = [];
        for (const order of acct.pendingOrders) {
          if (order.tif === "DAY") {
            // expire at session end — simplified: keep for demo
          }
          const q = this.getQuote(order.symbol);
          if (!q) {
            still.push(order);
            continue;
          }
          let triggered = false;
          let px = null;
          if (order.type === "LIMIT") {
            if (order.side === "BUY" && q.ask <= order.limitPrice) {
              triggered = true;
              px = Math.min(q.ask, order.limitPrice);
            }
            if (order.side === "SELL" && q.bid >= order.limitPrice) {
              triggered = true;
              px = Math.max(q.bid, order.limitPrice);
            }
          } else if (order.type === "STOP") {
            if (order.side === "BUY" && q.ask >= order.stopPrice) {
              triggered = true;
              px = q.ask; // stop becomes market; gap risk
            }
            if (order.side === "SELL" && q.bid <= order.stopPrice) {
              triggered = true;
              px = q.bid;
            }
          } else if (order.type === "STOP_LIMIT") {
            if (order.side === "BUY" && q.ask >= order.stopPrice) {
              if (q.ask <= (order.limitPrice || Infinity)) {
                triggered = true;
                px = Math.min(q.ask, order.limitPrice);
              }
            }
            if (order.side === "SELL" && q.bid <= order.stopPrice) {
              if (q.bid >= (order.limitPrice || 0)) {
                triggered = true;
                px = Math.max(q.bid, order.limitPrice);
              }
            }
          }

          if (triggered) {
            if (order.tif === "FOK") {
              // must fill full
              const res = this._executeMarket(acct, order, px);
              if (!res.ok || order.status !== "FILLED") {
                order.status = "CANCELLED";
              }
            } else if (order.tif === "IOC") {
              this._executeMarket(acct, order, px);
              if (order.status !== "FILLED") order.status = "CANCELLED";
            } else {
              this._executeMarket(acct, order, px);
              if (order.status !== "FILLED") still.push(order);
            }
          } else {
            still.push(order);
          }
        }
        acct.pendingOrders = still.filter((o) => o.status === "PENDING" || o.status === "PARTIAL");
      }
    }

    _checkStopsAndTargets() {
      for (const acct of Object.values(this.accounts)) {
        for (const pos of Object.values(acct.positions)) {
          const q = this.getQuote(pos.symbol);
          if (!q) continue;
          // Trailing stop update
          if (pos.trailPct && pos.qty > 0) {
            pos.trailPeak = Math.max(pos.trailPeak || q.last, q.last);
            const trailStop = pos.trailPeak * (1 - pos.trailPct / 100);
            if (!pos.sl || trailStop > pos.sl) pos.sl = trailStop;
          }
          if (pos.qty > 0) {
            // Long
            if (pos.sl != null && q.bid <= pos.sl) {
              this.placeOrder({
                accountId: acct.id,
                symbol: pos.symbol,
                side: "SELL",
                type: "MARKET",
                qty: pos.qty,
                note: "Stop loss triggered",
              });
            } else if (pos.tp != null && q.bid >= pos.tp) {
              this.placeOrder({
                accountId: acct.id,
                symbol: pos.symbol,
                side: "SELL",
                type: "MARKET",
                qty: pos.qty,
                note: "Take profit triggered",
              });
            }
          } else if (pos.qty < 0) {
            // Short
            if (pos.sl != null && q.ask >= pos.sl) {
              this.placeOrder({
                accountId: acct.id,
                symbol: pos.symbol,
                side: "BUY",
                type: "MARKET",
                qty: Math.abs(pos.qty),
                note: "Stop loss (short) triggered",
              });
            } else if (pos.tp != null && q.ask <= pos.tp) {
              this.placeOrder({
                accountId: acct.id,
                symbol: pos.symbol,
                side: "BUY",
                type: "MARKET",
                qty: Math.abs(pos.qty),
                note: "Take profit (short) triggered",
              });
            }
          }
        }
      }
    }

    cancelOrder(orderId, accountId) {
      const acct = this.getAccount(accountId);
      if (!acct) return false;
      const before = acct.pendingOrders.length;
      acct.pendingOrders = acct.pendingOrders.filter((o) => o.id !== orderId);
      this._emit("orders");
      return acct.pendingOrders.length < before;
    }

    closePosition(symbol, fraction = 1, accountId) {
      const acct = this.getAccount(accountId);
      const pos = acct?.positions[symbol];
      if (!pos) return { ok: false, error: "No position" };
      const qty = Math.abs(pos.qty) * clamp(fraction, 0.01, 1);
      const side = pos.qty > 0 ? "SELL" : "BUY";
      return this.placeOrder({
        accountId: acct.id,
        symbol,
        side,
        type: "MARKET",
        qty,
        note: fraction < 1 ? "Partial close" : "Close position",
      });
    }

    updatePositionProtective(symbol, { sl, tp, trailPct }, accountId) {
      const acct = this.getAccount(accountId);
      const pos = acct?.positions[symbol];
      if (!pos) return false;
      if (sl !== undefined) pos.sl = sl === "" || sl == null ? null : +sl;
      if (tp !== undefined) pos.tp = tp === "" || tp == null ? null : +tp;
      if (trailPct !== undefined) {
        pos.trailPct = trailPct === "" || trailPct == null ? null : +trailPct;
        if (pos.trailPct) pos.trailPeak = this.getQuote(symbol)?.last || pos.avg;
      }
      this._emit("account");
      return true;
    }

    // ----- Portfolio analytics -----
    equity(accountId) {
      const acct = this.getAccount(accountId);
      if (!acct) return 0;
      let mv = 0;
      for (const pos of Object.values(acct.positions)) {
        const q = this.getQuote(pos.symbol);
        const px = q ? q.last : pos.avg;
        mv += pos.qty * px;
      }
      return acct.cash + mv;
    }

    _recordEquityPoint(acct) {
      acct = acct || this.getAccount();
      if (!acct) return;
      const eq = this.equity(acct.id);
      const curve = acct.equityCurve;
      const last = curve[curve.length - 1];
      if (!last || this.now - last.t > 5000) {
        curve.push({ t: this.now, equity: eq });
        if (curve.length > 2000) curve.splice(0, curve.length - 1500);
      } else {
        last.equity = eq;
        last.t = this.now;
      }
    }

    analytics(accountId) {
      const acct = this.getAccount(accountId);
      if (!acct) return null;
      const closed = acct.history.filter((h) => h.side === "SELL" || (h.pnl != null && h.pnl !== 0));
      const wins = closed.filter((h) => (h.pnl || 0) > 0);
      const losses = closed.filter((h) => (h.pnl || 0) < 0);
      const gp = wins.reduce((s, h) => s + h.pnl, 0);
      const gl = losses.reduce((s, h) => s + Math.abs(h.pnl), 0);
      const eq = this.equity(acct.id);
      const ret = (eq / acct.startingCash - 1) * 100;
      // Max drawdown from equity curve
      let peak = acct.startingCash;
      let maxDD = 0;
      for (const pt of acct.equityCurve) {
        peak = Math.max(peak, pt.equity);
        maxDD = Math.max(maxDD, (peak - pt.equity) / peak);
      }
      // Simple Sharpe proxy from daily PnL
      const days = Object.values(acct.dailyPnL);
      let sharpe = null;
      if (days.length >= 5) {
        const mean = days.reduce((a, b) => a + b, 0) / days.length;
        const varr =
          days.reduce((s, x) => s + (x - mean) * (x - mean), 0) / Math.max(1, days.length - 1);
        const std = Math.sqrt(varr) || 1e-9;
        sharpe = (mean / std) * Math.sqrt(252);
      }
      const holdTimes = closed
        .map((h) => {
          // approximate from history — limited
          return null;
        })
        .filter(Boolean);

      return {
        equity: eq,
        cash: acct.cash,
        returnPct: ret,
        realizedPnL: closed.reduce((s, h) => s + (h.pnl || 0), 0),
        feesPaid: acct.feesPaid,
        closedTrades: closed.length,
        winRate: closed.length ? wins.length / closed.length : null,
        profitFactor: gl > 0 ? gp / gl : gp > 0 ? Infinity : null,
        avgWin: wins.length ? gp / wins.length : null,
        avgLoss: losses.length ? gl / losses.length : null,
        maxDrawdown: maxDD,
        sharpe,
        bestTrade: wins.length ? Math.max(...wins.map((h) => h.pnl)) : null,
        worstTrade: losses.length ? Math.min(...losses.map((h) => h.pnl)) : null,
        equityCurve: acct.equityCurve.slice(),
        dailyPnL: { ...acct.dailyPnL },
        openPositions: Object.keys(acct.positions).length,
        exposure: eq - acct.cash,
      };
    }

    // ----- Replay helpers (no lookahead) -----
    createReplayCursor(symbol, rangeKey) {
      const bars = this.getCandles(symbol, rangeKey);
      return {
        symbol,
        rangeKey,
        bars,
        index: Math.min(20, bars.length - 1),
        get visible() {
          return this.bars.slice(0, this.index + 1);
        },
        get canAdvance() {
          return this.index < this.bars.length - 1;
        },
        advance(n = 1) {
          this.index = Math.min(this.bars.length - 1, this.index + n);
          return this.visible;
        },
        reset(i = 20) {
          this.index = Math.min(i, this.bars.length - 1);
        },
      };
    }

    // ----- Simple backtest (engine-aware costs) -----
    runBacktest({ symbol, rangeKey, fast = 9, slow = 20, spread = 10000 }) {
      const bars = this.getCandles(symbol, rangeKey);
      if (bars.length < slow + 5) return { ok: false, error: "Not enough bars" };
      const closes = bars.map((b) => b.c);
      const ema = (arr, n) => {
        const k = 2 / (n + 1);
        const out = [];
        let e = arr[0];
        for (let i = 0; i < arr.length; i++) {
          e = i === 0 ? arr[0] : arr[i] * k + e * (1 - k);
          out.push(e);
        }
        return out;
      };
      const sma = (arr, n) =>
        arr.map((_, i) => {
          if (i < n - 1) return null;
          let s = 0;
          for (let j = i - n + 1; j <= i; j++) s += arr[j];
          return s / n;
        });
      const f = ema(closes, fast);
      const s = sma(closes, slow);
      let cash = capital;
      let units = 0;
      let entry = 0;
      const trades = [];
      const equity = [];
      const halfSpread = (px) => px * (SPREAD_MODELS[this.spreadModel]?.pct || 0.0004);
      const fee = (notional) => Math.max(this.commissionMin, Math.abs(notional) * this.commissionPct);

      for (let i = slow; i < bars.length; i++) {
        const px = closes[i];
        if (!units && f[i] > s[i] && f[i - 1] <= s[i - 1]) {
          const ask = px + halfSpread(px);
          const costFee = fee(cash);
          units = (cash - costFee) / ask;
          entry = ask;
          cash = 0;
          trades.push({ i, side: "BUY", px: ask, t: bars[i].t });
        } else if (units && f[i] < s[i] && f[i - 1] >= s[i - 1]) {
          const bid = px - halfSpread(px);
          const proceeds = units * bid;
          const costFee = fee(proceeds);
          const pnl = proceeds - costFee - units * entry;
          cash = proceeds - costFee;
          trades.push({ i, side: "SELL", px: bid, pnl, t: bars[i].t });
          units = 0;
        }
        equity.push({ t: bars[i].t, equity: cash + units * px });
      }
      const end = cash + units * closes[closes.length - 1];
      return {
        ok: true,
        start: capital,
        end,
        returnPct: (end / capital - 1) * 100,
        trades,
        equity,
        bars: bars.length,
        note: "Engine backtest includes spread model + fees. Synthetic series; not evidence of edge.",
      };
    }

    // ----- Indicator helpers (for strategy builder) -----
    static indicators = {
      sma(arr, n) {
        const out = new Array(arr.length).fill(null);
        let s = 0;
        for (let i = 0; i < arr.length; i++) {
          s += arr[i];
          if (i >= n) s -= arr[i - n];
          if (i >= n - 1) out[i] = s / n;
        }
        return out;
      },
      ema(arr, n) {
        const k = 2 / (n + 1);
        const out = [];
        let e = arr[0];
        for (let i = 0; i < arr.length; i++) {
          e = i === 0 ? arr[0] : arr[i] * k + e * (1 - k);
          out.push(e);
        }
        return out;
      },
      rsi(arr, n = 14) {
        const out = new Array(arr.length).fill(null);
        if (arr.length < n + 1) return out;
        let gains = 0, losses = 0;
        for (let i = 1; i <= n; i++) {
          const d = arr[i] - arr[i - 1];
          if (d >= 0) gains += d;
          else losses -= d;
        }
        let ag = gains / n, al = losses / n;
        out[n] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
        for (let i = n + 1; i < arr.length; i++) {
          const d = arr[i] - arr[i - 1];
          const g = d > 0 ? d : 0;
          const l = d < 0 ? -d : 0;
          ag = (ag * (n - 1) + g) / n;
          al = (al * (n - 1) + l) / n;
          out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
        }
        return out;
      },
      atr(bars, n = 14) {
        const out = new Array(bars.length).fill(null);
        const trs = bars.map((b, i) => {
          if (i === 0) return b.h - b.l;
          const prev = bars[i - 1].c;
          return Math.max(b.h - b.l, Math.abs(b.h - prev), Math.abs(b.l - prev));
        });
        let s = 0;
        for (let i = 0; i < bars.length; i++) {
          s += trs[i];
          if (i >= n) s -= trs[i - n];
          if (i >= n - 1) out[i] = s / n;
        }
        return out;
      },
    };

    /**
     * Visual strategy definition:
     * {
     *   name, side: "long"|"short"|"both",
     *   entryLogic: "all"|"any",  // AND / OR across entry rules
     *   exitLogic: "all"|"any",
     *   entries: [{ type, ...params }],
     *   exits: [{ type, ...params }],
     *   risk: { sizeMode: "fixed"|"pct"|"riskpct", size, riskPct, stopAtrMult, stopPct, takePct, trailPct }
     * }
     */
    runStrategy({ symbol, rangeKey, strategy, capital = 10000 }) {
      const bars = this.getCandles(symbol, rangeKey);
      if (!bars || bars.length < 30) return { ok: false, error: "Not enough bars" };
      const st = strategy || {};
      const closes = bars.map((b) => b.c);
      const highs = bars.map((b) => b.h);
      const lows = bars.map((b) => b.l);

      // Precompute series used by rules
      const series = {
        close: closes,
        high: highs,
        low: lows,
        open: bars.map((b) => b.o),
        sma9: MarketEngine.indicators.sma(closes, 9),
        sma20: MarketEngine.indicators.sma(closes, 20),
        sma50: MarketEngine.indicators.sma(closes, 50),
        ema9: MarketEngine.indicators.ema(closes, 9),
        ema21: MarketEngine.indicators.ema(closes, 21),
        rsi14: MarketEngine.indicators.rsi(closes, 14),
        atr14: MarketEngine.indicators.atr(bars, 14),
      };

      const halfSpread = (px) => px * (SPREAD_MODELS[this.spreadModel]?.pct || 0.0004);
      const feeOf = (notional) => Math.max(this.commissionMin, Math.abs(notional) * this.commissionPct);

      const evalRule = (rule, i, pos) => {
        if (!rule || i < 1) return false;
        const t = rule.type;
        const p = (k, d) => (rule[k] != null && rule[k] !== "" ? +rule[k] : d);
        if (t === "ema_cross_up") {
          const f = series.ema9, s = series.ema21;
          return f[i] != null && s[i] != null && f[i] > s[i] && f[i - 1] <= s[i - 1];
        }
        if (t === "ema_cross_down") {
          const f = series.ema9, s = series.ema21;
          return f[i] != null && s[i] != null && f[i] < s[i] && f[i - 1] >= s[i - 1];
        }
        if (t === "sma_cross_up") {
          const f = series.sma9, s = series.sma20;
          return f[i] != null && s[i] != null && f[i] > s[i] && f[i - 1] <= s[i - 1];
        }
        if (t === "sma_cross_down") {
          const f = series.sma9, s = series.sma20;
          return f[i] != null && s[i] != null && f[i] < s[i] && f[i - 1] >= s[i - 1];
        }
        if (t === "price_above_sma") {
          const n = p("period", 20);
          const s = n === 50 ? series.sma50 : n === 9 ? series.sma9 : series.sma20;
          return s[i] != null && closes[i] > s[i];
        }
        if (t === "price_below_sma") {
          const n = p("period", 20);
          const s = n === 50 ? series.sma50 : n === 9 ? series.sma9 : series.sma20;
          return s[i] != null && closes[i] < s[i];
        }
        if (t === "rsi_below") return series.rsi14[i] != null && series.rsi14[i] < p("level", 30);
        if (t === "rsi_above") return series.rsi14[i] != null && series.rsi14[i] > p("level", 70);
        if (t === "rsi_cross_up") {
          const lvl = p("level", 30);
          return series.rsi14[i] != null && series.rsi14[i - 1] != null &&
            series.rsi14[i] > lvl && series.rsi14[i - 1] <= lvl;
        }
        if (t === "rsi_cross_down") {
          const lvl = p("level", 70);
          return series.rsi14[i] != null && series.rsi14[i - 1] != null &&
            series.rsi14[i] < lvl && series.rsi14[i - 1] >= lvl;
        }
        if (t === "breakout_high") {
          const look = Math.max(2, p("lookback", 20));
          if (i < look) return false;
          let mx = -Infinity;
          for (let j = i - look; j < i; j++) mx = Math.max(mx, highs[j]);
          return closes[i] > mx;
        }
        if (t === "breakdown_low") {
          const look = Math.max(2, p("lookback", 20));
          if (i < look) return false;
          let mn = Infinity;
          for (let j = i - look; j < i; j++) mn = Math.min(mn, lows[j]);
          return closes[i] < mn;
        }
        if (t === "atr_stop" && pos) {
          const atr = series.atr14[pos.entryIndex];
          if (atr == null) return false;
          const mult = p("mult", 2);
          if (pos.side === "long") return lows[i] <= pos.entry - atr * mult;
          return highs[i] >= pos.entry + atr * mult;
        }
        if (t === "pct_stop" && pos) {
          const pct = p("pct", 2) / 100;
          if (pos.side === "long") return closes[i] <= pos.entry * (1 - pct);
          return closes[i] >= pos.entry * (1 + pct);
        }
        if (t === "pct_target" && pos) {
          const pct = p("pct", 4) / 100;
          if (pos.side === "long") return closes[i] >= pos.entry * (1 + pct);
          return closes[i] <= pos.entry * (1 - pct);
        }
        if (t === "trail_pct" && pos) {
          const pct = p("pct", 2.5) / 100;
          if (pos.side === "long") {
            pos.peak = Math.max(pos.peak ?? pos.entry, highs[i]);
            return closes[i] <= pos.peak * (1 - pct);
          }
          pos.peak = Math.min(pos.peak ?? pos.entry, lows[i]);
          return closes[i] >= pos.peak * (1 + pct);
        }
        if (t === "opposite_ema_cross" && pos) {
          if (pos.side === "long") {
            const f = series.ema9, s = series.ema21;
            return f[i] < s[i] && f[i - 1] >= s[i - 1];
          }
          const f = series.ema9, s = series.ema21;
          return f[i] > s[i] && f[i - 1] <= s[i - 1];
        }
        if (t === "max_bars" && pos) {
          return i - pos.entryIndex >= Math.max(1, p("bars", 20));
        }
        return false;
      };

      const matchRules = (rules, logic, i, pos) => {
        if (!rules || !rules.length) return false;
        if (logic === "any") return rules.some((r) => evalRule(r, i, pos));
        return rules.every((r) => evalRule(r, i, pos));
      };

      const risk = st.risk || {};
      const sideMode = st.side || "long";
      let cash = capital;
      let pos = null;
      const trades = [];
      const equity = [];
      let peakEq = capital;
      let maxDD = 0;

      const openPos = (side, i) => {
        const px = closes[i];
        const ask = px + halfSpread(px);
        const bid = px - halfSpread(px);
        const fill = side === "long" ? ask : bid;
        let qty = 0;
        if (risk.sizeMode === "pct") {
          const use = cash * ((+risk.size || 10) / 100);
          qty = use / fill;
        } else if (risk.sizeMode === "riskpct") {
          const riskAmt = cash * ((+risk.riskPct || 1) / 100);
          let stopDist = fill * ((+risk.stopPct || 2) / 100);
          if (risk.stopAtrMult && series.atr14[i]) {
            stopDist = series.atr14[i] * (+risk.stopAtrMult || 2);
          }
          qty = stopDist > 0 ? riskAmt / stopDist : 0;
        } else {
          qty = +risk.size || 1;
        }
        if (qty <= 0 || !isFinite(qty)) return;
        const notional = qty * fill;
        const fee = feeOf(notional);
        if (side === "long") {
          if (notional + fee > cash) {
            qty = Math.max(0, (cash - fee) / fill);
          }
          cash -= qty * fill + feeOf(qty * fill);
        } else {
          // short: credit proceeds
          cash += qty * fill - feeOf(qty * fill);
        }
        pos = {
          side,
          qty,
          entry: fill,
          entryIndex: i,
          entryT: bars[i].t,
          fee: feeOf(qty * fill),
          peak: fill,
        };
        trades.push({
          i,
          t: bars[i].t,
          side: side === "long" ? "BUY" : "SELL_SHORT",
          px: fill,
          qty,
          fee: pos.fee,
        });
      };

      const closePos = (i, reason) => {
        if (!pos) return;
        const px = closes[i];
        const ask = px + halfSpread(px);
        const bid = px - halfSpread(px);
        const fill = pos.side === "long" ? bid : ask;
        const fee = feeOf(pos.qty * fill);
        let pnl;
        if (pos.side === "long") {
          pnl = (fill - pos.entry) * pos.qty - pos.fee - fee;
          cash += pos.qty * fill - fee;
        } else {
          pnl = (pos.entry - fill) * pos.qty - pos.fee - fee;
          cash -= pos.qty * fill + fee; // buy to cover
        }
        trades.push({
          i,
          t: bars[i].t,
          side: pos.side === "long" ? "SELL" : "COVER",
          px: fill,
          qty: pos.qty,
          pnl,
          fee,
          reason,
          holdBars: i - pos.entryIndex,
        });
        pos = null;
      };

      // Warmup
      const startI = 55;
      for (let i = startI; i < bars.length; i++) {
        // exits first
        if (pos) {
          // built-in risk exits from risk block
          const autoExits = [];
          if (risk.stopPct) autoExits.push({ type: "pct_stop", pct: +risk.stopPct });
          if (risk.stopAtrMult) autoExits.push({ type: "atr_stop", mult: +risk.stopAtrMult });
          if (risk.takePct) autoExits.push({ type: "pct_target", pct: +risk.takePct });
          if (risk.trailPct) autoExits.push({ type: "trail_pct", pct: +risk.trailPct });
          const userExits = st.exits || [];
          const allExitRules = autoExits.concat(userExits);
          if (allExitRules.length && matchRules(allExitRules, st.exitLogic || "any", i, pos)) {
            closePos(i, "exit_rule");
          }
        }

        // entries
        if (!pos) {
          const entries = st.entries || [];
          if (entries.length && matchRules(entries, st.entryLogic || "all", i, null)) {
            // determine direction from rules / side mode
            let dir = sideMode === "short" ? "short" : "long";
            if (sideMode === "both") {
              // prefer short-biased rules if present
              const shortBias = entries.some((r) =>
                /down|below|breakdown|rsi_above|rsi_cross_down/.test(r.type)
              );
              const longBias = entries.some((r) =>
                /up|above|breakout|rsi_below|rsi_cross_up/.test(r.type)
              );
              if (shortBias && !longBias) dir = "short";
              else dir = "long";
            }
            if (sideMode === "long" || sideMode === "both" || sideMode === "short") {
              if (sideMode === "short") dir = "short";
              if (sideMode === "long") dir = "long";
              openPos(dir, i);
            }
          }
        }

        const mtm = pos
          ? pos.side === "long"
            ? cash + pos.qty * closes[i]
            : cash - pos.qty * (closes[i] - pos.entry) + pos.qty * pos.entry - pos.qty * closes[i] + pos.qty * pos.entry
          : cash;
        // clearer mark-to-market
        let eq = cash;
        if (pos) {
          if (pos.side === "long") eq = cash + pos.qty * closes[i];
          else eq = cash + (pos.entry - closes[i]) * pos.qty;
        }
        peakEq = Math.max(peakEq, eq);
        maxDD = Math.max(maxDD, (peakEq - eq) / peakEq);
        equity.push({ t: bars[i].t, equity: eq });
      }
      if (pos) closePos(bars.length - 1, "eod");

      const endEq = equity.length ? equity[equity.length - 1].equity : capital;
      const closed = trades.filter((t) => t.pnl != null);
      const wins = closed.filter((t) => t.pnl > 0);
      const losses = closed.filter((t) => t.pnl <= 0);
      const gp = wins.reduce((s, t) => s + t.pnl, 0);
      const gl = losses.reduce((s, t) => s + Math.abs(t.pnl), 0);
      const avgHold =
        closed.length && closed.some((t) => t.holdBars != null)
          ? closed.reduce((s, t) => s + (t.holdBars || 0), 0) / closed.length
          : null;

      return {
        ok: true,
        start: capital,
        end: endEq,
        returnPct: (endEq / capital - 1) * 100,
        trades,
        closedTrades: closed.length,
        winRate: closed.length ? wins.length / closed.length : null,
        profitFactor: gl > 0 ? gp / gl : gp > 0 ? Infinity : null,
        maxDrawdown: maxDD,
        avgHoldBars: avgHold,
        equity,
        bars: bars.length,
        strategyName: st.name || "Untitled",
        note:
          "Visual strategy backtest on engine series with spread + fees. Synthetic path — not proof of edge. No lookahead: rules only use bars ≤ i.",
      };
    }

    // ----- Persistence -----
    exportState() {
      return {
        version: this.version,
        regime: this.regime,
        spreadModel: this.spreadModel,
        accounts: this.accounts,
        activeAccountId: this.activeAccountId,
        prices: this.prices,
        events: this.events.slice(-50),
        strategies: this.strategies || [],
      };
    }

    importState(data) {
      if (!data) return;
      if (data.regime) this.regime = data.regime;
      if (data.spreadModel) this.spreadModel = data.spreadModel;
      if (data.accounts) this.accounts = data.accounts;
      if (data.activeAccountId) this.activeAccountId = data.activeAccountId;
      if (data.strategies) this.strategies = data.strategies;
      if (data.prices) {
        for (const [sym, q] of Object.entries(data.prices)) {
          this.prices[sym] = q;
          this._buildOrderBook(sym);
        }
      }
      this._emit("account");
    }

    // ----- Pub/sub -----
    on(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    _emit(type) {
      for (const fn of this.listeners) {
        try {
          fn(type, this);
        } catch (e) {
          console.error(e);
        }
      }
    }

    // Crypto WebSocket (optional live)
    connectCrypto() {
      if (this._cryptoSocket) return;
      try {
        const products = CATALOG.crypto.map((c) => c[0]).join(",");
        // Coinbase ticker — public
        const url = "wss://ws-feed.exchange.coinbase.com";
        const ws = new WebSocket(url);
        this._cryptoSocket = ws;
        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: "subscribe",
              product_ids: CATALOG.crypto.map((c) => c[0]),
              channels: ["ticker"],
            })
          );
          this._cryptoLive = true;
          this._emit("feed");
        };
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === "ticker" && msg.product_id && msg.price) {
              const mid = parseFloat(msg.price);
              if (mid > 0) {
                this._setQuote(msg.product_id, mid, { last: mid });
                this._updateLiveCandle(msg.product_id, mid);
              }
            }
          } catch (_) {}
        };
        ws.onclose = () => {
          this._cryptoSocket = null;
          this._cryptoLive = false;
          this._emit("feed");
        };
        ws.onerror = () => {
          try {
            ws.close();
          } catch (_) {}
        };
      } catch (e) {
        console.warn("Crypto WS unavailable", e);
      }
    }

    disconnectCrypto() {
      if (this._cryptoSocket) {
        try {
          this._cryptoSocket.close();
        } catch (_) {}
        this._cryptoSocket = null;
        this._cryptoLive = false;
        this._emit("feed");
      }
    }

    get feedStatus() {
      if (this._cryptoLive) return "CRYPTO LIVE + SIM";
      if (this._simLive) return "SIMULATED LIVE";
      return "PAUSED";
    }
  }

  // Exports
  global.VantiqMarketEngine = MarketEngine;
  global.VANTIQ_CATALOG = CATALOG;
  global.VANTIQ_REGIMES = REGIMES;
  global.VANTIQ_usd = usd;
})(typeof window !== "undefined" ? window : globalThis);
