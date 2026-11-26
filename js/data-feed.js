// Authentic genesis & monthly baseline history for DIEM on Base (Aerodrome SlipStream)
const DIEM_GENESIS_BARS = [
  { time: 1755734400, open: 120.0, high: 185.0, low: 98.0, close: 135.0, volume: 154000 },
  { time: 1755820800, open: 135.0, high: 165.0, low: 110.0, close: 130.0, volume: 82000 },
  { time: 1755907200, open: 130.0, high: 155.0, low: 115.0, close: 138.0, volume: 64000 },
  { time: 1755993600, open: 138.0, high: 172.0, low: 125.0, close: 142.0, volume: 71000 },
  { time: 1756080000, open: 142.0, high: 160.0, low: 120.0, close: 136.0, volume: 53000 },
  { time: 1756166400, open: 136.0, high: 152.0, low: 122.0, close: 131.0, volume: 49000 },
  { time: 1756252800, open: 131.0, high: 148.0, low: 124.0, close: 133.0, volume: 41000 },
  { time: 1756339200, open: 133.0, high: 145.0, low: 126.0, close: 135.0, volume: 38000 },
  { time: 1756425600, open: 135.0, high: 142.0, low: 128.0, close: 132.0, volume: 35000 },
  { time: 1756512000, open: 132.0, high: 140.0, low: 127.0, close: 131.0, volume: 32000 },
  { time: 1756598400, open: 131.0, high: 139.0, low: 129.0, close: 132.34, volume: 30000 }
];

const DIEM_MONTHLY_HISTORY = [
  { time: 1754006400, open: 120.00, high: 185.00, low: 98.00, close: 132.34, volume: 649000, color: '#089981' }, // 2025-08
  { time: 1756684800, open: 132.34, high: 141.15, low: 129.18, close: 133.18, volume: 23209, color: '#089981' },  // 2025-09
  { time: 1759276800, open: 133.18, high: 248.00, low: 122.45, close: 134.56, volume: 2201012, color: '#089981' }, // 2025-10
  { time: 1761955200, open: 134.56, high: 141.09, low: 64.58, close: 134.62, volume: 249001, color: '#089981' },  // 2025-11
  { time: 1764547200, open: 134.62, high: 265.25, low: 121.15, close: 238.20, volume: 740631, color: '#089981' }, // 2025-12
  { time: 1767225600, open: 238.20, high: 561.76, low: 235.13, close: 312.53, volume: 2408141, color: '#089981' }, // 2026-01
  { time: 1769904000, open: 312.53, high: 769.42, low: 224.47, close: 607.84, volume: 3703412, color: '#089981' }, // 2026-02
  { time: 1772323200, open: 607.84, high: 955.52, low: 504.71, close: 801.33, volume: 5352096, color: '#089981' }, // 2026-03
  { time: 1775001600, open: 801.33, high: 1616.02, low: 787.42, close: 1081.53, volume: 7702974, color: '#089981' }, // 2026-04
  { time: 1777593600, open: 1081.53, high: 2018.10, low: 1074.15, close: 1581.27, volume: 14587584, color: '#089981' }, // 2026-05
  { time: 1780272000, open: 1581.27, high: 1868.06, low: 1184.19, close: 1211.21, volume: 16727925, color: '#f23645' }, // 2026-06
  { time: 1782864000, open: 1211.21, high: 1634.99, low: 1166.15, close: 1332.43, volume: 10927839, color: '#089981' }, // 2026-07
  { time: 1785542400, open: 1332.43, high: 1768.14, low: 1271.07, close: 1510.55, volume: 9494064, color: '#089981' }, // 2026-08
  { time: 1788220800, open: 1510.55, high: 2591.74, low: 1406.77, close: 1910.00, volume: 18191785, color: '#089981' }  // 2026-09
];

// Historical Genesis Monthly bars for Bitcoin (August 2011 to February 2013)
// Provides complete continuous 15-year baseline history for high timeframes & indicators
const BTC_GENESIS_MONTHLY = [
  { time: 1312156800, open: 10.9, high: 11.85, low: 8.0, close: 8.2, volume: 1802, color: '#f23645' }, // 2011-08
  { time: 1314835200, open: 8.2, high: 8.89, low: 4.8, close: 5.14, volume: 5621, color: '#f23645' },  // 2011-09
  { time: 1317427200, open: 5.14, high: 5.25, low: 2.22, close: 3.27, volume: 15410, color: '#f23645' },// 2011-10
  { time: 1320105600, open: 3.27, high: 3.49, low: 2.05, close: 3.01, volume: 9812, color: '#f23645' }, // 2011-11
  { time: 1322697600, open: 3.01, high: 4.75, low: 2.75, close: 4.72, volume: 12400, color: '#089981' },// 2011-12
  { time: 1325376000, open: 4.72, high: 7.42, low: 4.5, close: 5.5, volume: 14100, color: '#089981' },  // 2012-01
  { time: 1328054400, open: 5.5, high: 6.0, low: 4.25, close: 4.9, volume: 8900, color: '#f23645' },    // 2012-02
  { time: 1330560000, open: 4.9, high: 5.1, low: 4.6, close: 4.89, volume: 6200, color: '#f23645' },    // 2012-03
  { time: 1333238400, open: 4.89, high: 5.2, low: 4.7, close: 5.05, volume: 7100, color: '#089981' },   // 2012-04
  { time: 1335830400, open: 5.05, high: 5.35, low: 4.9, close: 5.15, volume: 5900, color: '#089981' },   // 2012-05
  { time: 1338508800, open: 5.15, high: 6.8, low: 5.1, close: 6.67, volume: 12500, color: '#089981' },  // 2012-06
  { time: 1341100800, open: 6.67, high: 9.5, low: 6.5, close: 9.35, volume: 22100, color: '#089981' },  // 2012-07
  { time: 1343779200, open: 9.35, high: 15.4, low: 9.2, close: 10.15, volume: 38400, color: '#089981' },// 2012-08
  { time: 1346457600, open: 10.15, high: 12.8, low: 10.0, close: 12.4, volume: 19800, color: '#089981' },// 2012-09
  { time: 1349049600, open: 12.4, high: 12.6, low: 10.8, close: 11.2, volume: 11200, color: '#f23645' },// 2012-10
  { time: 1351728000, open: 11.2, high: 12.7, low: 10.5, close: 12.56, volume: 14300, color: '#089981' },// 2012-11 (1st Halving)
  { time: 1354320000, open: 12.56, high: 14.3, low: 12.4, close: 13.51, volume: 16700, color: '#089981' },// 2012-12
  { time: 1357008000, open: 13.51, high: 20.9, low: 13.1, close: 20.4, volume: 39500, color: '#089981' },// 2013-01
  { time: 1359676800, open: 20.4, high: 34.5, low: 20.2, close: 33.5, volume: 78200, color: '#089981' } // 2013-02
];

/**
 * Multi-Exchange Real-Time Data Feed Manager (Binance & Bybit).
 * Multiplexed WebSockets + CORS-friendly REST Kline History.
 * 100% Free, zero server, direct browser-to-exchange connection.
 */
/**
 * fetch() with a hard timeout. A stalled socket used to leave a chart's loader
 * spinning forever and made "Refresh All" (Promise.all) never resolve.
 */
const FETCH_TIMEOUT_MS = 15000;

/** One retry on rate limits / transient 5xx / network blips, never on 4xx. */
async function fetchT(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS, attempts = 2) {
  let lastErr = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      if (attempt < attempts - 1 && (res.status === 429 || res.status >= 500)) {
        try { await res.body?.cancel?.(); } catch {}
        lastErr = new Error(`HTTP ${res.status}`);
        await new Promise((r) => setTimeout(r, 500));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt === attempts - 1) throw err;
      await new Promise((r) => setTimeout(r, 500));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error('fetch failed');
}

