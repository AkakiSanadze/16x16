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

test('Suite D: PineEngine transpiler, runtime, default templates, and Worker sandbox', async () => {
  const ctx = createMockContext();
  loadScript(ctx, 'js/storage.js');
  loadScript(ctx, 'js/indicators.js');
  loadScript(ctx, 'js/pine-engine.js');

  const pe = ctx.pineEngine;
  const PR = ctx.PineRuntime;
  const IE = ctx.IndicatorsEngine;

  const candles = Array.from({ length: 120 }, (_, i) => {
    const p = 100 + Math.sin(i / 5) * 12 + i * 0.1;
    return { time: 1700000000 + i * 3600, open: p - 0.5, high: p + 1.5, low: p - 1.5, close: p, volume: 500 + i };
  });

  // 1. All 5 default Pine templates compile & execute cleanly in strict sandbox
  const templates = ctx.storageManager.getDefaultPineScripts();
  assert.equal(templates.length, 5);
  for (const tpl of templates) {
    const compiled = pe.compile(tpl.code);
    assert.equal(compiled.success, true, `${tpl.name}: ${compiled.error}`);
    const fn = new Function('candles', 'PineRuntime', '"use strict";\n' + compiled.jsCode);
    const raw = fn(candles, PR);
    assert.ok(Array.isArray(raw.plots) && raw.plots.length > 0, `${tpl.name} plots`);
  }

  // 2. Transpiler edge cases: time, nz(series), not boolSeries, >= inside plot, // comments, string protection, destructuring, unary +
  const edgeScript = `//@version=5
indicator("Edge (Test)", overlay=false)
tSeries = time
s1 = nz(ta.sma(close, 5), 0)
cond = close > open
neg = not cond
[m, s, h] = ta.macd(close - open, 12, 26, 9)
m := m * 2
posClose = +close
labelText = "EMA[20] and My sma(20)"
plot(50, title=labelText, color=close >= open ? color.green : color.red) // trailing comment
plot(s1, title="SMA")
plotshape(ta.crossover(50, ta.rsi(close, 14)), title="Cross", style=shape.cross)
`;
  const edgeCompiled = pe.compile(edgeScript);
  assert.equal(edgeCompiled.success, true, edgeCompiled.error);
  assert.equal(edgeCompiled.title, 'Edge (Test)');
  assert.ok(!edgeCompiled.jsCode.includes('PineRuntime._ref(EMA, 20)'));
  assert.ok(!edgeCompiled.jsCode.includes('My PineRuntime.sma(20)'));

  const edgeFn = new Function('candles', 'PineRuntime', '"use strict";\n' + edgeCompiled.jsCode);
  const edgeRes = edgeFn(candles, PR);
  assert.equal(edgeRes.plots[0].series, 50);
  assert.equal(edgeRes.plots[0].title, 'EMA[20] and My sma(20)');
  assert.ok(Array.isArray(edgeRes.plots[1].series) && edgeRes.plots[1].series.length === candles.length);
  assert.ok(edgeRes.plots[1].series.every((v) => Number.isFinite(v)));

  // 3. PineRuntime.dmi ADX parity with IndicatorsEngine.calculateDMI
  const [, , pineAdx] = PR.dmi(candles, 14, 14);
  const ieDmi = IE.calculateDMI(candles, 14, 14);
  assert.ok(Math.abs(pineAdx[pineAdx.length - 1] - ieDmi[ieDmi.length - 1].adx) < 1e-9);

  // 4. PineRuntime.highest/lowest on all-NaN window return NaN
  const nanWin = [NaN, NaN, NaN, NaN, NaN];
  assert.ok(Number.isNaN(PR.highest(nanWin, 3)[4]));
  assert.ok(Number.isNaN(PR.lowest(nanWin, 3)[4]));

  // 5. Web Worker Sandbox execution + isolation + timeout via mocked Worker
  let workerInstance = null;
  class MockWorker {
    constructor(url) {
      this.url = url;
      this.terminated = false;
      workerInstance = this;
      const src = MockWorker.blobs.get(url);
      this.wCtx = {
        self: null,
        postMessage: (msg) => {
          if (!this.terminated && this.onmessage) this.onmessage({ data: msg });
        },
        console, Math, Date, Array, Object, String, Number, Boolean, Map, Set, Error, parseInt, parseFloat, isNaN, isFinite
      };
      this.wCtx.self = this.wCtx;
      vm.createContext(this.wCtx);
      vm.runInContext(src, this.wCtx);
    }
    postMessage(data) {
      if (this.terminated) return;
      this.wCtx.self.onmessage({ data });
    }
    terminate() {
      this.terminated = true;
    }
  }
  MockWorker.blobs = new Map();
  let blobSeq = 0;
  const workerCtx = createMockContext({
    Worker: MockWorker,
    Blob: class { constructor(parts) { this.text = parts.join(''); } },
    URL: {
      createObjectURL: (blob) => {
        const u = `blob:mock-${++blobSeq}`;
        MockWorker.blobs.set(u, blob.text);
        return u;
      }
    }
  });
  loadScript(workerCtx, 'js/pine-engine.js');
  const wpe = workerCtx.pineEngine;

  // Normal execution succeeds & formats scalar plot(50) and shape.cross
  const cOk = wpe.compile('indicator("W", overlay=false)\nplot(50, "Const")\nplotshape(close > open, style=shape.cross)');
  const execOk = await wpe.execute(cOk, candles);
  assert.ok(execOk && execOk.plots[0].data.length === candles.length);
  assert.equal(execOk.plots[0].data[0].value, 50);
  assert.ok(execOk.markers.some((m) => m.shape === 'circle'));

  // Sandbox blocks document / localStorage access
  const cEvil = wpe.compile('indicator("Evil")\nx = document.cookie\nplot(close)');
  const execEvil = await wpe.execute(cEvil, candles);
  assert.equal(execEvil, null);

  // Timeout terminates hung worker cleanly
  const cSlow = wpe.compile('indicator("Hang")\nplot(close)');
  // Override onmessage briefly to simulate hang without locking node event loop
  wpe._ensureWorker();
  workerInstance.postMessage = () => {};
  const execTimeout = await wpe.execute(cSlow, candles, 50);
  assert.equal(execTimeout, null);
  assert.equal(workerInstance.terminated, true);
});

