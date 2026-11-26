import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');

function createMockContext(extra = {}) {
  const localStore = new Map();
  class MockWebSocket {
    static OPEN = 1;
    static CONNECTING = 0;
    static CLOSING = 2;
    static CLOSED = 3;
    constructor(url) {
      this.url = url;
      this.readyState = MockWebSocket.OPEN;
      this.sent = [];
      this.closed = false;
      MockWebSocket.instances.push(this);
    }
    send(msg) { this.sent.push(msg); }
    close() { this.closed = true; this.readyState = MockWebSocket.CLOSED; }
  }
  MockWebSocket.instances = [];

  const ctx = {
    console,
    Math,
    Date,
    JSON,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Set,
    Map,
    Error,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    encodeURIComponent,
    decodeURIComponent,
    URLSearchParams,
    AbortController,
    WebSocket: MockWebSocket,
    localStorage: {
      getItem: (k) => (localStore.has(k) ? localStore.get(k) : null),
      setItem: (k, v) => localStore.set(k, String(v)),
      removeItem: (k) => localStore.delete(k),
      get length() { return localStore.size; },
      key: (i) => Array.from(localStore.keys())[i] ?? null
    },
    BroadcastChannel: class {
      constructor() {}
      postMessage() {}
      close() {}
    },
    ...extra
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  return ctx;
}

function loadScript(ctx, relPath) {
  const code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  vm.runInContext(code, ctx, { filename: relPath });
}

test('Suite A: StorageManager null safety, localStorage fallback, and default presets', async () => {
  const ctx = createMockContext();
  loadScript(ctx, 'js/storage.js');

  const sm = ctx.storageManager;
  await sm.initPromise;

  const ok = await sm.set('settings', 'nullTest', null);
  assert.equal(ok, true);
  assert.equal(await sm.get('settings', 'nullTest'), null);

  ctx.localStorage.setItem('settings_onlyLocal', JSON.stringify({ hello: 'world' }));
  assert.deepEqual(await sm.get('settings', 'onlyLocal'), { hello: 'world' });

  const defaults = sm.getDefaultWorkspaces();
  const expected8 = ['1d', '3d', '5d', '1w', '2w', '1M', '3M', '1Y'];
  assert.equal(defaults[0].id, 'btc-big-tf');
  assert.equal(defaults[0].layout, '2x4');
  assert.deepEqual(Array.from(defaults[0].charts.slice(0, 8).map((c) => c.interval)), expected8);
  assert.deepEqual(Array.from(defaults[1].charts.slice(0, 8).map((c) => c.interval)), expected8);
  assert.deepEqual(Array.from(defaults[2].charts.slice(0, 8).map((c) => c.interval)), expected8);
});

test('Suite B: DataFeedManager symbol normalization, Gate.io/Bybit fixes, and WS lifecycle', async () => {
  const fetchCalls = [];
  const ctx = createMockContext({
    fetch: async (url) => {
      fetchCalls.push(url);
      return {
        ok: true,
        status: 200,
        json: async () => ({ retCode: 0, result: { list: [] } })
      };
    }
  });
  loadScript(ctx, 'js/data-feed.js');

  const DFM = vm.runInContext('DataFeedManager', ctx);
  const df = ctx.dataFeedManager;

  assert.equal(df.normalizeSymbol('btc/usdt'), 'BTCUSDT');
  assert.equal(df.normalizeSymbol('BTC_USDT'), 'BTC_USDT');
  assert.equal(DFM.getBucketTime(1700000017, '10s'), 1700000010);
  assert.equal(DFM.intervalToSeconds('10s'), 10);
  assert.equal(DFM.intervalToSeconds('12M'), 365 * 86400);
  assert.equal(DFM.formatGateioPair('BTCUSDT'), 'BTC_USDT');
  assert.equal(DFM.formatGateioPair('ETHUSDT'), 'ETH_USDT');
  assert.equal(DFM.formatGateioPair('BTC_USDT'), 'BTC_USDT');

  // Gate.io WS reverse interval mapping & no BTCUSD cross-contamination for ETH_USDT
  const ethTicks = [];
  const btcUsdTicks = [];
  const unsubEth = df.subscribeKlines('gateio', 'spot', 'ETH_USDT', '1s', (c) => ethTicks.push(c));
  const unsubBtcUsd = df.subscribeKlines('gateio', 'spot', 'BTCUSD', '1s', (c) => btcUsdTicks.push(c));

  df.handleSocketMessage('gateio', 'spot', JSON.stringify({
    channel: 'spot.candlesticks',
    event: 'update',
    result: { n: '10s_ETH_USDT', t: '1700000010', o: '2000', h: '2010', l: '1990', c: '2005', a: '12', w: false }
  }));
  assert.equal(ethTicks.length, 1);
  assert.equal(btcUsdTicks.length, 0);

  // Unsubscribing last subscriber closes socket and clears timers
  unsubEth();
  assert.equal(df.sockets.has('gateio_spot'), true);
  unsubBtcUsd();
  assert.equal(df.sockets.has('gateio_spot'), false);

  // Slash-formatted symbol matches Binance WS message
  const slashTicks = [];
  const unsubSlash = df.subscribeKlines('binance', 'spot', 'BTC/USDT', '1m', (c) => slashTicks.push(c));
  df.handleSocketMessage('binance', 'spot', JSON.stringify({
    e: 'kline',
    s: 'BTCUSDT',
    k: { i: '1m', t: 1700000040000, o: '50000', h: '50100', l: '49900', c: '50050', v: '10', x: false }
  }));
  assert.equal(slashTicks.length, 1);

  // Stale ws.onclose does NOT kill newer socket's timers
  const oldWs = df.sockets.get('binance_spot');
  const fakeNewWs = new ctx.WebSocket('wss://stream.binance.com:9443/ws');
  df.sockets.set('binance_spot', fakeNewWs);
  oldWs.onclose();
  assert.equal(df.sockets.get('binance_spot'), fakeNewWs);
  unsubSlash();

  // Bybit limit=1000 and category=linear for futures
  await df.fetchHistoricalKlines('bybit', 'futures', 'BTCUSDT', '1h', 1000);
  const bybitUrl = fetchCalls.find((u) => u.includes('api.bybit.com'));
  assert.ok(bybitUrl && bybitUrl.includes('category=linear') && bybitUrl.includes('limit=1000'), bybitUrl);
});

test('Suite C: IndicatorsEngine & VolumeProfileEngine math, NaN resilience, and TPO NPOC', () => {
  const ctx = createMockContext();
  loadScript(ctx, 'js/indicators.js');
  const IE = ctx.IndicatorsEngine;
  const VPE = ctx.VolumeProfileEngine;

  const baseCandles = Array.from({ length: 100 }, (_, i) => {
    const t = 1700000000 + i * 86400;
    const p = 100 + Math.sin(i / 4) * 10 + i * 0.2;
    return { time: t, open: p - 0.5, high: p + 1.5, low: p - 1.5, close: p, volume: 1000 + i * 10 };
  });

  // 1. RSI with 5 leading NaNs matches clean slice
  const leadingNaNs = Array.from({ length: 5 }, (_, i) => ({
    time: 1699000000 + i * 86400, open: NaN, high: NaN, low: NaN, close: NaN, volume: 0
  }));
  const rsiWithNaNs = IE.calculateRSI([...leadingNaNs, ...baseCandles.slice(0, 35)], 14);
  const rsiClean = IE.calculateRSI(baseCandles.slice(0, 35), 14);
  assert.equal(rsiWithNaNs.length, rsiClean.length);
  for (let i = 0; i < rsiClean.length; i++) {
    assert.ok(Number.isFinite(rsiWithNaNs[i].value));
    assert.ok(Math.abs(rsiWithNaNs[i].value - rsiClean[i].value) < 1e-6);
  }

  // 2. Gaussian Channel 1..4 poles + mid-series NaN resilience
  const g1 = IE.calculateGaussianChannel(baseCandles, 20, 1, 1.414);
  const g4 = IE.calculateGaussianChannel(baseCandles, 20, 4, 1.414);
  assert.notEqual(g1.middle[50].value, g4.middle[50].value);
  for (const poles of [1, 2, 3, 4]) {
    const corrupted = baseCandles.map((c, idx) => (idx === 40 ? { ...c, high: NaN, low: NaN, close: NaN } : c));
    const res = IE.calculateGaussianChannel(corrupted, 20, poles, 1.414);
    assert.equal(res.middle.length, corrupted.length);
    assert.ok(res.middle.every((pt) => Number.isFinite(pt.value)));
  }

  // 3. CCI defaults to hlc3 and respects explicit source='open'
  const cciDefault = IE.calculateCCI(baseCandles, 20);
  const cciHlc3 = IE.calculateCCI(baseCandles, 20, 'hlc3');
  const cciOpen = IE.calculateCCI(baseCandles, 20, 'open');
  assert.equal(cciDefault[10].value, cciHlc3[10].value);
  assert.notEqual(cciDefault[10].value, cciOpen[10].value);

  // 4. DMI emits seed bar and finite ADX in [0, 100]
  const dmi = IE.calculateDMI(baseCandles, 14, 14);
  assert.equal(dmi.length, baseCandles.length - 14);
  assert.ok(dmi.every((x) => Number.isFinite(x.adx) && x.adx >= 0 && x.adx <= 100));

  // 5. PiCycle < 350 bars graceful degradation + close=0 safety
  const pc100 = IE.calculateBtcConfluencePiCycle(baseCandles);
  assert.ok(pc100.combined.length > 0);
  assert.ok(pc100.combined.every((x) => Number.isFinite(x.value)));
  const zeroClose = baseCandles.map((c, idx) => (idx === 60 ? { ...c, close: 0 } : c));
  const pcZero = IE.calculateBtcConfluencePiCycle(zeroClose);
  assert.ok(pcZero.combined.every((x) => Number.isFinite(x.value)));

  // 6. VPVR NaN candle does not corrupt profile
  const vpBad = VPE.computeProfileFromCandles([
    ...baseCandles.slice(0, 20),
    { time: 1705000000, open: 100, high: NaN, low: 99, close: 100, volume: 999999 }
  ]);
  assert.ok(vpBad && Number.isFinite(vpBad.poc.price) && Number.isFinite(vpBad.vah.price) && Number.isFinite(vpBad.val.price));

  // 7. TPO IB respects elapsedSec < 3600 and O(S) NPOC matches brute-force oracle
  const multiDay = [];
  const startDay = 1700006400; // 00:00 UTC aligned
  for (let d = 0; d < 10; d++) {
    const dayBase = startDay + d * 86400;
    const basePrice = 100 + (d % 3 === 0 ? 30 : d * 2);
    for (let m = 0; m < 12; m++) {
      const t = dayBase + m * 1800;
      const p = basePrice + Math.sin(m) * 3;
      multiDay.push({ time: t, open: p, high: p + 1.2, low: p - 1.2, close: p + 0.3, volume: 100 });
    }
  }
  const tpo = VPE.calculateTPO(multiDay, { bracketMinutes: 15, rowCount: 30 });
  assert.equal(tpo.length, 10);
  // Brute-force oracle check
  for (let i = 0; i < tpo.length; i++) {
    const poc = tpo[i].poc.price;
    let expectedNaked = true;
    for (let j = i + 1; j < tpo.length; j++) {
      const dayCandles = multiDay.filter((c) => c.time >= tpo[j].sessionStart && c.time < tpo[j].sessionEnd);
      if (dayCandles.some((c) => poc >= c.low && poc <= c.high)) {
        expectedNaked = false;
        break;
      }
    }
    assert.equal(tpo[i].isNakedPOC, expectedNaked);
  }
});