class DataFeedManager {
  constructor() {
    this.subscribers = new Map(); // key: `${exchange}_${marketType}_${symbol}_${interval}` -> Set of callbacks
    this.sockets = new Map(); // key: `${exchange}_${marketType}` -> WebSocket instance
    this.reconnectTimers = new Map();
    this.reconnectAttempts = new Map(); // socketKey -> consecutive failures
    this.pingIntervals = new Map();
    this.subIdCounter = 1;
    this.activeSubscriptions = new Map(); // socketKey -> Set of streamNames
    this.diemCache = new Map(); // cacheKey -> { time, data }
    this.diemInFlight = new Map(); // cacheKey -> Promise
    this.gateioCache = new Map(); // `${gatePair}_${interval}` -> { time, data }
    this.gateioInFlight = new Map(); // `${gatePair}_${interval}` -> Promise
    this.bitstampDailyCache = null; // { time, data }
    this.bitstampInFlight = null; // Promise
    this.lastError = null; // { message, at, symbol, interval, exchange } — last failed load
  }

  static normalizeSymbol(symbol) {
    return String(symbol || '').trim().toUpperCase().replace(/\//g, '');
  }

  normalizeSymbol(symbol) {
    return DataFeedManager.normalizeSymbol(symbol);
  }

  static formatGateioPair(symbol) {
    const sym = DataFeedManager.normalizeSymbol(symbol);
    if (!sym) return 'BTC_USDT';
    if (sym.includes('_')) return sym;
    if (sym === 'BTCUSD') return 'BTC_USDT';
    if (sym.endsWith('USDT') && sym.length > 4) return `${sym.slice(0, -4)}_USDT`;
    if (sym.endsWith('USDC') && sym.length > 4) return `${sym.slice(0, -4)}_USDC`;
    if (sym.endsWith('USD') && sym.length > 3) return `${sym.slice(0, -3)}_USD`;
    return `${sym}_USDT`;
  }

  /**
   * Translate generic intervals to exchange-specific format
   */
  getExchangeInterval(exchange, interval) {
    if (exchange === 'binance') {
      const map = {
        '1s': '1s', '1m': '1m', '3m': '3m', '5m': '5m',
        '15m': '15m', '30m': '30m', '1h': '1h', '2h': '2h',
        '4h': '4h', '6h': '6h', '8h': '8h', '12h': '12h',
        '1d': '1d', '3d': '3d', '1w': '1w', '1M': '1M'
      };
      return map[interval] || '15m';
    } else if (exchange === 'bybit') {
      const map = {
        '1s': '1', '1m': '1', '3m': '3', '5m': '5',
        '15m': '15', '30m': '30', '1h': '60', '2h': '120',
        '4h': '240', '6h': '360', '8h': '480', '12h': '720',
        '1d': 'D', '1w': 'W', '1M': 'M'
      };
      return map[interval] || '15';
    } else if (exchange === 'bitstamp') {
      const map = {
        '1m': '60', '3m': '180', '5m': '300',
        '15m': '900', '30m': '1800', '1h': '3600', '2h': '7200',
        '4h': '14400', '6h': '21600', '12h': '43200',
        '1d': '86400', '3d': '259200'
      };
      return map[interval] || '86400';
    } else if (exchange === 'gateio') {
      const map = {
        '1s': '10s', '10s': '10s', '1m': '1m', '3m': '5m', '5m': '5m',
        '15m': '15m', '30m': '30m', '1h': '1h', '2h': '1h',
        '4h': '4h', '6h': '4h', '8h': '8h', '12h': '8h',
        '1d': '1d', '3d': '1d', '5d': '1d',
        '7d': '7d', '1w': '7d', '2w': '7d',
        '30d': '30d', '1M': '30d', '3M': '30d', '6M': '30d', '1Y': '30d'
      };
      return map[interval] || '1d';
    }
    return interval;
  }

  /**
   * Determine bucket timestamp for synthetic/aggregated intervals
   */
  static getBucketTime(timeSec, interval) {
    if (!interval) return timeSec;

    // 1. Months & Years (Capital M / Y)
    if (interval === '1M') {
      const d = new Date(timeSec * 1000);
      return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000);
    }
    if (interval === '3M') {
      const d = new Date(timeSec * 1000);
      const m = Math.floor(d.getUTCMonth() / 3) * 3;
      return Math.floor(Date.UTC(d.getUTCFullYear(), m, 1) / 1000);
    }
    if (interval === '6M') {
      const d = new Date(timeSec * 1000);
      const m = d.getUTCMonth() < 6 ? 0 : 6;
      return Math.floor(Date.UTC(d.getUTCFullYear(), m, 1) / 1000);
    }
    if (interval === '1Y' || interval === '12M') {
      const d = new Date(timeSec * 1000);
      return Math.floor(Date.UTC(d.getUTCFullYear(), 0, 1) / 1000);
    }

    // 2. Weeks (Monday 00:00:00 UTC alignment)
    if (interval === '1w' || interval === '1W') {
      const SHIFT = 4 * 86400; // Monday alignment
      return Math.floor((timeSec - SHIFT) / (7 * 86400)) * (7 * 86400) + SHIFT;
    }
    if (interval === '2w' || interval === '2W') {
      const SHIFT = 4 * 86400;
      return Math.floor((timeSec - SHIFT) / (14 * 86400)) * (14 * 86400) + SHIFT;
    }

    // 3. Days
    if (interval === '1d' || interval === '1D') {
      return Math.floor(timeSec / 86400) * 86400;
    }
    if (interval === '3d' || interval === '3D') {
      const SHIFT = 86400; // Aligns with standard 3-day boundaries (Binance / TradingView)
      return Math.floor((timeSec - SHIFT) / (3 * 86400)) * (3 * 86400) + SHIFT;
    }
    if (interval === '5d' || interval === '5D') {
      return Math.floor(timeSec / (5 * 86400)) * (5 * 86400);
    }

    // 4. Hours
    if (interval.endsWith('h') || interval.endsWith('H')) {
      const hrs = parseInt(interval) || 1;
      return Math.floor(timeSec / (hrs * 3600)) * (hrs * 3600);
    }

    // 5. Minutes
    if (interval.endsWith('m')) {
      const mins = parseInt(interval) || 1;
      return Math.floor(timeSec / (mins * 60)) * (mins * 60);
    }

    // 6. Seconds
    if (interval.endsWith('s')) {
      const secs = parseInt(interval, 10) || 1;
      return secs > 1 ? Math.floor(timeSec / secs) * secs : timeSec;
    }

    return timeSec;
  }

  /**
   * Convert interval string to seconds
   */
  static intervalToSeconds(interval) {
    if (!interval) return 900;
    if (interval === '1s') return 1;
    if (interval === '10s') return 10;
    if (interval === '1m') return 60;
    if (interval === '3m') return 180;
    if (interval === '5m') return 300;
    if (interval === '15m') return 900;
    if (interval === '30m') return 1800;
    if (interval === '1h') return 3600;
    if (interval === '2h') return 7200;
    if (interval === '4h') return 14400;
    if (interval === '6h') return 21600;
    if (interval === '8h') return 28800;
    if (interval === '12h') return 43200;
    if (interval === '1d' || interval === '1D') return 86400;
    if (interval === '3d' || interval === '3D') return 3 * 86400;
    if (interval === '5d' || interval === '5D') return 5 * 86400;
    if (interval === '1w' || interval === '1W') return 7 * 86400;
    if (interval === '2w' || interval === '2W') return 14 * 86400;
    if (interval === '1M') return 30 * 86400;
    if (interval === '3M') return 90 * 86400;
    if (interval === '6M') return 180 * 86400;
    if (interval === '1Y' || interval === '12M') return 365 * 86400;
    return 900;
  }

  /**
   * Aggregate smaller candles into higher timeframe bars
   */
  static aggregateKlines(rawKlines, targetInterval) {
    if (!rawKlines || rawKlines.length === 0) return [];
    const isReference = Boolean(rawKlines[0]?.isReference);
    const result = [];
    let cur = null;

    for (const bar of rawKlines) {
      const bTime = DataFeedManager.getBucketTime(bar.time, targetInterval);
      if (!cur || cur.time !== bTime) {
        if (cur) result.push(cur);
        cur = {
          time: bTime,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
          volume: bar.volume,
          color: bar.close >= bar.open ? '#089981' : '#f23645'
        };
        if (isReference) cur.isReference = true;
      } else {
        cur.high = Math.max(cur.high, bar.high);
        cur.low = Math.min(cur.low, bar.low);
        cur.close = bar.close;
        cur.volume += bar.volume;
        cur.color = cur.close >= cur.open ? '#089981' : '#f23645';
      }
    }
    if (cur) result.push(cur);
    return result;
  }

