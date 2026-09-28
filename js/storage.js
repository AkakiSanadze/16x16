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
          req.onsuccess = () => resolve(req.result ? req.result.value || req.result : null);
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
          tx.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    }
    return true;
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
    // 16 distinct intervals for BTC Multi-Timeframe default setup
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
      indicators: [
        { id: 'bb', enabled: true, params: { length: 20, mult: 2.0 } },
        { id: 'rsi', enabled: true, params: { length: 14 } },
        { id: 'macd', enabled: true, params: { fast: 12, slow: 26, signal: 9 } },
        { id: 'volume', enabled: true, params: {} }
      ],
      drawings: [],
      alerts: []
    }));

    // Top 16 crypto watchlist preset
    const top16Coins = [
      'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT',
      'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT',
      'LINKUSDT', 'SUIUSDT', 'NEARUSDT', 'PEPEUSDT',
      'WIFUSDT', 'APTUSDT', 'DOTUSDT', 'INJUSDT'
    ];

    const top16Charts = top16Coins.map((sym, i) => ({
      id: i,
      symbol: sym,
      exchange: 'binance',
      marketType: 'spot',
      interval: '15m',
      chartType: 'candlestick',
      indicators: [
        { id: 'bb', enabled: true, params: { length: 20, mult: 2.0 } },
        { id: 'rsi', enabled: true, params: { length: 14 } },
        { id: 'macd', enabled: true, params: { fast: 12, slow: 26, signal: 9 } },
        { id: 'volume', enabled: true, params: {} }
      ],
      drawings: [],
      alerts: []
    }));

    return [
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
          indicators: [
            { id: 'bb', enabled: true, params: { length: 20, mult: 2.0 } },
            { id: 'rsi', enabled: true, params: { length: 14 } },
            { id: 'macd', enabled: true, params: { fast: 12, slow: 26, signal: 9 } },
            { id: 'volume', enabled: true, params: {} }
          ],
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
        id: 'scalper-2x2',
        name: 'Scalper Focus (2x2)',
        description: 'BTC & ETH ultra-fast 1s & 1m scalping view',
        layout: '2x2',
        crosshairSync: true,
        charts: [
          { id: 0, symbol: 'BTCUSDT', exchange: 'binance', marketType: 'spot', interval: '1s', chartType: 'candlestick', indicators: [{ id: 'bb', enabled: true }, { id: 'rsi', enabled: true }, { id: 'volume', enabled: true }], drawings: [], alerts: [] },
          { id: 1, symbol: 'BTCUSDT', exchange: 'binance', marketType: 'spot', interval: '1m', chartType: 'candlestick', indicators: [{ id: 'bb', enabled: true }, { id: 'rsi', enabled: true }, { id: 'volume', enabled: true }], drawings: [], alerts: [] },
          { id: 2, symbol: 'ETHUSDT', exchange: 'binance', marketType: 'spot', interval: '1s', chartType: 'candlestick', indicators: [{ id: 'bb', enabled: true }, { id: 'rsi', enabled: true }, { id: 'volume', enabled: true }], drawings: [], alerts: [] },
          { id: 3, symbol: 'ETHUSDT', exchange: 'binance', marketType: 'spot', interval: '1m', chartType: 'candlestick', indicators: [{ id: 'bb', enabled: true }, { id: 'rsi', enabled: true }, { id: 'volume', enabled: true }], drawings: [], alerts: [] }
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
      }
    ];
  }
}

window.storageManager = new StorageManager();