test('Suite E (DrawingEngine): hexToRgba, createAlertFromSelected TDZ safety, and channel parallel offset', () => {
  const ctx = createMockContext({
    document: {
      body: { appendChild: () => {} },
      addEventListener: () => {},
      querySelectorAll: () => [],
      getElementById: () => null,
      createElement: () => ({
        style: {},
        classList: { add() {}, remove() {}, toggle() {} },
        addEventListener() {},
        querySelector: () => ({ addEventListener() {}, style: {}, textContent: '' })
      })
    },
    addEventListener: () => {},
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    showToast: () => {}
  });
  loadScript(ctx, 'js/drawing-engine.js');
  const de = ctx.drawingEngine;

  // 1. hexToRgba guards null/undefined/invalid strings
  assert.equal(de.hexToRgba(null, 0.5), 'rgba(0, 229, 255, 0.5)');
  assert.equal(de.hexToRgba(undefined, 0.25), 'rgba(0, 229, 255, 0.25)');
  assert.equal(de.hexToRgba('#f00', 0.5), 'rgba(255, 0, 0, 0.5)');

  // 2. createAlertFromSelected never throws TDZ ReferenceError when alertsManager is missing
  de.drawings.set('BTCUSDT', [{
    id: 'd_h1',
    type: 'horizontal',
    symbol: 'BTCUSDT',
    points: [{ time: 1700000000, price: 65000 }]
  }]);
  de.selectedDrawingId = 'd_h1';
  assert.doesNotThrow(() => de.createAlertFromSelected());

  // 3. Channel parallel handles update channelOffsetPrice accurately relative to p1/p2/mid
  const ch = {
    id: 'd_ch1',
    type: 'channel',
    symbol: 'BTCUSDT',
    points: [
      { time: 100, price: 100 },
      { time: 200, price: 120 }
    ],
    channelOffsetPrice: -30
  };
  de.drawings.set('BTCUSDT', [ch]);
  de.selectedDrawingId = 'd_ch1';
  const mockWrapper = {
    id: 0,
    config: { symbol: 'BTCUSDT', interval: '1d' },
    candles: [{ time: 100, close: 100 }, { time: 200, close: 120 }],
    chart: { timeScale: () => ({ timeToCoordinate: (t) => t, coordinateToTime: (x) => x }) },
    mainSeries: { priceToCoordinate: (p) => 300 - p, coordinateToPrice: (y) => 300 - y },
    _drawingCanvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 500, height: 300 }) }
  };

  // Dragging parallel p2 handle (at y = 300 - (120 - 30) = 210) to price 135 -> offsetPrice = 135 - 120 = 15
  const hitP2 = de.hitTestHandles(mockWrapper, 200, 300 - (120 - 30));
  assert.equal(hitP2?.handleType, 'channel_parallel_p2');
  de.dragHandle = { ...hitP2, startCoord: { x: 200, y: 210, time: 200, price: 90 }, _historyPushed: false };
  de.onPointerMove(mockWrapper, { clientX: 200, clientY: 300 - 135 });
  assert.equal(ch.channelOffsetPrice, 15);

  // Dragging parallel p1 handle (now at y = 300 - (100 + 15) = 185) to price 112 -> offsetPrice = 112 - 100 = 12
  const hitP1 = de.hitTestHandles(mockWrapper, 100, 300 - (100 + 15));
  assert.equal(hitP1?.handleType, 'channel_parallel_p1');
  de.dragHandle = { ...hitP1, startCoord: { x: 100, y: 185, time: 100, price: 115 }, _historyPushed: false };
  de.onPointerMove(mockWrapper, { clientX: 100, clientY: 300 - 112 });
  assert.equal(ch.channelOffsetPrice, 12);
});