  /**
   * Fetch complete continuous BTCUSD historical daily candles from Bitstamp (August 18, 2011 to Present).
   * Over 15 years of uninterrupted cycle data (5,500+ daily bars).
   * Includes request deduplication and in-memory caching.
   */
  async fetchBitstampDailyFull() {
    const now = Date.now();
    if (this.bitstampDailyCache && (now - this.bitstampDailyCache.time) < 120000 && this.bitstampDailyCache.data.length > 0) {
      return this.bitstampDailyCache.data;
    }

    if (this.bitstampInFlight) {
      return this.bitstampInFlight;
    }

    this.bitstampInFlight = (async () => {
      try {
        const pages = [];
        let end = null;
        for (let i = 0; i < 7; i++) {
          const url = `https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=86400&limit=1000${end ? `&end=${end}` : ''}`;
          const res = await fetchT(url);
          if (!res.ok) break;
          const json = await res.json();
          const ohlc = json.data?.ohlc || [];
          if (ohlc.length === 0) break;
          pages.unshift(ohlc);
          const earliestInBatch = parseInt(ohlc[0].timestamp, 10);
          if (earliestInBatch <= 1313625600) break; // Aug 18, 2011 genesis on Bitstamp
          end = earliestInBatch - 1;
        }
        const allCandles = pages.flat();

        const candleMap = new Map();
        for (const c of allCandles) {
          const time = parseInt(c.timestamp, 10);
          const open = parseFloat(c.open);
          const high = parseFloat(c.high);
          const low = parseFloat(c.low);
          const close = parseFloat(c.close);
          const volume = parseFloat(c.volume);
          candleMap.set(time, {
            time,
            open,
            high,
            low,
            close,
            volume,
            color: close >= open ? '#089981' : '#f23645'
          });
        }

        const result = Array.from(candleMap.values()).sort((a, b) => a.time - b.time);
        this.bitstampDailyCache = { time: Date.now(), data: result };
        return result;
      } catch (e) {
        console.warn('[DataFeed] Bitstamp historical daily fetch error:', e);
        return this.bitstampDailyCache?.data || [];
      } finally {
        this.bitstampInFlight = null;
      }
    })();

    return this.bitstampInFlight;
  }

  /**
   * Fetch continuous historical data from Gate.io.
   * For BTC_USDT, combines with BTC_GENESIS_MONTHLY (August 2011 to February 2013)
   * and Bitstamp daily history for full 15-year macro depth.
   */
  async fetchGateioKlines(symbolOrInterval, intervalOrLimit = 1000, maybeLimit = 1000) {
    let symbol = 'BTC_USDT';
    let interval = symbolOrInterval;
    let limit = typeof intervalOrLimit === 'number' ? intervalOrLimit : maybeLimit;
    if (typeof intervalOrLimit === 'string') {
      symbol = symbolOrInterval || 'BTC_USDT';
      interval = intervalOrLimit;
    }

    const gatePair = DataFeedManager.formatGateioPair(symbol);
    const cacheKey = `${gatePair}_${interval}`;
    const now = Date.now();
    const cached = this.gateioCache.get(cacheKey);
    if (cached && (now - cached.time) < 60000 && cached.data.length > 0) {
      return cached.data;
    }

    if (this.gateioInFlight.has(cacheKey)) {
      return this.gateioInFlight.get(cacheKey);
    }

    const isBtcPair = gatePair === 'BTC_USDT';

    const promise = (async () => {
      try {
        let result = [];
        if (['1M', '3M', '6M', '1Y', '12M'].includes(interval)) {
          const url = `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${gatePair}&interval=30d&limit=1000`;
          const res = await fetchT(url);
          if (!res.ok) throw new Error(`Gate.io monthly error: ${res.status}`);
          const data = await res.json();
          const gateMonthly = data.map((item) => ({
            time: parseInt(item[0], 10),
            open: parseFloat(item[5]),
            high: parseFloat(item[3]),
            low: parseFloat(item[4]),
            close: parseFloat(item[2]),
            volume: parseFloat(item[6]),
            color: parseFloat(item[2]) >= parseFloat(item[5]) ? '#089981' : '#f23645'
          }));

          const candleMap = new Map();
          const combined = isBtcPair ? [...BTC_GENESIS_MONTHLY, ...gateMonthly] : gateMonthly;
          combined.forEach((c) => {
            candleMap.set(c.time, c);
          });
          const fullMonthly = Array.from(candleMap.values()).sort((a, b) => a.time - b.time);

          if (interval === '1M') {
            result = fullMonthly;
          } else {
            result = DataFeedManager.aggregateKlines(fullMonthly, interval);
          }
        } else if (interval === '1w' || interval === '2w') {
          const url = `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${gatePair}&interval=7d&limit=1000`;
          const res = await fetchT(url);
          if (!res.ok) throw new Error(`Gate.io weekly error: ${res.status}`);
          const data = await res.json();
          const gateWeekly = data.map((item) => ({
            time: parseInt(item[0], 10),
            open: parseFloat(item[5]),
            high: parseFloat(item[3]),
            low: parseFloat(item[4]),
            close: parseFloat(item[2]),
            volume: parseFloat(item[6]),
            color: parseFloat(item[2]) >= parseFloat(item[5]) ? '#089981' : '#f23645'
          }));

          const wMap = new Map();
          gateWeekly.forEach((c) => wMap.set(c.time, c));
          const cleanWeekly = Array.from(wMap.values()).sort((a, b) => a.time - b.time);

          if (interval === '1w') {
            result = cleanWeekly;
          } else {
            result = DataFeedManager.aggregateKlines(cleanWeekly, interval);
          }
        } else if (['1d', '3d', '5d'].includes(interval)) {
          const dailyPages = [];
          try {
            const res1 = await fetchT(`https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${gatePair}&interval=1d&limit=1000`);
            if (res1.ok) {
              const data1 = await res1.json();
              if (Array.isArray(data1) && data1.length > 0) {
                dailyPages.unshift(data1);
                let earliest = parseInt(data1[0][0], 10);
                let page = 0;
                while (earliest > 1500000000 && page < 5) {
                  page++;
                  const resNext = await fetchT(`https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${gatePair}&interval=1d&limit=1000&to=${earliest - 1}`);
                  if (!resNext.ok) break;
                  const dataNext = await resNext.json();
                  if (!Array.isArray(dataNext) || dataNext.length === 0) break;
                  dailyPages.unshift(dataNext);
                  const nextEarliest = parseInt(dataNext[0][0], 10);
                  if (nextEarliest >= earliest) break;
                  earliest = nextEarliest;
                }
              }
            }
          } catch (e) {
            console.warn('[DataFeed] Gate.io daily fetch warning:', e);
          }
          const allDaily = dailyPages.flat();

          // Merge with Bitstamp historical daily (2011-2018) for BTC macro depth
          let bitstampHistory = [];
          if (isBtcPair) {
            try {
              bitstampHistory = await this.fetchBitstampDailyFull();
            } catch (e) {}
          }

          const dMap = new Map();
          if (bitstampHistory && bitstampHistory.length > 0) {
            bitstampHistory.forEach((c) => dMap.set(c.time, c));
          }

          if (allDaily.length > 0) {
            allDaily.forEach((item) => {
              const time = parseInt(item[0], 10);
              const open = parseFloat(item[5]);
              const high = parseFloat(item[3]);
              const low = parseFloat(item[4]);
              const close = parseFloat(item[2]);
              const volume = parseFloat(item[6]);
              dMap.set(time, {
                time,
                open,
                high,
                low,
                close,
                volume,
                color: close >= open ? '#089981' : '#f23645'
              });
            });
          }

          const cleanDaily = Array.from(dMap.values()).sort((a, b) => a.time - b.time);
          if (cleanDaily.length === 0) throw new Error('Gate.io daily empty');

          if (interval === '1d') {
            result = cleanDaily;
          } else {
            result = DataFeedManager.aggregateKlines(cleanDaily, interval);
          }
        } else if (['3m', '2h', '6h', '12h'].includes(interval)) {
          const baseMap = { '3m': { base: '1m', mult: 3 }, '2h': { base: '1h', mult: 2 }, '6h': { base: '1h', mult: 6 }, '12h': { base: '4h', mult: 3 } };
          const cfg = baseMap[interval];
          const rawBars = await this.fetchGateioKlines(gatePair, cfg.base, Math.min(1000, limit * cfg.mult));
          result = DataFeedManager.aggregateKlines(rawBars, interval);
        } else {
          const gateInterval = this.getExchangeInterval('gateio', interval);
          const url = `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${gatePair}&interval=${gateInterval}&limit=${Math.min(limit, 1000)}`;
          const res = await fetchT(url);
          if (!res.ok) throw new Error(`Gate.io error: ${res.status}`);
          const data = await res.json();
          result = data.map((item) => ({
            time: parseInt(item[0], 10),
            open: parseFloat(item[5]),
            high: parseFloat(item[3]),
            low: parseFloat(item[4]),
            close: parseFloat(item[2]),
            volume: parseFloat(item[6]),
            color: parseFloat(item[2]) >= parseFloat(item[5]) ? '#089981' : '#f23645'
          }));
        }

        this.gateioCache.set(cacheKey, { time: Date.now(), data: result });
        return result;
      } catch (e) {
        console.warn(`[DataFeed] Error in fetchGateioKlines (${gatePair} ${interval}):`, e);
        return this.gateioCache.get(cacheKey)?.data || [];
      } finally {
        this.gateioInFlight.delete(cacheKey);
      }
    })();

    this.gateioInFlight.set(cacheKey, promise);
    return promise;
  }

