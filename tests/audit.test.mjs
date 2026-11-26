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