test('Suite E (ConfluenceRadar & AlertsManager): visible-only scan, recency window, price fmt & alert validation', () => {
  // 1. AlertsManager validation
  const alertCtx = createMockContext({ Notification: { permission: 'default' } });
  loadScript(alertCtx, 'js/alerts.js');
  const am = alertCtx.alertsManager;
  assert.equal(am.addAlert(0, 'BTCUSDT', 'not-a-number', 50000), null);
  assert.equal(am.addAlert(0, 'BTCUSDT', -50, 50000), null);
  assert.equal(am.addAlert(0, 'BTCUSDT', 0, 50000), null);
  assert.equal(am.alerts.length, 0);
  const okAlert = am.addAlert(0, 'btcusdt', '55000', 50000);
  assert.ok(okAlert && okAlert.symbol === 'BTCUSDT' && okAlert.price === 55000);
  assert.equal(am.alerts.length, 1);

  // 2. ConfluenceRadar visible-only scanning & recency window
  const radarCtx = createMockContext({
    document: { getElementById: () => null },
    showToast: () => {},
    DataFeedManager: { intervalToSeconds: (iv) => (iv === '1d' ? 86400 : 3600) },
    IndicatorsEngine: {
      calculateRSI: (c) => c.map((x) => ({ time: x.time, value: 65 })),
      calculateGaussianChannel: (c) => ({ middle: c.map((x) => ({ time: x.time, value: 0.05 })) }),
      calculateMACD: (c) => ({ hist: c.map((x) => ({ time: x.time, value: 1 })), macd: c.map((x) => ({ time: x.time, value: 2 })), signal: c.map((x) => ({ time: x.time, value: 1 })) }),
      calculateBollingerBands: (c) => ({ middle: c.map((x) => ({ time: x.time, value: 0.05 })) }),
      calculateStochRSI: (c) => ({ k: c.map((x) => ({ time: x.time, value: 70 })), d: c.map((x) => ({ time: x.time, value: 60 })) }),
      calculateFractalHarmonic: () => ({ histData: [{ value: 1.3 }], ma: [{ value: 1.4 }] }),
      calculateAdaptiveEFV: (c) => ({
        composite: [{ time: c[c.length - 1].time, value: 35 }],
        signals: [{ time: c[0].time, type: 'STRONG_BUY' }] // very old bullish signal outside recency window
      }),
      calculateBtcConfluencePiCycle: (c) => ({
        combined: [{ time: c[c.length - 1].time, value: 25 }],
        signals: [{ time: c[0].time, type: 'LONG' }]
      })
    }
  });
  loadScript(radarCtx, 'js/confluence-radar.js');
  const cr = radarCtx.confluenceRadar;

  // Generate 35 synthetic sub-$1 candles (close ~0.12345)
  const candles = [];
  for (let i = 0; i < 35; i++) {
    candles.push({ time: 1700000000 + i * 86400, open: 0.12, high: 0.13, low: 0.11, close: 0.12345, volume: 100 });
  }
  const chartsMap = new Map();
  for (let i = 0; i < 16; i++) {
    chartsMap.set(i, { id: i, config: { symbol: 'DOGEUSDT', interval: '1d' }, candles });
  }
  const limits = { '1x1': 1, '2x2': 4, '2x4': 8, '3x3': 9, '4x4': 16 };
  radarCtx.chartManager = {
    activeLayout: '2x4',
    charts: chartsMap,
    isChartVisible: (id) => id < limits[radarCtx.chartManager.activeLayout]
  };

  // Layout totals: 8 for 2x4, 4 for 2x2, 9 for 3x3, 16 for 4x4
  for (const [layout, expectedTotal] of [['2x4', 8], ['2x2', 4], ['3x3', 9], ['4x4', 16]]) {
    radarCtx.chartManager.activeLayout = layout;
    const report = cr.scanAllCharts();
    assert.equal(report.total, expectedTotal, `Expected ${expectedTotal} for ${layout}`);
  }

  // Sub-$1 price formatting (e.g. BB / Gaussian must NOT format as $0)
  cr.targetIndicator = 'bb';
  const bbEval = cr.evaluateChartState(chartsMap.get(0));
  assert.ok(!bbEval.reason.includes('$0)') && bbEval.reason.includes('$0.12345'), `Unexpected price formatting: ${bbEval.reason}`);

  // Recency window ignores months-old adptefv & picycle signals and falls back to < 50 bearish
  cr.targetIndicator = 'adptefv';
  const efvEval = cr.evaluateChartState(chartsMap.get(0));
  assert.equal(efvEval.state, 'bearish');

  cr.targetIndicator = 'picycle';
  const piEval = cr.evaluateChartState(chartsMap.get(0));
  assert.equal(piEval.state, 'bearish');
});