  /**
   * Fetch historical candlestick data
   */
  async fetchHistoricalKlines(exchange, marketType, symbol, interval, limit = 500) {
    const sym = this.normalizeSymbol(symbol);
    let activeExchange = exchange;

    // Special routing for DEX tokens (DIEM has native multi-timeframe aggregation from real pool history)
    if (sym === 'DIEMUSDT' || sym === 'DIEM' || exchange === 'dex') {
      return this.fetchDiemKlines(interval, limit);
    }
    if (sym === 'BTC_USDT' || activeExchange === 'gateio') {
      return this.fetchGateioKlines(sym, interval, limit);
    }
    if (sym === 'BTCUSD' || activeExchange === 'bitstamp') {
      // Direct Bitstamp REST is blocked by CORS/anti-bot in browser; provide authentic 2011+ macro history via Gate.io + Genesis
      const gateData = await this.fetchGateioKlines(sym, interval, limit);
      if (gateData && gateData.length > 0) return gateData;
      activeExchange = 'bitstamp';
    }
    if (sym === 'VVVUSDT' || sym === 'VVV' || activeExchange === 'bybit') {
      activeExchange = 'bybit';
    }

    // Handle synthetic / aggregated intervals for pairs (3d, 5d, 2w, 3M, 6M, 1Y, 12M)
    // Note: Bybit has no native 3d interval (only D, W, M), so 3d must be aggregated from 1d
    if (['3d', '5d', '2w', '3M', '6M', '1Y', '12M'].includes(interval)) {
      const isDailyAgg = interval === '3d' || interval === '5d';
      const isWeeklyAgg = interval === '2w';
      const baseInterval = isDailyAgg ? '1d' : (isWeeklyAgg ? '1w' : '1M');
      const multiplier = interval === '3d' ? 3 : (interval === '5d' ? 5 : (interval === '2w' ? 2 : (interval === '3M' ? 3 : (interval === '6M' ? 6 : 12))));
      const fetchLimit = Math.min(1000, limit * multiplier);

      const rawKlines = await this.fetchHistoricalKlines(activeExchange, marketType, symbol, baseInterval, fetchLimit);
      return DataFeedManager.aggregateKlines(rawKlines, interval);
    }

    const exInterval = this.getExchangeInterval(activeExchange, interval);

    try {
      if (activeExchange === 'binance') {
        const isFutures = marketType === 'futures';
        const baseUrl = isFutures
          ? 'https://fapi.binance.com/fapi/v1/klines'
          : 'https://api.binance.com/api/v3/klines';

        // 1s interval is only available on Spot
        const actualInterval = (isFutures && exInterval === '1s') ? '1m' : exInterval;
        const url = `${baseUrl}?symbol=${sym}&interval=${actualInterval}&limit=${limit}`;

        const res = await fetchT(url);
        if (!res.ok) {
          // If Binance fails (e.g. Bybit-only coin), try Bybit as secondary
          const bybitCategory = isFutures ? 'linear' : 'spot';
          const bybitInterval = this.getExchangeInterval('bybit', interval);
          const bybitRes = await fetchT(`https://api.bybit.com/v5/market/kline?category=${bybitCategory}&symbol=${sym}&interval=${bybitInterval}&limit=${Math.min(limit, 1000)}`);
          if (bybitRes.ok) {
            const bybitJson = await bybitRes.json();
            if (bybitJson.retCode === 0 && bybitJson.result && bybitJson.result.list && bybitJson.result.list.length > 0) {
              const list = [...bybitJson.result.list].reverse();
              return list.map((item) => {
                const open = parseFloat(item[1]);
                const high = parseFloat(item[2]);
                const low = parseFloat(item[3]);
                const close = parseFloat(item[4]);
                const volume = parseFloat(item[5]);
                return {
                  time: Math.floor(parseInt(item[0]) / 1000),
                  open,
                  high,
                  low,
                  close,
                  volume,
                  color: close >= open ? '#089981' : '#f23645'
                };
              });
            }
          }
          throw new Error(`Binance error: ${res.status} ${res.statusText}`);
        }
        const data = await res.json();

        return data.map((item) => {
          const open = parseFloat(item[1]);
          const high = parseFloat(item[2]);
          const low = parseFloat(item[3]);
          const close = parseFloat(item[4]);
          const volume = parseFloat(item[5]);
          return {
            time: Math.floor(item[0] / 1000),
            open,
            high,
            low,
            close,
            volume,
            isSynthetic: isFutures && interval === '1s',
            color: close >= open ? '#089981' : '#f23645'
          };
        });
      } else if (activeExchange === 'bybit') {
        const category = marketType === 'futures' ? 'linear' : 'spot';
        const url = `https://api.bybit.com/v5/market/kline?category=${category}&symbol=${sym}&interval=${exInterval}&limit=${Math.min(limit, 1000)}`;

        const res = await fetchT(url);
        if (!res.ok) throw new Error(`Bybit error: ${res.status} ${res.statusText}`);
        const json = await res.json();

        if (json.retCode !== 0 || !json.result || !json.result.list) {
          throw new Error(json.retMsg || 'Failed to load Bybit klines');
        }

        // Bybit returns newest first, so we reverse
        const list = [...json.result.list].reverse();
        return list.map((item) => {
          const open = parseFloat(item[1]);
          const high = parseFloat(item[2]);
          const low = parseFloat(item[3]);
          const close = parseFloat(item[4]);
          const volume = parseFloat(item[5]);
          return {
            time: Math.floor(parseInt(item[0]) / 1000),
            open,
            high,
            low,
            close,
            volume,
            isSynthetic: interval === '1s',
            color: close >= open ? '#089981' : '#f23645'
          };
        });
      } else if (activeExchange === 'bitstamp') {
        const pairSlug = sym.toLowerCase();
        const url = `https://www.bitstamp.net/api/v2/ohlc/${pairSlug}/?step=${exInterval}&limit=${Math.min(limit, 1000)}`;
        const res = await fetchT(url);
        if (!res.ok) throw new Error(`Bitstamp error: ${res.status} ${res.statusText}`);
        const json = await res.json();
        const ohlc = json.data?.ohlc || [];
        return ohlc.map((item) => {
          const open = parseFloat(item.open);
          const high = parseFloat(item.high);
          const low = parseFloat(item.low);
          const close = parseFloat(item.close);
          const volume = parseFloat(item.volume);
          return {
            time: parseInt(item.timestamp, 10),
            open,
            high,
            low,
            close,
            volume,
            color: close >= open ? '#089981' : '#f23645'
          };
        });
      }
    } catch (err) {
      console.warn(`[DataFeed] Error fetching klines for ${exchange} ${sym} ${interval}:`, err);
      // Never fabricate OHLCV: a generated random walk makes an outage look like a
      // real price move. Return nothing and let the chart show its "no data" state.
      this.lastError = { message: err.message || String(err), at: Date.now(), symbol: sym, interval, exchange };
      return [];
    }
  }

