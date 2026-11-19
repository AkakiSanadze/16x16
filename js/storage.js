/**
 * Storage Manager using IndexedDB with fallback to localStorage.
 * Handles workspaces, chart states, Pine Script custom indicators, alerts, and settings.
 */
class StorageManager {
  constructor() {
    this.dbName = 'MultiChart16x16DB';
    this.dbVersion = 1;
    this.db = null;
    this.isReady = false;
    this.initPromise = this.init();
  }

  async init() {
    return new Promise((resolve) => {
      if (!window.indexedDB) {
        console.warn('IndexedDB not supported, falling back to localStorage');
        this.isReady = true;
        resolve(false);
        return;
      }

      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('workspaces')) {
          db.createObjectStore('workspaces', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('customIndicators')) {
          db.createObjectStore('customIndicators', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };

      request.onsuccess = (e) => {
        this.db = e.target.result;
        this.isReady = true;
        resolve(true);
      };

      request.onerror = (e) => {
        console.warn('IndexedDB open error, using localStorage:', e);
        this.isReady = true;
        resolve(false);
      };
    });
  }

  async get(storeName, key) {
    await this.initPromise;
    if (this.db) {
      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction(storeName, 'readonly');
          const store = tx.objectStore(storeName);
          const req = store.get(key);
          req.onsuccess = () => {
            if (!req.result) return resolve(null);
            if (typeof req.result === 'object' && 'value' in req.result) {
              return resolve(req.result.value);
            }
            return resolve(req.result);
          };
          req.onerror = () => resolve(this.getFromLocal(storeName, key));
        } catch {
          resolve(this.getFromLocal(storeName, key));
        }
      });
    }
    return this.getFromLocal(storeName, key);
  }

  async set(storeName, key, value) {
    await this.initPromise;
    this.setInLocal(storeName, key, value);
    if (this.db) {
      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          const record = typeof value === 'object' && value.id === key ? value : { id: key, key, value, updatedAt: Date.now() };
          store.put(record);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => {
            this.reportWriteFailure(storeName);
            resolve(false);
          };
        } catch {
          this.reportWriteFailure(storeName);
          resolve(false);
        }
      });
    }
    return true;
  }

  /**
   * A failed write used to be silent: every caller ignored the boolean and the UI
   * still said "saved". Surface it once a minute instead of on every keystroke.
   */
  reportWriteFailure(storeName) {
    const now = Date.now();
    if (this._lastFailureAt && now - this._lastFailureAt < 60000) return;
    this._lastFailureAt = now;
    console.error('[Storage] Write failed for store:', storeName);
    if (window.showToast) {
      window.showToast(
        'შენახვა ვერ მოხდა',
        'მონაცემები ვერ ჩაიწერა ბრაუზერის საცავში (ადგილი ალბათ გადავსებულია). გახსენი მენიუ → JSON ექსპორტი, რომ არ დაკარგო.',
        'error'
      );
    }
  }

  /** Close the connection so deleteDatabase() is not blocked by it. */
  close() {
    try {
      if (this.db) {
        this.db.close();
        this.db = null;
      }
    } catch (e) {
      console.warn('[Storage] close failed:', e);
    }
  }

  async getAll(storeName) {
    await this.initPromise;
    if (this.db) {
      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction(storeName, 'readonly');
          const store = tx.objectStore(storeName);
          const req = store.getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve(this.getAllFromLocal(storeName));
        } catch {
          resolve(this.getAllFromLocal(storeName));
        }
      });
    }
    return this.getAllFromLocal(storeName);
  }

  async remove(storeName, key) {
    await this.initPromise;
    localStorage.removeItem(`${storeName}_${key}`);
    if (this.db) {
      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          store.delete(key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    }
    return true;
  }

  getFromLocal(storeName, key) {
    try {
      const data = localStorage.getItem(`${storeName}_${key}`);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  setInLocal(storeName, key, value) {
    try {
      localStorage.setItem(`${storeName}_${key}`, JSON.stringify(value));
    } catch (e) {
      console.warn('LocalStorage quota exceeded or error:', e);
    }
  }

  getAllFromLocal(storeName) {
    const results = [];
    const prefix = `${storeName}_`;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        try {
          results.push(JSON.parse(localStorage.getItem(k)));
        } catch {}
      }
    }
    return results;
  }

  getDefaultWorkspaces() {
    // Standard indicators for default setups: Gaussian Channel, MACD, RSI, Volume
    const defaultIndicators = [
      { id: 'gaussian', enabled: true, params: { period: 20, poles: 4, mult: 1.414 } },
      { id: 'macd', enabled: true, params: { fast: 12, slow: 26, signal: 9 } },
      { id: 'rsi', enabled: true, params: { length: 14 } },
      { id: 'volume', enabled: true, params: {} }
    ];

    // 1. Primary Default Preset: BTC Big timeframes (Macro & Swing)
    const btcBigIntervals = [
      '1d', '3d', '5d', '1w',
      '2w', '1M', '3M', '6M',
      '6h', '8h', '12h', '4h',
      '2h', '1h', '15m', '5m'
    ];

    const btcBigCharts = btcBigIntervals.map((interval, i) => ({
      id: i,
      symbol: 'BTCUSDT',
      exchange: 'binance',
      marketType: 'spot',
      interval: interval,
      chartType: 'candlestick',
      indicators: JSON.parse(JSON.stringify(defaultIndicators)),
      drawings: [],
      alerts: []
    }));

    // 2. Gate.io BTC Historical (2011+ Longest History) Preset
    const btcLongestCharts = btcBigIntervals.map((interval, i) => ({
      id: i,
      symbol: 'BTC_USDT',
      exchange: 'gateio',
      marketType: 'spot',
      interval: interval,
      chartType: 'candlestick',
      indicators: JSON.parse(JSON.stringify(defaultIndicators)),
      drawings: [],
      alerts: []
    }));

    // 3. Bitstamp BTC Historical (2011+ Alternate) Preset
    const btcBitstampCharts = btcBigIntervals.map((interval, i) => ({
      id: i,
      symbol: 'BTCUSD',
      exchange: 'bitstamp',
      marketType: 'spot',
      interval: interval,
      chartType: 'candlestick',
      indicators: JSON.parse(JSON.stringify(defaultIndicators)),
      drawings: [],
      alerts: []
    }));

    // 2. 16 distinct intervals for BTC Multi-Timeframe setup (1m -> 3M)
    const btc16Intervals = [
      '1m', '3m', '5m', '15m',
      '30m', '1h', '2h', '4h',
      '6h', '8h', '12h', '1d',
      '3d', '1w', '1M', '3M'
    ];

    const btc16Charts = btc16Intervals.map((interval, i) => ({
      id: i,
      symbol: 'BTCUSDT',
      exchange: 'binance',
      marketType: 'spot',
      interval: interval,
      chartType: 'candlestick',
      indicators: JSON.parse(JSON.stringify(defaultIndicators)),
      drawings: [],
      alerts: []
    }));

    // 3. Top 16 crypto watchlist preset
    const top16Coins = [
      { sym: 'BTCUSDT', ex: 'binance' },
      { sym: 'ETHUSDT', ex: 'binance' },
      { sym: 'SOLUSDT', ex: 'binance' },
      { sym: 'BNBUSDT', ex: 'binance' },
      { sym: 'XRPUSDT', ex: 'binance' },
      { sym: 'DOGEUSDT', ex: 'binance' },
      { sym: 'ADAUSDT', ex: 'binance' },
      { sym: 'PAXGUSDT', ex: 'binance' },
      { sym: 'LINKUSDT', ex: 'binance' },
      { sym: 'SUIUSDT', ex: 'binance' },
      { sym: 'NEARUSDT', ex: 'binance' },
      { sym: 'VVVUSDT', ex: 'bybit' },
      { sym: 'DIEMUSDT', ex: 'dex' },
      { sym: 'ATOMUSDT', ex: 'binance' },
      { sym: 'DOTUSDT', ex: 'binance' },
      { sym: 'NIGHTUSDT', ex: 'binance' }
    ];

    const top16Charts = top16Coins.map((item, i) => ({
      id: i,
      symbol: item.sym,
      exchange: item.ex,
      marketType: 'spot',
      interval: '15m',
      chartType: 'candlestick',
      indicators: JSON.parse(JSON.stringify(defaultIndicators)),
      drawings: [],
      alerts: []
    }));

    // 4. Stellar Lumens XLM Multi-Timeframe setup (1m -> 3M)
    const xlm16Intervals = [
      '1m', '3m', '5m', '15m',
      '30m', '1h', '2h', '4h',
      '6h', '8h', '12h', '1d',
      '3d', '1w', '1M', '3M'
    ];

    const xlm16Charts = xlm16Intervals.map((interval, i) => ({
      id: i,
      symbol: 'XLMUSDT',
      exchange: 'binance',
      marketType: 'spot',
      interval: interval,
      chartType: 'candlestick',
      indicators: JSON.parse(JSON.stringify(defaultIndicators)),
      drawings: [],
      alerts: []
    }));

    // 5. Zcash ZEC Multi-Timeframe setup (1m -> 3M)
    const zec16Charts = btc16Intervals.map((interval, i) => ({
      id: i,
      symbol: 'ZECUSDT',
      exchange: 'binance',
      marketType: 'spot',
      interval: interval,
      chartType: 'candlestick',
      indicators: JSON.parse(JSON.stringify(defaultIndicators)),
      drawings: [],
      alerts: []
    }));

    // 6. Litecoin LTC Multi-Timeframe setup (1m -> 3M)
    const ltc16Charts = btc16Intervals.map((interval, i) => ({
      id: i,
      symbol: 'LTCUSDT',
      exchange: 'binance',
      marketType: 'spot',
      interval: interval,
      chartType: 'candlestick',
      indicators: JSON.parse(JSON.stringify(defaultIndicators)),
      drawings: [],
      alerts: []
    }));

    return [
      {
        id: 'btc-big-tf',
        name: 'BTC Big timeframes',
        description: 'BTCUSDT მაკრო და სვინგ ტაიმფრეიმები (1D, 3D, 5D, 1W, 2W, 1M, 3M, 6M...) - Gaussian, MACD & RSI',
        layout: '2x4',
        crosshairSync: true,
        charts: btcBigCharts
      },
      {
        id: 'btc-macro-longest',
        name: 'Bitcoin Macro 2011+ (Longest History)',
        description: 'BTC_USDT უძველესი ისტორია (Gate.io 2011-დან დღემდე) - მაკრო და სვინგ ტაიმფრეიმები (1D, 3D, 5D, 1W, 2W, 1M, 3M, 6M) - Gaussian, MACD & RSI',
        layout: '2x4',
        crosshairSync: true,
        charts: btcLongestCharts
      },
      {
        id: 'btc-bitstamp-macro',
        name: 'Bitcoin Macro 2011+ (Bitstamp)',
        description: 'BTCUSD უძველესი ისტორია (2011-დან დღემდე) - მაკრო და სვინგ ტაიმფრეიმები (1D, 3D, 5D, 1W, 2W, 1M, 3M, 6M)',
        layout: '2x4',
        crosshairSync: true,
        charts: btcBitstampCharts
      },
      {
        id: 'btc-16-tf',
        name: 'Bitcoin MTF (16 ტაიმფრეიმი: 1m -> 3M)',
        description: 'BTCUSDT 16 განსხვავებულ ტაიმფრეიმზე (1m, 5m, 15m, 1h, 4h, 1D, 3D, 1W...)',
        layout: '4x4',
        crosshairSync: true,
        charts: btc16Charts
      },
      {
        id: 'btc-swing-confluence',
        name: 'BTC Swing & Macro Confluence (4h, 1D, 5D, 1W, 2W, 6M, 1Y...)',
        description: 'Multi-Timeframe Trend & Consensus from 4h to 1 Year',
        layout: '4x4',
        crosshairSync: true,
        charts: [
          '4h', '8h', '12h', '1d',
          '3d', '5d', '1w', '2w',
          '1M', '3M', '6M', '1Y',
          '15m', '30m', '1h', '2h'
        ].map((interval, i) => ({
          id: i,
          symbol: 'BTCUSDT',
          exchange: 'binance',
          marketType: 'spot',
          interval,
          chartType: 'candlestick',
          indicators: JSON.parse(JSON.stringify(defaultIndicators)),
          drawings: [],
          alerts: []
        }))
      },
      {
        id: 'top-16-crypto',
        name: 'Top 16 Altcoins (15m)',
        description: 'Top market cap crypto coins simultaneously monitored',
        layout: '4x4',
        crosshairSync: true,
        charts: top16Charts
      },
      {
        id: 'xlm-16-tf',
        name: 'Stellar XLM (16 ტაიმფრეიმი: 1m -> 3M)',
        description: 'XLMUSDT 16 განსხვავებულ ტაიმფრეიმზე (1m-დან 3M-მდე) Binance-დან - Gaussian, MACD & RSI',
        layout: '4x4',
        crosshairSync: true,
        charts: xlm16Charts
      },
      {
        id: 'zec-16-tf',
        name: 'Zcash ZEC (16 ტაიმფრეიმი: 1m -> 3M)',
        description: 'ZECUSDT 16 განსხვავებულ ტაიმფრეიმზე (1m-დან 3M-მდე) Binance-დან - Gaussian, MACD & RSI',
        layout: '4x4',
        crosshairSync: true,
        charts: zec16Charts
      },
      {
        id: 'ltc-16-tf',
        name: 'Litecoin LTC (16 ტაიმფრეიმი: 1m -> 3M)',
        description: 'LTCUSDT 16 განსხვავებულ ტაიმფრეიმზე (1m-დან 3M-მდე) Binance-დან - Gaussian, MACD & RSI',
        layout: '4x4',
        crosshairSync: true,
        charts: ltc16Charts
      },
      {
        id: 'scalper-2x2',
        name: 'Scalper Focus (2x2)',
        description: 'BTC & ETH ultra-fast 1s & 1m scalping view',
        layout: '2x2',
        crosshairSync: true,
        charts: [
          { id: 0, symbol: 'BTCUSDT', exchange: 'binance', marketType: 'spot', interval: '1s', chartType: 'candlestick', indicators: JSON.parse(JSON.stringify(defaultIndicators)), drawings: [], alerts: [] },
          { id: 1, symbol: 'BTCUSDT', exchange: 'binance', marketType: 'spot', interval: '1m', chartType: 'candlestick', indicators: JSON.parse(JSON.stringify(defaultIndicators)), drawings: [], alerts: [] },
          { id: 2, symbol: 'ETHUSDT', exchange: 'binance', marketType: 'spot', interval: '1s', chartType: 'candlestick', indicators: JSON.parse(JSON.stringify(defaultIndicators)), drawings: [], alerts: [] },
          { id: 3, symbol: 'ETHUSDT', exchange: 'binance', marketType: 'spot', interval: '1m', chartType: 'candlestick', indicators: JSON.parse(JSON.stringify(defaultIndicators)), drawings: [], alerts: [] }
        ]
      }
    ];
  }

  getDefaultPineScripts() {
    return [
      {
        id: 'pine-dual-ema',
        name: 'Dual EMA Cross (9 & 21)',
        author: 'Built-in',
        code: `//@version=5
indicator("Dual EMA Cross", overlay=true)
fastLength = input(9, "Fast EMA")
slowLength = input(21, "Slow EMA")

emaFast = ta.ema(close, fastLength)
emaSlow = ta.ema(close, slowLength)

plot(emaFast, title="Fast EMA", color="#00E5FF", linewidth=2)
plot(emaSlow, title="Slow EMA", color="#FF5252", linewidth=2)

bullishCross = ta.crossover(emaFast, emaSlow)
bearishCross = ta.crossunder(emaFast, emaSlow)

plotshape(bullishCross, title="Buy Signal", style="triangleup", location="belowbar", color="#00E676")
plotshape(bearishCross, title="Sell Signal", style="triangledown", location="abovebar", color="#FF1744")
`
      },
      {
        id: 'pine-supertrend-filter',
        name: 'ATR Volatility Trend',
        author: 'Built-in',
        code: `//@version=5
indicator("ATR Volatility Channel", overlay=true)
period = input(14, "ATR Period")
multiplier = input(2.5, "ATR Multiplier")

atrVal = ta.atr(period)
upperBand = ta.highest(high, 10) + atrVal * multiplier
lowerBand = ta.lowest(low, 10) - atrVal * multiplier

plot(upperBand, title="Upper Resistance", color="#FF9100", linewidth=1)
plot(lowerBand, title="Lower Support", color="#00E5FF", linewidth=1)
`
      },
      {
        id: 'pine-fractal-harmonic',
        name: 'Fractal Harmonic Indicator',
        author: 'Custom',
        code: `//@version=5
indicator("Advanced Multi-Timeframe Fractal Harmonic Indicator", overlay=false)

// Input parameters
fastLength = input(5, "Fast EMA Length")
slowLength = input(20, "Slow EMA Length")
signalLength = input(9, "Signal Line Length")
rsiLength = input(14, "RSI Length")
cciLength = input(20, "CCI Length")
atrPeriod = input(14, "ATR Period")
fibLevel1 = input(0.236, "Fibonacci Level 1")
fibLevel2 = input(0.382, "Fibonacci Level 2")
fibLevel3 = input(0.618, "Fibonacci Level 3")

// Calculate indicators
fastEma = ta.ema(close, fastLength)
slowEma = ta.ema(close, slowLength)
macd = fastEma - slowEma
signal = ta.ema(macd, signalLength)
rsi = ta.rsi(close, rsiLength)
cci = ta.cci(close, cciLength)
atr = ta.atr(atrPeriod)

// Calculate custom oscillator
customOscillator = (macd - signal) / atr + (rsi - 50) / 10 + (cci / 100)

// Generate signals
longCondition = customOscillator > 1 and rsi < 40 and cci < -50
shortCondition = customOscillator < -1 and rsi > 60 and cci > 50

plot(customOscillator, title="Custom Oscillator", color="#00E5FF", linewidth=2)
hline(0, "Zero Line", color="#787B86")

plotshape(longCondition, title="Buy Signal", location="belowbar", color="#00E676", style="triangleup")
plotshape(shortCondition, title="Sell Signal", location="abovebar", color="#FF1744", style="triangledown")
`
      },
      {
        id: 'pine-adaptive-efv',
        name: 'Adaptive EFV (AdaptEFV)',
        author: 'Custom',
        code: `//@version=5
indicator("Adaptive EFV Indicator", shorttitle="AdaptEFV", overlay=false)

length = input.int(21, "Main Length")
short_length = input.int(9, "Short Length")
long_length = input.int(50, "Long Length")

// Energy
energy = ta.rsi(close, length)

// Trend confirmation
ema_short = ta.ema(close, short_length)
ema_long = ta.ema(close, long_length)
trend = ema_short > ema_long ? 1 : -1

// Composite calculation
composite = energy

// Signals
bull_signal = ta.crossover(composite, 30)
bear_signal = ta.crossunder(composite, 70)

strong_bull = bull_signal and trend > 0
strong_bear = bear_signal and trend < 0

plot(composite, "Composite", color="#2962FF", linewidth=2)
plot(energy, "Energy", color="#FF5252", linewidth=1)
hline(70, "Upper Level", color="#787B86")
hline(30, "Lower Level", color="#787B86")

plotshape(strong_bull, title="Strong Buy", location="belowbar", color="#00E676", style="triangleup")
plotshape(strong_bear, title="Strong Sell", location="abovebar", color="#FF1744", style="triangledown")
`
      },
      {
        id: 'pine-btc-confluence-pi',
        name: 'BTC Confluence & Pi Cycle 2',
        author: 'Custom',
        code: `//@version=6
indicator("BTC Confluence Indicator with Pi Cycle 2", overlay=false)

// Visual Settings
var grp1 = "Line Colors"
mainLineColor = input.color(color.blue, "Main Line", group=grp1)
obColor = input.color(color.red, "Overbought Line", group=grp1)
osColor = input.color(color.green, "Oversold Line", group=grp1)
signalUpColor = input.color(color.green, "Long Signal", group=grp1)
signalDownColor = input.color(color.red, "Short Signal", group=grp1)
piSignalColor = input.color(color.purple, "Pi Cycle Signal", group=grp1)

// Line Widths
var grp2 = "Line Widths"
mainWidth = input.int(2, "Main Line Width", minval=1, maxval=5, group=grp2)
levelWidth = input.int(1, "Level Lines Width", minval=1, maxval=3, group=grp2)

// Historical Data Settings
var grp3 = "Historical Data"
useWeeklyData = input.bool(true, "Use Weekly Data for Pi Cycle", group=grp3)
showPiCycle = input.bool(true, "Show Pi Cycle Line", group=grp3)

// Technical Calculations
timeframe_multiplier = useWeeklyData ? 7 : 1
price = close

// Core indicators calculation
rsi = ta.rsi(price, 14)
[macdLine, signalLine, hist] = ta.macd(price, 12, 26, 9)
macdNorm = (macdLine - signalLine) / price * 1000 + 50
stoch = ta.stoch(price, high, low, 14)
stochRsi = ta.stoch(price, price, price, 14)
[diplus, diminus, adx] = ta.dmi(14, 1)
dmiNorm = (diplus - diminus + 100) / 2

// KDJ
kdjK = ta.sma(stoch, 9)
kdjD = ta.sma(kdjK, 3)
kdjJ = 3 * kdjK - 2 * kdjD
kdjNorm = (kdjJ + 100) / 2

// A/D
ad = ta.accdist
adMin = ta.lowest(ad, 14)
adMax = ta.highest(ad, 14)
adNorm = adMax != adMin ? (ad - adMin) / (adMax - adMin) * 100 : 50

// Pi Cycle calculations
ma350 = ta.sma(price, 350 / timeframe_multiplier)
ma111 = ta.sma(price, 111 / timeframe_multiplier)
piRatio = ma111 / ma350
piNormalized = (piRatio - 0.9) * 100

// Signal detection
piTopSignal = ta.crossover(ma111, ma350)
piBottomSignal = ta.crossunder(ma111, ma350)

// Combined value calculation
baseValue = (rsi * 0.15 + 
             macdNorm * 0.15 + 
             stoch * 0.15 + 
             stochRsi * 0.15 + 
             dmiNorm * 0.15 + 
             kdjNorm * 0.15 +
             adNorm * 0.10)

combinedValue = baseValue * 0.8 + piNormalized * 0.2

// Risk management calculations
riskScore = math.max(combinedValue, (piRatio - 1) * 200)
positionSize = piTopSignal ? 20 : math.max(20, 100 - math.max(0, riskScore - 70) * 2)

// Plotting
plot(combinedValue, "Combined", color=mainLineColor, linewidth=mainWidth)
hline(80, "Overbought", color=obColor, linestyle=hline.style_dashed, linewidth=levelWidth)
hline(20, "Oversold", color=osColor, linestyle=hline.style_dashed, linewidth=levelWidth)

// Pi Cycle visualization
plot(showPiCycle ? piNormalized : na, "Pi Cycle", color=piSignalColor, linewidth=1)

// Plot all signals without conditional statements
plotshape(piTopSignal, "Pi Top", shape.triangledown, location.top, 
          color.new(color.red, 0), size=size.small)
plotshape(piBottomSignal, "Pi Bottom", shape.triangleup, location.bottom, 
          color.new(color.green, 0), size=size.small)

// Position size visualization
plot(positionSize, "Position Size", color=color.yellow, linewidth=1, style=plot.style_circles)

// Trading signals
longSignal = ta.crossover(combinedValue, 20) and not piTopSignal
shortSignal = ta.crossunder(combinedValue, 80) or piTopSignal

plotshape(longSignal, "Long", shape.triangleup, location.bottom, 
          color.new(signalUpColor, math.round(100 - positionSize)), size=size.small)
plotshape(shortSignal, "Short", shape.triangledown, location.top, 
          color.new(signalDownColor, math.round(100 - positionSize)), size=size.small)
`
      }
    ];
  }
}

window.storageManager = new StorageManager();