  /**
   * Fetch OHLCV bars from GeckoTerminal with in-memory caching and request deduplication
   */
  async fetchGeckoOhlcv(pool, timeframe, aggregate = 1, beforeTimestamp = null) {
    const cacheKey = `${pool}_${timeframe}_${aggregate}_${beforeTimestamp || 'latest'}`;
    const now = Date.now();
    const cached = this.diemCache.get(cacheKey);

    // Dynamic TTL: historical pages live 1 hour, daily 90s, hourly 45s, minute 15s
    const ttl = beforeTimestamp ? 3600000 : (timeframe === 'minute' ? 15000 : (timeframe === 'hour' ? 45000 : 90000));
    if (cached && (now - cached.time) < ttl) {
      return cached.data;
    }

    if (this.diemInFlight.has(cacheKey)) {
      return this.diemInFlight.get(cacheKey);
    }

    const promise = (async () => {
      try {
        const url = `https://api.geckoterminal.com/api/v2/networks/base/pools/${pool}/ohlcv/${timeframe}?aggregate=${aggregate}&limit=1000${beforeTimestamp ? `&before_timestamp=${beforeTimestamp}` : ''}`;
        const res = await fetchT(url, { headers: { Accept: 'application/json' } });
        if (!res.ok) {
          throw new Error(`GeckoTerminal HTTP ${res.status}`);
        }
        const json = await res.json();
        const rawList = json?.data?.attributes?.ohlcv_list || [];
        if (this.diemCache.size >= 50) {
          const oldestKey = this.diemCache.keys().next().value;
          if (oldestKey !== undefined) this.diemCache.delete(oldestKey);
        }
        this.diemCache.set(cacheKey, { time: Date.now(), data: rawList });
        return rawList;
      } finally {
        this.diemInFlight.delete(cacheKey);
      }
    })();

    this.diemInFlight.set(cacheKey, promise);
    return promise;
  }

  async fetchDiemKlines(interval, limit = 500) {
    // Primary pool: DIEM / USDC on Base (Aerodrome Slipstream 0.05%)
    // Pool Address: 0xbc3231036ee1eca03e5f67fecedc640d21610823 (Created August 20, 2025)
    const diemUsdcPool = '0xbc3231036ee1eca03e5f67fecedc640d21610823';
    const vvvDiemPool = '0x01271A205e3F37cbfC9B353170D726060E193C0D';

    const isAggregatedTimeframe = ['3d', '3D', '5d', '5D', '1w', '1W', '2w', '2W', '1M', '3M', '6M', '1Y', '12M'].includes(interval);
    const isDayTimeframe = interval === '1d' || interval === '1D';

    try {
      if (isAggregatedTimeframe || isDayTimeframe) {
        // 1. Fetch Page 1 of daily bars (covers up to last ~184 days)
        const rawList1 = await this.fetchGeckoOhlcv(diemUsdcPool, 'day', 1);
        let allDayBars = [...rawList1];

        // 2. If oldest candle is recent and we need full history, fetch Page 2
        if (rawList1.length > 0) {
          const oldestTs = rawList1[rawList1.length - 1][0];
          // If oldest candle is after October 2025, fetch Page 2
          if (oldestTs > 1761955200) {
            try {
              const rawList2 = await this.fetchGeckoOhlcv(diemUsdcPool, 'day', 1, oldestTs);
              if (rawList2 && rawList2.length > 0) {
                allDayBars.push(...rawList2);
              }
            } catch (p2Err) {
              console.warn('[DataFeed] Page 2 day fetch notice:', p2Err.message);
            }
          }
        }

        // 3. Convert to formatted bars
        const parsedBars = allDayBars.map(item => ({
          time: item[0],
          open: parseFloat(item[1]),
          high: parseFloat(item[2]),
          low: parseFloat(item[3]),
          close: parseFloat(item[4]),
          volume: parseFloat(item[5])
        }));

        // 4. Prepend known August 2025 inception bars
        parsedBars.push(...DIEM_GENESIS_BARS);

        // 5. Deduplicate and sort strictly ascending
        const seen = new Set();
        const cleanDayBars = [];
        parsedBars.sort((a, b) => a.time - b.time).forEach(b => {
          if (!seen.has(b.time) && !isNaN(b.time) && b.time > 0 && b.close > 0) {
            seen.add(b.time);
            cleanDayBars.push({
              time: b.time,
              open: b.open,
              high: b.high,
              low: b.low,
              close: b.close,
              volume: b.volume,
              color: b.close >= b.open ? '#089981' : '#f23645'
            });
          }
        });

        // 6. If aggregated (e.g. 1M, 1w), aggregate into target interval bars!
        if (isAggregatedTimeframe) {
          const aggregated = DataFeedManager.aggregateKlines(cleanDayBars, interval);
          if (aggregated.length > 0) {
            return aggregated;
          }
        } else if (cleanDayBars.length > 0) {
          // 1D: Return daily bars directly without fake backfill
          return cleanDayBars.slice(-limit);
        }
      } else {
        // Intraday (minute & hour)
        let timeframe = 'minute';
        let aggregate = 15;
        let postAggregate = 1;

        if (interval === '1s' || interval === '1m') { timeframe = 'minute'; aggregate = 1; }
        else if (interval === '3m') { timeframe = 'minute'; aggregate = 1; postAggregate = 3; }
        else if (interval === '5m') { timeframe = 'minute'; aggregate = 5; }
        else if (interval === '15m') { timeframe = 'minute'; aggregate = 15; }
        else if (interval === '30m') { timeframe = 'minute'; aggregate = 15; postAggregate = 2; }
        else if (interval === '1h') { timeframe = 'hour'; aggregate = 1; }
        else if (interval === '2h') { timeframe = 'hour'; aggregate = 1; postAggregate = 2; }
        else if (interval === '4h') { timeframe = 'hour'; aggregate = 4; }
        else if (interval === '6h') { timeframe = 'hour'; aggregate = 1; postAggregate = 6; }
        else if (interval === '8h') { timeframe = 'hour'; aggregate = 4; postAggregate = 2; }
        else if (interval === '12h') { timeframe = 'hour'; aggregate = 12; }
        else if (interval.endsWith('m')) {
          timeframe = 'minute';
          const num = parseInt(interval) || 15;
          aggregate = num <= 2 ? 1 : (num <= 8 ? 5 : 15);
        } else if (interval.endsWith('h')) {
          timeframe = 'hour';
          const num = parseInt(interval) || 1;
          aggregate = num <= 2 ? 1 : (num <= 6 ? 4 : 12);
        }

        const rawList = await this.fetchGeckoOhlcv(diemUsdcPool, timeframe, aggregate);
        if (rawList && rawList.length > 0) {
          const list = [...rawList].reverse();
          const validBars = list.map(item => ({
            time: item[0],
            open: parseFloat(item[1]),
            high: parseFloat(item[2]),
            low: parseFloat(item[3]),
            close: parseFloat(item[4]),
            volume: parseFloat(item[5]),
            color: parseFloat(item[4]) >= parseFloat(item[1]) ? '#089981' : '#f23645'
          }));

          const seen = new Set();
          let cleanBars = [];
          validBars.sort((a, b) => a.time - b.time).forEach(b => {
            if (!seen.has(b.time) && !isNaN(b.time) && b.time > 0 && b.close > 0) {
              seen.add(b.time);
              cleanBars.push(b);
            }
          });

          if (postAggregate > 1) {
            cleanBars = DataFeedManager.aggregateKlines(cleanBars, interval);
          }

          // Minor gap filling on intraday candles if needed
          const stepSec = DataFeedManager.intervalToSeconds(interval);
          if (stepSec > 0 && stepSec <= 3600) {
            const continuousBars = [];
            for (let i = 0; i < cleanBars.length; i++) {
              const current = cleanBars[i];
              if (continuousBars.length > 0) {
                const prev = continuousBars[continuousBars.length - 1];
                let nextExpected = prev.time + stepSec;
                let gapCount = 0;
                while (nextExpected < current.time && gapCount < 24) {
                  continuousBars.push({
                    time: nextExpected,
                    open: prev.close,
                    high: prev.close,
                    low: prev.close,
                    close: prev.close,
                    volume: 0,
                    color: '#089981'
                  });
                  nextExpected += stepSec;
                  gapCount++;
                }
              }
              continuousBars.push(current);
            }
            cleanBars = continuousBars;
          }

          if (cleanBars.length > 0) {
            return cleanBars;
          }
        }
      }
    } catch (e) {
      console.warn('[DataFeed] GeckoTerminal DIEM fetch error:', e.message);
    }

    // Last resort: a real live USD quote from DexScreener (null when unavailable).
    let livePrice = null;
    for (const pool of [diemUsdcPool, vvvDiemPool]) {
      try {
        const dsRes = await fetchT(`https://api.dexscreener.com/latest/dex/pairs/base/${pool}`);
        if (!dsRes.ok) continue;
        const dsJson = await dsRes.json();
        const p = parseFloat(dsJson?.pair?.priceUsd || dsJson?.pairs?.[0]?.priceUsd);
        if (Number.isFinite(p) && p > 0) {
          livePrice = p;
          break;
        }
      } catch (e) {
        // try next pool
      }
    }

    // Hand-maintained monthly reference table for DIEM (see DIEM_MONTHLY_HISTORY).
    // Real history, but NOT live: each bar is tagged isReference so the chart can
    // say so instead of implying the series is being updated automatically.
    if (['1M', '3M', '6M', '1Y', '12M'].includes(interval)) {
      const monthlyBars = DIEM_MONTHLY_HISTORY.map(b => ({ ...b, isReference: true }));
      const last = monthlyBars[monthlyBars.length - 1];
      // Only extend the last monthly bar when a real quote was actually observed.
      if (last && livePrice) {
        last.close = livePrice;
        last.high = Math.max(last.high, livePrice);
        last.low = Math.min(last.low, livePrice);
        last.color = last.close >= last.open ? '#089981' : '#f23645';
      }
      if (interval === '1M') return monthlyBars;
      return DataFeedManager.aggregateKlines(monthlyBars, interval);
    }

    // No real intraday series available: return nothing rather than invent bars.
    this.lastError = { message: 'DIEM intraday data unavailable', at: Date.now(), symbol: 'DIEM' };
    return [];
  }

  subscribeDiem(interval, callback) {
    const diemUsdcPool = '0xbc3231036ee1eca03e5f67fecedc640d21610823';
    const vvvDiemPool = '0x01271A205e3F37cbfC9B353170D726060E193C0D';
    // The live bar is built ONLY from prices actually observed during the bucket.
    let bucket = null;
    let inFlight = false;
    let cancelled = false;

    const readPrice = async () => {
      for (const pool of [diemUsdcPool, vvvDiemPool]) {
        try {
          const res = await fetchT(`https://api.dexscreener.com/latest/dex/pairs/base/${pool}`);
          if (!res.ok) continue;
          const json = await res.json();
          const p = parseFloat(json?.pair?.priceUsd || json?.pairs?.[0]?.priceUsd);
          if (Number.isFinite(p) && p > 0) return p;
        } catch (e) {
          // try the next pool
        }
      }
      return null;
    };

    const poll = async () => {
      if (inFlight || cancelled) return;
      inFlight = true;
      try {
        const price = await readPrice();
        // No quote this tick: emit nothing at all (no invented wick, no fake volume).
        if (price === null || cancelled) return;

        const bucketTime = DataFeedManager.getBucketTime(Math.floor(Date.now() / 1000), interval);
        if (!bucket || bucket.time !== bucketTime) {
          bucket = { time: bucketTime, open: price, high: price, low: price, close: price };
        } else {
          bucket.high = Math.max(bucket.high, price);
          bucket.low = Math.min(bucket.low, price);
          bucket.close = price;
        }

        callback({
          ...bucket,
          volume: null,             // DexScreener exposes no traded volume for the pair
          volumeUnavailable: true,
          isSynthetic: true,        // keeps DIEM excluded from trade alerts, as before
          color: bucket.close >= bucket.open ? '#089981' : '#f23645'
        });
      } finally {
        inFlight = false;
      }
    };

    poll();
    const timer = setInterval(poll, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }

  _createSyntheticRelay(targetInterval, callback) {
    let lastBaseTime = 0;
    let lastBaseVolume = 0;
    return (baseCandle) => {
      const bucketTime = DataFeedManager.getBucketTime(baseCandle.time, targetInterval);
      let volumeDelta = 0;
      const baseVol = Number.isFinite(baseCandle.volume) ? baseCandle.volume : 0;
      if (lastBaseTime === 0) {
        lastBaseTime = baseCandle.time;
        lastBaseVolume = baseVol;
      } else if (baseCandle.time === lastBaseTime) {
        volumeDelta = Math.max(0, baseVol - lastBaseVolume);
        lastBaseVolume = baseVol;
      } else {
        lastBaseTime = baseCandle.time;
        lastBaseVolume = baseVol;
        volumeDelta = baseVol;
      }

      callback({
        time: bucketTime,
        open: baseCandle.open,
        high: baseCandle.high,
        low: baseCandle.low,
        close: baseCandle.close,
        volume: baseCandle.volume,
        volumeDelta,
        isSynthetic: true,
        color: baseCandle.close >= baseCandle.open ? '#089981' : '#f23645'
      });
    };
  }

  /**
   * Subscribe to real-time candlestick stream
   */
  subscribeKlines(exchange, marketType, symbol, interval, callback) {
    const symClean = this.normalizeSymbol(symbol);
    if (symClean === 'DIEMUSDT' || symClean === 'DIEM' || exchange === 'dex') {
      return this.subscribeDiem(interval, callback);
    }
    let activeExchange = exchange;
    if (symClean === 'BTC_USDT' || exchange === 'gateio') {
      activeExchange = 'gateio';
    } else if (symClean === 'BTCUSD' || exchange === 'bitstamp') {
      activeExchange = 'gateio';
    }
    if (symClean === 'VVVUSDT' || symClean === 'VVV') {
      activeExchange = 'bybit';
    }

    if ((activeExchange === 'bybit' || (activeExchange === 'binance' && marketType === 'futures')) && interval === '1s') {
      const fallback1mCallback = (baseCandle) => {
        callback({
          ...baseCandle,
          isSynthetic: true
        });
      };
      return this.subscribeKlines(activeExchange, marketType, symClean, '1m', fallback1mCallback);
    }

    const gateSynthMap = {
      '3m': '1m',
      '2h': '1h',
      '6h': '1h',
      '12h': '4h'
    };
    if (activeExchange === 'gateio' && gateSynthMap[interval]) {
      const baseInterval = gateSynthMap[interval];
      return this.subscribeKlines(activeExchange, marketType, symClean, baseInterval, this._createSyntheticRelay(interval, callback));
    }

    if (['3d', '5d', '2w', '3M', '6M', '1Y', '12M'].includes(interval)) {
      const isDailyAgg = interval === '3d' || interval === '5d';
      const isWeeklyAgg = interval === '2w';
      const baseInterval = isDailyAgg ? '1d' : (isWeeklyAgg ? '1w' : '1M');
      return this.subscribeKlines(activeExchange, marketType, symClean, baseInterval, this._createSyntheticRelay(interval, callback));
    }

    const subKey = `${activeExchange}_${marketType}_${symClean}_${interval}`;

    if (!this.subscribers.has(subKey)) {
      this.subscribers.set(subKey, new Set());
    }
    this.subscribers.get(subKey).add(callback);

    this.ensureSocketConnection(activeExchange, marketType);
    this.sendSubscription(activeExchange, marketType, symClean, interval, true);

    return () => {
      this.unsubscribeKlines(activeExchange, marketType, symClean, interval, callback);
    };
  }

  _closeIdleSocket(socketKey) {
    if (this.pingIntervals.has(socketKey)) {
      clearInterval(this.pingIntervals.get(socketKey));
      this.pingIntervals.delete(socketKey);
    }
    if (this.reconnectTimers.has(socketKey)) {
      clearTimeout(this.reconnectTimers.get(socketKey));
      this.reconnectTimers.delete(socketKey);
    }
    this.reconnectAttempts.delete(socketKey);
    const ws = this.sockets.get(socketKey);
    if (ws) {
      this.sockets.delete(socketKey);
      try { ws.close(); } catch {}
    }
  }

  unsubscribeKlines(exchange, marketType, symbol, interval, callback) {
    const symClean = this.normalizeSymbol(symbol);
    const subKey = `${exchange}_${marketType}_${symClean}_${interval}`;
    if (this.subscribers.has(subKey)) {
      const set = this.subscribers.get(subKey);
      set.delete(callback);
      if (set.size === 0) {
        this.subscribers.delete(subKey);
        this.sendSubscription(exchange, marketType, symClean, interval, false);
        const socketKey = `${exchange}_${marketType}`;
        const active = this.activeSubscriptions.get(socketKey);
        if (!active || active.size === 0) {
          this._closeIdleSocket(socketKey);
        }
      }
    }
  }

  _safeSend(ws, payload) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
      return true;
    } catch (e) {
      return false;
    }
  }

  ensureSocketConnection(exchange, marketType) {
    const socketKey = `${exchange}_${marketType}`;
    const existing = this.sockets.get(socketKey);

    if (existing && (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING)) {
      return;
    }

    let url = '';
    if (exchange === 'binance') {
      url = marketType === 'futures'
        ? 'wss://fstream.binance.com/ws'
        : 'wss://stream.binance.com:9443/ws';
    } else if (exchange === 'bybit') {
      const cat = marketType === 'futures' ? 'linear' : 'spot';
      url = `wss://stream.bybit.com/v5/public/${cat}`;
    } else if (exchange === 'gateio') {
      url = 'wss://api.gateio.ws/ws/v4/';
    }

    if (!url) {
      console.warn(`[DataFeed] Unsupported WebSocket exchange: ${exchange}`);
      return;
    }

    try {
      const ws = new WebSocket(url);
      this.sockets.set(socketKey, ws);

      if (!this.activeSubscriptions.has(socketKey)) {
        this.activeSubscriptions.set(socketKey, new Set());
      }

      ws.onopen = () => {
        if (this.sockets.get(socketKey) !== ws) return;
        this.reconnectAttempts.set(socketKey, 0);
        console.log(`[DataFeed] Connected to ${socketKey} WebSocket`);
        // Resubscribe all active streams for this socket
        const activeStreams = this.activeSubscriptions.get(socketKey);
        if (activeStreams && activeStreams.size > 0) {
          this.resubscribeAll(exchange, marketType, Array.from(activeStreams));
        }

        if (this.pingIntervals.has(socketKey)) {
          clearInterval(this.pingIntervals.get(socketKey));
          this.pingIntervals.delete(socketKey);
        }
        if (exchange === 'bybit' || exchange === 'gateio') {
          const pingId = setInterval(() => {
            if (ws.readyState !== WebSocket.OPEN) return;
            if (exchange === 'bybit') {
              this._safeSend(ws, { op: 'ping' });
            } else if (exchange === 'gateio') {
              this._safeSend(ws, { time: Math.floor(Date.now() / 1000), channel: 'spot.ping' });
            }
          }, 20000);
          this.pingIntervals.set(socketKey, pingId);
        }
      };

      ws.onmessage = (event) => {
        this.handleSocketMessage(exchange, marketType, event.data);
      };

      ws.onerror = (err) => {
        console.warn(`[DataFeed] Socket error on ${socketKey}:`, err);
      };

      ws.onclose = () => {
        if (this.sockets.get(socketKey) !== ws) return;
        this.sockets.delete(socketKey);
        if (this.pingIntervals.has(socketKey)) {
          clearInterval(this.pingIntervals.get(socketKey));
          this.pingIntervals.delete(socketKey);
        }
        const active = this.activeSubscriptions.get(socketKey);
        if (!active || active.size === 0) return;

        if (!this.reconnectTimers.has(socketKey)) {
          const attempts = this.reconnectAttempts.get(socketKey) || 0;
          this.reconnectAttempts.set(socketKey, attempts + 1);
          const baseDelay = Math.min(30000, 3000 * Math.pow(2, attempts));
          const delay = baseDelay + Math.floor(Math.random() * 1000);
          console.warn(`[DataFeed] Socket closed on ${socketKey}, reconnecting in ${delay}ms...`);
          const t = setTimeout(() => {
            this.reconnectTimers.delete(socketKey);
            const stillActive = this.activeSubscriptions.get(socketKey);
            if (stillActive && stillActive.size > 0) {
              this.ensureSocketConnection(exchange, marketType);
            }
          }, delay);
          this.reconnectTimers.set(socketKey, t);
        }
      };
    } catch (e) {
      console.error(`[DataFeed] Failed creating WebSocket for ${socketKey}:`, e);
    }
  }

  sendSubscription(exchange, marketType, symbol, interval, isSubscribe) {
    const socketKey = `${exchange}_${marketType}`;
    const ws = this.sockets.get(socketKey);
    const sym = this.normalizeSymbol(symbol);
    const exInterval = this.getExchangeInterval(exchange, interval);

    let streamName = '';
    if (exchange === 'binance') {
      const actualInterval = (marketType === 'futures' && exInterval === '1s') ? '1m' : exInterval;
      streamName = `${sym.toLowerCase()}@kline_${actualInterval}`;
    } else if (exchange === 'bybit') {
      streamName = `kline.${exInterval}.${sym}`;
    } else if (exchange === 'gateio') {
      const gateSym = DataFeedManager.formatGateioPair(sym);
      streamName = `${exInterval}_${gateSym}`;
    }

    if (!streamName) return;

    const activeSet = this.activeSubscriptions.get(socketKey);
    if (isSubscribe) {
      if (activeSet) activeSet.add(streamName);
    } else {
      if (activeSet) activeSet.delete(streamName);
    }

    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    if (exchange === 'binance') {
      this._safeSend(ws, {
        method: isSubscribe ? 'SUBSCRIBE' : 'UNSUBSCRIBE',
        params: [streamName],
        id: ++this.subIdCounter
      });
    } else if (exchange === 'bybit') {
      this._safeSend(ws, {
        op: isSubscribe ? 'subscribe' : 'unsubscribe',
        args: [streamName]
      });
    } else if (exchange === 'gateio') {
      const parts = streamName.split('_');
      const inv = parts[0];
      const s = parts.slice(1).join('_');
      this._safeSend(ws, {
        time: Math.floor(Date.now() / 1000),
        channel: 'spot.candlesticks',
        event: isSubscribe ? 'subscribe' : 'unsubscribe',
        payload: [inv, s]
      });
    }
  }

  resubscribeAll(exchange, marketType, streamList) {
    const socketKey = `${exchange}_${marketType}`;
    const ws = this.sockets.get(socketKey);
    if (!ws || ws.readyState !== WebSocket.OPEN || streamList.length === 0) return;

    if (exchange === 'binance') {
      this._safeSend(ws, {
        method: 'SUBSCRIBE',
        params: streamList,
        id: ++this.subIdCounter
      });
    } else if (exchange === 'bybit') {
      this._safeSend(ws, {
        op: 'subscribe',
        args: streamList
      });
    } else if (exchange === 'gateio') {
      streamList.forEach((st) => {
        const parts = st.split('_');
        const inv = parts[0];
        const s = parts.slice(1).join('_');
        this._safeSend(ws, {
          time: Math.floor(Date.now() / 1000),
          channel: 'spot.candlesticks',
          event: 'subscribe',
          payload: [inv, s]
        });
      });
    }
  }

  handleSocketMessage(exchange, marketType, rawData) {
    try {
      const msg = JSON.parse(rawData);

      if (exchange === 'binance') {
        if (msg.e === 'kline' && msg.k) {
          const k = msg.k;
          const symbol = this.normalizeSymbol(msg.s);
          const interval = k.i;
          const subKey = `${exchange}_${marketType}_${symbol}_${interval}`;

          const open = parseFloat(k.o);
          const high = parseFloat(k.h);
          const low = parseFloat(k.l);
          const close = parseFloat(k.c);
          const volume = parseFloat(k.v);

          const candle = {
            time: Math.floor(k.t / 1000),
            open,
            high,
            low,
            close,
            volume,
            isClosed: k.x,
            color: close >= open ? '#089981' : '#f23645'
          };

          const callbacks = this.subscribers.get(subKey);
          if (callbacks) {
            callbacks.forEach((cb) => cb(candle));
          }
        }
      } else if (exchange === 'bybit') {
        if (msg.topic && msg.topic.startsWith('kline.') && msg.data) {
          const parts = msg.topic.split('.');
          const interval = parts[1];
          const symbol = this.normalizeSymbol(parts[2]);

          // Map interval back
          let stdInterval = '15m';
          if (interval === '1') stdInterval = '1m';
          else if (interval === '3') stdInterval = '3m';
          else if (interval === '5') stdInterval = '5m';
          else if (interval === '15') stdInterval = '15m';
          else if (interval === '30') stdInterval = '30m';
          else if (interval === '60') stdInterval = '1h';
          else if (interval === '120') stdInterval = '2h';
          else if (interval === '240') stdInterval = '4h';
          else if (interval === '360') stdInterval = '6h';
          else if (interval === '480') stdInterval = '8h';
          else if (interval === '720') stdInterval = '12h';
          else if (interval === 'D') stdInterval = '1d';
          else if (interval === 'W') stdInterval = '1w';
          else if (interval === 'M') stdInterval = '1M';

          const subKey = `${exchange}_${marketType}_${symbol}_${stdInterval}`;
          const k = msg.data[0];
          if (k) {
            const open = parseFloat(k.open);
            const high = parseFloat(k.high);
            const low = parseFloat(k.low);
            const close = parseFloat(k.close);
            const volume = parseFloat(k.volume);

            const candle = {
              time: Math.floor(parseInt(k.start) / 1000),
              open,
              high,
              low,
              close,
              volume,
              isClosed: k.confirm,
              color: close >= open ? '#089981' : '#f23645'
            };

            const callbacks = this.subscribers.get(subKey);
            if (callbacks) {
              callbacks.forEach((cb) => cb(candle));
            }
          }
        }
      } else if (exchange === 'gateio') {
        if (msg.channel === 'spot.candlesticks' && msg.event === 'update' && msg.result) {
          const k = msg.result;
          const parts = (k.n || '').split('_');
          const inv = parts[0];
          const gateSym = parts.slice(1).join('_').toUpperCase();

          let stdInterval = inv;
          if (inv === '10s') stdInterval = '1s';
          else if (inv === '7d') stdInterval = '1w';
          else if (inv === '30d') stdInterval = '1M';

          const open = parseFloat(k.o);
          const high = parseFloat(k.h);
          const low = parseFloat(k.l);
          const close = parseFloat(k.c);
          const volume = parseFloat(k.a || k.v || 0);

          const candle = {
            time: parseInt(k.t, 10),
            open,
            high,
            low,
            close,
            volume,
            isClosed: !!k.w,
            color: close >= open ? '#089981' : '#f23645'
          };

          const targetKeys = new Set([
            `gateio_${marketType}_${gateSym}_${stdInterval}`,
            `gateio_${marketType}_${gateSym.replace(/_/g, '')}_${stdInterval}`
          ]);
          if (gateSym === 'BTC_USDT') {
            targetKeys.add(`gateio_${marketType}_BTCUSD_${stdInterval}`);
          }

          targetKeys.forEach((key) => {
            const callbacks = this.subscribers.get(key);
            if (callbacks) {
              callbacks.forEach((cb) => {
                try { cb(candle); } catch (e) {}
              });
            }
          });
        }
      }
    } catch (e) {
      // Ignored non-json or heartbeat messages
    }
  }

  /**
   * Search available trading pairs for autocomplete
   */
  async searchSymbols(query) {
    const rawQ = (query || '').trim().toUpperCase();
    const q = rawQ.replace('/', '');
    const popularList = [
      { symbol: 'BTC_USDT', name: 'Bitcoin (Gate.io - 2011+ უძველესი მაკრო ისტორია)', exchange: 'Gate.io', market: 'Spot' },
      { symbol: 'BTCUSDT', name: 'Bitcoin', exchange: 'Binance', market: 'Spot' },
      { symbol: 'BTCUSD', name: 'Bitcoin (Bitstamp)', exchange: 'Bitstamp', market: 'Spot' },
      { symbol: 'ETHUSDT', name: 'Ethereum', exchange: 'Binance', market: 'Spot' },
      { symbol: 'SOLUSDT', name: 'Solana', exchange: 'Binance', market: 'Spot' },
      { symbol: 'BNBUSDT', name: 'BNB', exchange: 'Binance', market: 'Spot' },
      { symbol: 'XRPUSDT', name: 'XRP', exchange: 'Binance', market: 'Spot' },
      { symbol: 'DOGEUSDT', name: 'Dogecoin', exchange: 'Binance', market: 'Spot' },
      { symbol: 'ADAUSDT', name: 'Cardano (ADA)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'ADAUSDC', name: 'Cardano (ADA / USDC)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'TRXUSDT', name: 'TRON (TRX)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'TRXUSDC', name: 'TRON (TRX / USDC)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'LTCUSDT', name: 'Litecoin (LTC)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'LTCUSDC', name: 'Litecoin (LTC / USDC)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'ZECUSDT', name: 'Zcash (ZEC)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'ZECUSDC', name: 'Zcash (ZEC / USDC)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'XLMUSDT', name: 'Stellar Lumens (USDT)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'XLMUSDC', name: 'Stellar Lumens (USDC)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'PAXGUSDT', name: 'PAX Gold (პაქსოსის ოქრო)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'LINKUSDT', name: 'Chainlink', exchange: 'Binance', market: 'Spot' },
      { symbol: 'SUIUSDT', name: 'Sui', exchange: 'Binance', market: 'Spot' },
      { symbol: 'NEARUSDT', name: 'NEAR Protocol', exchange: 'Binance', market: 'Spot' },
      { symbol: 'VVVUSDT', name: 'Venice.ai (VVV)', exchange: 'Bybit', market: 'Spot' },
      { symbol: 'DIEMUSDT', name: 'Venice.ai (DIEM)', exchange: 'DEX', market: 'Spot' },
      { symbol: 'ATOMUSDT', name: 'Cosmos Hub (ATOM)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'DOTUSDT', name: 'Polkadot (DOT)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'DOTUSDC', name: 'Polkadot (DOT / USDC)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'NIGHTUSDT', name: 'Midnight Token (NIGHT)', exchange: 'Binance', market: 'Spot' },
      { symbol: 'TONUSDT', name: 'Toncoin', exchange: 'Binance', market: 'Spot' },
      { symbol: 'SHIBUSDT', name: 'Shiba Inu', exchange: 'Binance', market: 'Spot' },
      { symbol: 'RENDERUSDT', name: 'Render', exchange: 'Binance', market: 'Spot' },
      { symbol: 'FETUSDT', name: 'Artificial Superintelligence', exchange: 'Binance', market: 'Spot' },
      { symbol: 'KASUSDT', name: 'Kaspa', exchange: 'Bybit', market: 'Spot' },
      { symbol: 'TAOUSDT', name: 'Bittensor', exchange: 'Binance', market: 'Spot' },
      { symbol: 'POPCATUSDT', name: 'Popcat', exchange: 'Binance', market: 'Futures' }
    ];

    if (!q) return popularList;

    const matched = popularList.filter((item) =>
      item.symbol.includes(q) || item.name.toUpperCase().includes(rawQ) || item.name.toUpperCase().includes(q)
    );

    if (q.length >= 2 && !matched.some((m) => m.symbol === q)) {
      const targetSym = (q.endsWith('USDT') || q.endsWith('USDC') || q.endsWith('FDUSD') || q.endsWith('BTC'))
        ? q
        : `${q}USDT`;
      matched.push({
        symbol: targetSym,
        name: `${targetSym} (Binance Spot)`,
        exchange: 'Binance',
        market: 'Spot'
      });
    }

    return matched;
  }
}

window.dataFeedManager = new DataFeedManager();
