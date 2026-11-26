/**
 * Technical Indicators Mathematics Engine.
 * Supports Bollinger Bands, RSI, MACD, EMA, SMA, ATR, Volume, and Heikin-Ashi.
 */
class IndicatorsEngine {
  /**
   * Numeric series with non-finite values forward-filled.
   *
   * A single NaN close used to poison the running accumulator of SMA/EMA/ATR/RSI
   * for the rest of the chart (every later point became NaN). Forward-filling the
   * bad value keeps the line continuous instead of silently blanking it out, and
   * leaves leading NaNs intact so warm-up is still honest.
   */
  static finiteSeries(data, source = 'close') {
    const out = new Array(data.length);
    let last = NaN;
    for (let i = 0; i < data.length; i++) {
      const raw = typeof data[i] === 'number' ? data[i] : data[i][source];
      const val = typeof raw === 'number' && Number.isFinite(raw) ? raw : last;
      out[i] = Number.isFinite(val) ? val : NaN;
      if (Number.isFinite(val)) last = val;
    }
    return out;
  }

  /**
   * Simple Moving Average (SMA)
   */
  static calculateSMA(data, period = 20, source = 'close') {
    const results = [];
    if (!data || data.length < period) return results;

    const vals = this.finiteSeries(data, source);
    let sum = 0;
    let filled = 0;
    for (let i = 0; i < data.length; i++) {
      const val = vals[i];
      if (!Number.isFinite(val)) {
        sum = 0;
        filled = 0;
        continue;
      }
      sum += val;
      filled++;
      if (filled > period) {
        sum -= vals[i - period];
        filled = period;
      }
      if (filled >= period) {
        results.push({ time: data[i].time, value: sum / period });
      }
    }
    return results;
  }

  /**
   * Exponential Moving Average (EMA)
   */
  static calculateEMA(data, period = 20, source = 'close') {
    const results = [];
    if (!data || data.length < period) return results;

    const k = 2 / (period + 1);
    const vals = this.finiteSeries(data, source);
    const firstValid = vals.findIndex((v) => Number.isFinite(v));
    if (firstValid === -1 || vals.length - firstValid < period) return results;

    let sum = 0;
    for (let i = firstValid; i < firstValid + period; i++) {
      sum += vals[i];
    }

    let ema = sum / period;
    results.push({ time: data[firstValid + period - 1].time, value: ema });

    for (let i = firstValid + period; i < data.length; i++) {
      ema = vals[i] * k + ema * (1 - k);
      results.push({
        time: data[i].time,
        value: ema
      });
    }

    return results;
  }

  /**
   * Bollinger Bands (SMA Middle, Upper, Lower)
   */
  static calculateBollingerBands(data, period = 20, mult = 2.0, source = 'close') {
    const upper = [];
    const middle = [];
    const lower = [];

    if (!data || data.length < period) {
      return { upper, middle, lower };
    }

    const vals = this.finiteSeries(data, source);
    let sum = 0;
    let filled = 0;

    for (let i = 0; i < data.length; i++) {
      const val = vals[i];
      if (!Number.isFinite(val)) {
        sum = 0;
        filled = 0;
        continue;
      }
      sum += val;
      filled++;
      if (filled > period) {
        sum -= vals[i - period];
        filled = period;
      }
      if (filled >= period) {
        const ma = sum / period;
        let varianceSum = 0;
        for (let j = 0; j < period; j++) {
          const diff = vals[i - j] - ma;
          varianceSum += diff * diff;
        }
        const stdev = Math.sqrt(varianceSum / period);
        const time = data[i].time;
        upper.push({ time, value: ma + mult * stdev });
        middle.push({ time, value: ma });
        lower.push({ time, value: ma - mult * stdev });
      }
    }

    return { upper, middle, lower };
  }

  /**
   * Relative Strength Index (RSI - Wilder's RMA)
   */
  static calculateRSI(data, period = 14, source = 'close') {
    const results = [];
    if (!data || data.length < period + 1) return results;

    const vals = this.finiteSeries(data, source);
    // No movement at all is a neutral market (50), not an overbought extreme (100):
    // the app itself generates flat gap-filler bars.
    const rsiFrom = (gain, loss) => {
      if (gain === 0 && loss === 0) return 50;
      if (loss === 0) return 100;
      if (gain === 0) return 0;
      return 100 - 100 / (1 + gain / loss);
    };

    let firstValid = -1;
    for (let i = 1; i < vals.length; i++) {
      if (Number.isFinite(vals[i]) && Number.isFinite(vals[i - 1])) {
        firstValid = i;
        break;
      }
    }
    if (firstValid === -1 || vals.length - firstValid < period) return results;

    let avgGain = 0;
    let avgLoss = 0;
    const seedEnd = firstValid + period - 1;

    for (let i = firstValid; i <= seedEnd; i++) {
      const change = vals[i] - vals[i - 1];
      if (change > 0) avgGain += change;
      else avgLoss += Math.abs(change);
    }

    avgGain /= period;
    avgLoss /= period;

    results.push({ time: data[seedEnd].time, value: rsiFrom(avgGain, avgLoss) });

    for (let i = seedEnd + 1; i < data.length; i++) {
      const change = vals[i] - vals[i - 1];
      if (Number.isFinite(change)) {
        const gain = change > 0 ? change : 0;
        const loss = change < 0 ? Math.abs(change) : 0;
        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;
      }
      results.push({ time: data[i].time, value: rsiFrom(avgGain, avgLoss) });
    }

    return results;
  }

  /**
   * MACD (Moving Average Convergence Divergence)
   */
  static calculateMACD(data, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9, source = 'close') {
    const macdLine = [];
    const signalLine = [];
    const histogram = [];

    // macdSeries has (len - slowPeriod + 1) points, so the signal needs
    // slowPeriod + signalPeriod - 1 bars in total (34 for 12/26/9), not 35.
    if (!data || data.length < slowPeriod + signalPeriod - 1) {
      return { macd: macdLine, signal: signalLine, hist: histogram };
    }

    const fastEma = this.calculateEMA(data, fastPeriod, source);
    const slowEma = this.calculateEMA(data, slowPeriod, source);

    const fastMap = new Map();
    fastEma.forEach((d) => fastMap.set(d.time, d.value));

    // Calculate MACD = Fast - Slow
    const macdSeries = [];
    slowEma.forEach((slowItem) => {
      const fastVal = fastMap.get(slowItem.time);
      if (fastVal !== undefined) {
        const val = fastVal - slowItem.value;
        macdSeries.push({ time: slowItem.time, value: val });
        macdLine.push({ time: slowItem.time, value: val });
      }
    });

    // Calculate Signal = EMA of MACD
    const sigEma = this.calculateEMA(macdSeries, signalPeriod, 'value');
    const sigMap = new Map();
    sigEma.forEach((s) => {
      sigMap.set(s.time, s.value);
      signalLine.push({ time: s.time, value: s.value });
    });

    // Calculate Histogram = MACD - Signal (TradingView 4-color gradient)
    macdSeries.forEach((m, idx) => {
      const sVal = sigMap.get(m.time);
      if (sVal !== undefined) {
        const histVal = m.value - sVal;
        const prevHistVal = idx > 0 && macdSeries[idx - 1] && sigMap.has(macdSeries[idx - 1].time)
          ? macdSeries[idx - 1].value - sigMap.get(macdSeries[idx - 1].time)
          : histVal;

        let barColor;
        if (histVal >= 0) {
          barColor = histVal >= prevHistVal ? '#26a69a' : 'rgba(38, 166, 154, 0.45)';
        } else {
          barColor = histVal <= prevHistVal ? '#ef5350' : 'rgba(239, 83, 80, 0.45)';
        }

        histogram.push({
          time: m.time,
          value: histVal,
          color: barColor
        });
      }
    });

    return { macd: macdLine, signal: signalLine, hist: histogram };
  }

  /**
   * Average True Range (ATR)
   */
  static calculateATR(data, period = 14) {
    const results = [];
    if (!data || data.length < period + 1) return results;

    const trValues = [];
    let lastTr = null;
    for (let i = 1; i < data.length; i++) {
      const curr = data[i];
      const prev = data[i - 1];
      const tr = Math.max(
        curr.high - curr.low,
        Math.abs(curr.high - prev.close),
        Math.abs(curr.low - prev.close)
      );
      // One broken candle used to make every following ATR value NaN.
      const value = Number.isFinite(tr) ? tr : lastTr;
      if (!Number.isFinite(value)) continue;
      lastTr = value;
      trValues.push({ time: curr.time, value });
    }
    if (trValues.length < period) return results;

    let sum = 0;
    for (let i = 0; i < period; i++) {
      sum += trValues[i].value;
    }
    let atr = sum / period;
    results.push({ time: trValues[period - 1].time, value: atr });

    for (let i = period; i < trValues.length; i++) {
      atr = (atr * (period - 1) + trValues[i].value) / period;
      results.push({ time: trValues[i].time, value: atr });
    }

    return results;
  }

  /**
   * Convert Standard Candlesticks to Heikin-Ashi
   */
  static convertToHeikinAshi(candles) {
    if (!candles || candles.length === 0) return [];

    const haCandles = [];
    let prevHaOpen = candles[0].open;
    let prevHaClose = candles[0].close;

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const haClose = (c.open + c.high + c.low + c.close) / 4;
      const haOpen = i === 0 ? (c.open + c.close) / 2 : (prevHaOpen + prevHaClose) / 2;
      const haHigh = Math.max(c.high, haOpen, haClose);
      const haLow = Math.min(c.low, haOpen, haClose);

      haCandles.push({
        time: c.time,
        open: haOpen,
        high: haHigh,
        low: haLow,
        close: haClose,
        volume: c.volume,
        color: haClose >= haOpen ? '#089981' : '#f23645'
      });

      prevHaOpen = haOpen;
      prevHaClose = haClose;
    }

    return haCandles;
  }

  /**
   * Stochastic RSI (%K and %D)
   * Formula:
   * StochRSI = (RSI - lowest(RSI, stochPeriod)) / (highest(RSI, stochPeriod) - lowest(RSI, stochPeriod)) * 100
   * %K = SMA(StochRSI, smoothK)
   * %D = SMA(%K, smoothD)
   */
  static calculateStochRSI(data, rsiPeriod = 14, stochPeriod = 14, smoothK = 3, smoothD = 3) {
    const rsiList = this.calculateRSI(data, rsiPeriod, 'close');
    if (!rsiList || rsiList.length < stochPeriod) {
      return { k: [], d: [] };
    }

    const rawStoch = [];
    for (let i = stochPeriod - 1; i < rsiList.length; i++) {
      let minR = rsiList[i].value;
      let maxR = rsiList[i].value;
      for (let j = 0; j < stochPeriod; j++) {
        const val = rsiList[i - j].value;
        if (val < minR) minR = val;
        if (val > maxR) maxR = val;
      }

      const diff = maxR - minR;
      const stochVal = diff === 0 ? 50 : ((rsiList[i].value - minR) / diff) * 100;
      rawStoch.push({ time: rsiList[i].time, value: stochVal });
    }

    // %K = SMA(rawStoch, smoothK)
    const kList = this.calculateSMA(rawStoch, smoothK, 'value').map((pt) => ({
      time: pt.time,
      value: Math.max(0, Math.min(100, pt.value))
    }));

    // %D = SMA(%K, smoothD)
    const dList = this.calculateSMA(kList, smoothD, 'value').map((pt) => ({
      time: pt.time,
      value: Math.max(0, Math.min(100, pt.value))
    }));

    return { k: kList, d: dList };
  }

  /**
   * Gaussian Channel (John Ehlers 1..4-Pole Gaussian Filter with Volatility Bands)
   * Produces an ultra-smooth, low-lag trend filter and dynamic volatility envelope.
   */
  static calculateGaussianChannel(candles, period = 20, poles = 4, mult = 1.414) {
    const upper = [];
    const middle = [];
    const lower = [];

    if (!candles || candles.length < period) {
      return { upper, middle, lower };
    }

    const p = Math.max(1, Math.min(4, Math.round(poles || 4)));
    const w = (2 * Math.PI) / period;
    const beta = (1 - Math.cos(w)) / (Math.pow(2, 1 / p) - 1);
    const alpha = -beta + Math.sqrt(beta * beta + 2 * beta);
    const oma = 1 - alpha; // one minus alpha

    const c0 = Math.pow(alpha, p);
    let a1 = 0, a2 = 0, a3 = 0, a4 = 0;
    if (p === 1) {
      a1 = oma;
    } else if (p === 2) {
      a1 = 2 * oma;
      a2 = -oma * oma;
    } else if (p === 3) {
      a1 = 3 * oma;
      a2 = -3 * oma * oma;
      a3 = Math.pow(oma, 3);
    } else {
      a1 = 4 * oma;
      a2 = -6 * oma * oma;
      a3 = 4 * Math.pow(oma, 3);
      a4 = -Math.pow(oma, 4);
    }

    const filt = new Array(candles.length).fill(0);
    const trFilt = new Array(candles.length).fill(0);
    let lastSrc = NaN;
    let lastTr = NaN;
    let lastPrevClose = NaN;
    let validStart = -1;

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const rawSrc = (c.high + c.low + c.close) / 3;
      const src = Number.isFinite(rawSrc) ? rawSrc : lastSrc;
      const prevC = Number.isFinite(lastPrevClose) ? lastPrevClose : c.open;
      const rawTr = Math.max(c.high - c.low, Math.abs(c.high - prevC), Math.abs(c.low - prevC));
      const tr = Number.isFinite(rawTr) ? rawTr : lastTr;
      if (Number.isFinite(c.close)) lastPrevClose = c.close;

      if (!Number.isFinite(src) || !Number.isFinite(tr)) continue;
      lastSrc = src;
      lastTr = tr;
      if (validStart === -1) validStart = i;

      const validAge = i - validStart;
      if (validAge < p) {
        filt[i] = src;
        trFilt[i] = tr;
      } else {
        filt[i] = c0 * src + a1 * filt[i - 1]
          + (p >= 2 ? a2 * filt[i - 2] : 0)
          + (p >= 3 ? a3 * filt[i - 3] : 0)
          + (p >= 4 ? a4 * filt[i - 4] : 0);
        trFilt[i] = c0 * tr + a1 * trFilt[i - 1]
          + (p >= 2 ? a2 * trFilt[i - 2] : 0)
          + (p >= 3 ? a3 * trFilt[i - 3] : 0)
          + (p >= 4 ? a4 * trFilt[i - 4] : 0);
      }

      const bandWidth = mult * trFilt[i];
      upper.push({ time: c.time, value: filt[i] + bandWidth });
      middle.push({ time: c.time, value: filt[i] });
      lower.push({ time: c.time, value: filt[i] - bandWidth });
    }

    return { upper, middle, lower };
  }

  /**
   * Commodity Channel Index (CCI)
   */
  static calculateCCI(candles, period = 20, source = 'hlc3') {
    const results = [];
    if (!candles || candles.length < period) return results;

    let lastVal = NaN;
    const tpList = candles.map((c) => {
      let raw;
      if (typeof c === 'number') {
        raw = c;
      } else if (source === 'hlc3') {
        raw = (c.high + c.low + c.close) / 3;
      } else if (source === 'hl2') {
        raw = (c.high + c.low) / 2;
      } else if (source === 'ohlc4') {
        raw = (c.open + c.high + c.low + c.close) / 4;
      } else {
        raw = c[source];
      }
      const val = Number.isFinite(raw) ? raw : lastVal;
      if (Number.isFinite(val)) lastVal = val;
      return { time: c.time, val };
    });

    for (let i = period - 1; i < candles.length; i++) {
      let sum = 0;
      let valid = true;
      for (let j = 0; j < period; j++) {
        const v = tpList[i - j].val;
        if (!Number.isFinite(v)) {
          valid = false;
          break;
        }
        sum += v;
      }
      if (!valid) continue;
      const mean = sum / period;

      let devSum = 0;
      for (let j = 0; j < period; j++) {
        devSum += Math.abs(tpList[i - j].val - mean);
      }
      const meanDev = devSum / period;
      const cci = meanDev === 0 ? 0 : (tpList[i].val - mean) / (0.015 * meanDev);
      results.push({ time: candles[i].time, value: cci });
    }
    return results;
  }

  /**
   * Classic Stochastic Oscillator (%K and %D)
   */
  static calculateStochastic(candles, period = 14, smoothK = 3, smoothD = 3) {
    if (!candles || candles.length < period) return { k: [], d: [] };

    const rawK = [];
    for (let i = period - 1; i < candles.length; i++) {
      let highestHigh = -Infinity;
      let lowestLow = Infinity;
      for (let j = 0; j < period; j++) {
        const c = candles[i - j];
        if (c.high > highestHigh) highestHigh = c.high;
        if (c.low < lowestLow) lowestLow = c.low;
      }
      const currentClose = candles[i].close;
      const diff = highestHigh - lowestLow;
      const val = diff === 0 ? 50 : ((currentClose - lowestLow) / diff) * 100;
      rawK.push({ time: candles[i].time, value: Math.max(0, Math.min(100, val)) });
    }

    const kList = this.calculateSMA(rawK, smoothK, 'value').map((pt) => ({
      time: pt.time,
      value: Math.max(0, Math.min(100, pt.value))
    }));
    const dList = this.calculateSMA(kList, smoothD, 'value').map((pt) => ({
      time: pt.time,
      value: Math.max(0, Math.min(100, pt.value))
    }));

    return { k: kList, d: dList };
  }

  /**
   * Advanced Multi-Timeframe Fractal Harmonic Indicator
   * Combines MACD, RSI, CCI, ATR, Fractal Dimension, and XABCD harmonic ratios.
   */
  static calculateFractalHarmonic(candles, params = {}) {
    if (!candles || candles.length < 30) return { oscillator: [], signals: [] };

    const fastLen = params.fastLength || 5;
    const slowLen = params.slowLength || 20;
    const sigLen = params.signalLength || 9;
    const rsiLen = params.rsiLength || 14;
    const cciLen = params.cciLength || 20;
    const atrLen = params.atrPeriod || 14;
    const fib1 = params.fibLevel1 || 0.236;
    const fib2 = params.fibLevel2 || 0.382;
    const fib3 = params.fibLevel3 || 0.618;

    const fastEma = this.calculateEMA(candles, fastLen, 'close');
    const slowEma = this.calculateEMA(candles, slowLen, 'close');
    const rsiList = this.calculateRSI(candles, rsiLen, 'close');
    const cciList = this.calculateCCI(candles, cciLen, 'close');
    const atrList = this.calculateATR(candles, atrLen);

    const fastMap = new Map(fastEma.map((x) => [x.time, x.value]));
    const slowMap = new Map(slowEma.map((x) => [x.time, x.value]));
    const rsiMap = new Map(rsiList.map((x) => [x.time, x.value]));
    const cciMap = new Map(cciList.map((x) => [x.time, x.value]));
    const atrMap = new Map(atrList.map((x) => [x.time, x.value]));

    const macdSeries = [];
    candles.forEach((c) => {
      const f = fastMap.get(c.time);
      const s = slowMap.get(c.time);
      if (f !== undefined && s !== undefined) {
        macdSeries.push({ time: c.time, value: f - s });
      }
    });
    const sigSeries = this.calculateEMA(macdSeries, sigLen, 'value');
    const sigMap = new Map(sigSeries.map((x) => [x.time, x.value]));
    const macdMap = new Map(macdSeries.map((x) => [x.time, x.value]));

    const calcFD = (arr, idx, length = 20) => {
      let hh = -Infinity, ll = Infinity;
      for (let j = 0; j < length; j++) {
        const v = arr[idx - j];
        if (v > hh) hh = v;
        if (v < ll) ll = v;
      }
      const range = hh - ll;
      if (range <= 0) return 1;
      const hl2 = (hh + ll) / 2;
      let sum = 0;
      for (let j = 0; j < length; j++) {
        sum += Math.abs(arr[idx - j] - hl2);
      }
      const ratio = sum / range;
      return 1 + (Math.log(ratio > 1 ? ratio : 1) / Math.log(length));
    };

    const closes = candles.map((c) => c.close);
    const highs = candles.map((c) => c.high);
    const lows = candles.map((c) => c.low);

    const oscillator = [];
    const signals = [];

    for (let i = 25; i < candles.length; i++) {
      const time = candles[i].time;
      const m = macdMap.get(time);
      const s = sigMap.get(time);
      const r = rsiMap.get(time);
      const c = cciMap.get(time);
      const a = atrMap.get(time);

      if (m === undefined || s === undefined || r === undefined || c === undefined || !a) continue;

      const fdClose = calcFD(closes, i, 20);
      const fdHigh = calcFD(highs, i, 20);
      const fdLow = calcFD(lows, i, 20);

      // Harmonic Pattern Check (i >= 25 guarantees i >= 4)
      let harmonicPattern = false;
      const xab = Math.abs(highs[i - 3] - lows[i - 4]);
      const abc = Math.abs(lows[i - 2] - highs[i - 3]);
      const bcd = Math.abs(highs[i - 1] - lows[i - 2]);
      const xad = Math.abs(closes[i] - lows[i - 4]);
      if (xab > 0 && abc > 0) {
        const abRatio = abc / xab;
        const bcRatio = bcd / abc;
        const xdRatio = xad / xab;
        harmonicPattern = abRatio > fib2 && abRatio < fib3 &&
                          bcRatio > fib1 && bcRatio < fib2 &&
                          xdRatio > fib2 && xdRatio < fib3;
      }

      const oscVal = ((m - s) / a) + ((r - 50) / 10) + (c / 100) + (fdClose - fdHigh);
      oscillator.push({ time, value: oscVal });

      const longCondition = oscVal > 1 && r < 40 && c < -50 && fdClose > fdHigh && harmonicPattern;
      const shortCondition = oscVal < -1 && r > 60 && c > 50 && fdClose < fdLow && harmonicPattern;

      if (longCondition) {
        signals.push({ time, type: 'BUY', value: oscVal, price: candles[i].close });
      } else if (shortCondition) {
        signals.push({ time, type: 'SELL', value: oscVal, price: candles[i].close });
      }
    }

    return { oscillator, signals };
  }

  /**
   * Adaptive EFV Indicator (Energy, Frequency, Vibration)
   */
  static calculateAdaptiveEFV(candles, params = {}) {
    if (!candles || candles.length < 50) {
      return { composite: [], energy: [], normFreq: [], vib: [], signals: [] };
    }

    const len = params.length || 21;
    const shortLen = params.short_length || 9;
    const longLen = params.long_length || 50;

    // 1. Energy = RSI(length)
    const rsiList = this.calculateRSI(candles, len, 'close');
    const rsiMap = new Map(rsiList.map((x) => [x.time, x.value]));

    // 2. Frequency = |change(close, length)| normalized via Stoch
    const freqRaw = [];
    for (let i = len; i < candles.length; i++) {
      const diff = Math.abs(candles[i].close - candles[i - len].close);
      freqRaw.push({ time: candles[i].time, val: diff });
    }
    const normFreqMap = new Map();
    for (let i = len - 1; i < freqRaw.length; i++) {
      let minF = Infinity, maxF = -Infinity;
      for (let j = 0; j < len; j++) {
        const v = freqRaw[i - j].val;
        if (v < minF) minF = v;
        if (v > maxF) maxF = v;
      }
      const denom = maxF - minF;
      const nVal = denom === 0 ? 50 : ((freqRaw[i].val - minF) / denom) * 100;
      normFreqMap.set(freqRaw[i].time, Math.max(0, Math.min(100, nVal)));
    }

    // 3. Vibration = Stochastic(close, high, low, length)
    const stochResult = this.calculateStochastic(candles, len, 1, 1);
    const vibMap = new Map(stochResult.k.map((x) => [x.time, x.value]));

    // 4. Volatility & Adaptive Weighting
    const atrList = this.calculateATR(candles, len);
    const atrMap = new Map(atrList.map((x) => [x.time, x.value]));

    // 5. Trend EMAs
    const emaShort = this.calculateEMA(candles, shortLen, 'close');
    const emaLong = this.calculateEMA(candles, longLen, 'close');
    const shortMap = new Map(emaShort.map((x) => [x.time, x.value]));
    const longMap = new Map(emaLong.map((x) => [x.time, x.value]));

    const composite = [];
    const energy = [];
    const normFreq = [];
    const vib = [];
    const signals = [];

    let prevComposite = 50;
    for (let i = longLen; i < candles.length; i++) {
      const c = candles[i];
      const time = c.time;
      const eVal = rsiMap.get(time) ?? 50;
      const fVal = normFreqMap.get(time) ?? 50;
      const vVal = vibMap.get(time) ?? 50;
      const aVal = atrMap.get(time) || (c.close * 0.02);

      const vol = c.close > 0 ? (aVal / c.close) * 100 : 2;
      const weightEnergy = Math.max(0.3, Math.min(0.7, 0.5 + (vol - 2) / 16));
      const weightFreq = (1 - weightEnergy) / 2;
      const weightVib = weightFreq;

      const compVal = Math.max(0, Math.min(100, weightEnergy * eVal + weightFreq * fVal + weightVib * vVal));
      composite.push({ time, value: compVal });
      energy.push({ time, value: eVal });
      normFreq.push({ time, value: fVal });
      vib.push({ time, value: vVal });

      const sEma = shortMap.get(time) || c.close;
      const lEma = longMap.get(time) || c.close;
      const trend = sEma > lEma ? 1 : (sEma < lEma ? -1 : 0);

      const bullCross30 = prevComposite <= 30 && compVal > 30;
      const bearCross70 = prevComposite >= 70 && compVal < 70;

      if (bullCross30 && trend > 0) {
        signals.push({ time, type: 'STRONG_BUY', value: compVal, price: c.close });
      } else if (bearCross70 && trend < 0) {
        signals.push({ time, type: 'STRONG_SELL', value: compVal, price: c.close });
      } else if (bullCross30) {
        signals.push({ time, type: 'BUY', value: compVal, price: c.close });
      } else if (bearCross70) {
        signals.push({ time, type: 'SELL', value: compVal, price: c.close });
      }

      prevComposite = compVal;
    }

    return { composite, energy, normFreq, vib, signals };
  }

  /**
   * Directional Movement Index (DMI / +DI / -DI / ADX / dmiNorm)
   */
  static calculateDMI(candles, period = 14, adxSmooth = 14) {
    if (!candles || candles.length < period + 1) return [];

    const tr = new Array(candles.length).fill(0);
    const plusDM = new Array(candles.length).fill(0);
    const minusDM = new Array(candles.length).fill(0);
    for (let i = 1; i < candles.length; i++) {
      const c = candles[i], p = candles[i - 1];
      const hl = c.high - c.low;
      const hc = Math.abs(c.high - p.close);
      const lc = Math.abs(c.low - p.close);
      const tVal = Math.max(hl, hc, lc);
      tr[i] = Number.isFinite(tVal) ? tVal : 0;

      const up = c.high - p.high;
      const down = p.low - c.low;
      plusDM[i] = (Number.isFinite(up) && Number.isFinite(down) && up > down && up > 0) ? up : 0;
      minusDM[i] = (Number.isFinite(up) && Number.isFinite(down) && down > up && down > 0) ? down : 0;
    }

    let sTR = 0, sPlus = 0, sMinus = 0;
    for (let i = 1; i <= period; i++) {
      sTR += tr[i];
      sPlus += plusDM[i];
      sMinus += minusDM[i];
    }

    const result = [];
    const smoothLen = Math.max(1, adxSmooth || period);
    let dxSum = 0;
    let dxCount = 0;
    let adx = 0;

    const pushPoint = (idx) => {
      const plusDI = sTR === 0 ? 0 : (sPlus / sTR) * 100;
      const minusDI = sTR === 0 ? 0 : (sMinus / sTR) * 100;
      const diSum = plusDI + minusDI;
      const dx = diSum === 0 ? 0 : (Math.abs(plusDI - minusDI) / diSum) * 100;

      dxCount++;
      if (dxCount <= smoothLen) {
        dxSum += dx;
        adx = dxSum / dxCount;
      } else {
        adx = (adx * (smoothLen - 1) + dx) / smoothLen;
      }

      const dmiNorm = (plusDI - minusDI + 100) / 2;
      result.push({ time: candles[idx].time, plusDI, minusDI, adx, dmiNorm });
    };

    pushPoint(period);

    for (let i = period + 1; i < candles.length; i++) {
      sTR = sTR - sTR / period + tr[i];
      sPlus = sPlus - sPlus / period + plusDM[i];
      sMinus = sMinus - sMinus / period + minusDM[i];
      pushPoint(i);
    }
    return result;
  }

  /**
   * Accumulation / Distribution Line (A/D)
   */
  static calculateAccDist(candles) {
    if (!candles || candles.length === 0) return [];
    let ad = 0;
    const adValues = [];
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const range = c.high - c.low;
      const mfm = range === 0 ? 0 : ((c.close - c.low) - (c.high - c.close)) / range;
      ad += mfm * (c.volume || 1);
      adValues.push({ time: c.time, value: ad });
    }
    return adValues;
  }

  /**
   * BTC Confluence Indicator with Pi Cycle 2
   */
  static calculateBtcConfluencePiCycle(candles, params = {}) {
    if (!candles || candles.length < 35) {
      return { combined: [], piCycle: [], positionSize: [], signals: [] };
    }

    const useWeeklyData = params.useWeeklyData !== undefined ? params.useWeeklyData : false;
    const timeframeMultiplier = useWeeklyData ? 7 : 1;

    // 1. RSI (14)
    const rsiList = this.calculateRSI(candles, 14, 'close');
    const rsiMap = new Map(rsiList.map((x) => [x.time, x.value]));

    // 2. MACD (12, 26, 9)
    const macdResult = this.calculateMACD(candles, 12, 26, 9);
    const macdMap = new Map(macdResult.macd.map((x) => [x.time, x.value]));
    const sigMap = new Map(macdResult.signal.map((x) => [x.time, x.value]));

    // 3. Stoch (14)
    const stochResult = this.calculateStochastic(candles, 14, 1, 1);
    const stochMap = new Map(stochResult.k.map((x) => [x.time, x.value]));

    // 4. Real StochRSI (14, 14, 3, 3)
    const stochRsiResult = this.calculateStochRSI(candles, 14, 14, 3, 3);
    const stochRsiMap = new Map(stochRsiResult.k.map((x) => [x.time, x.value]));

    // 5. DMI (14)
    const dmiList = this.calculateDMI(candles, 14);
    const dmiMap = new Map(dmiList.map((x) => [x.time, x.dmiNorm]));

    // 6. KDJ (O(n) sliding window for 9-bar %K and 3-bar %D)
    const kdjNormMap = new Map();
    const stochValues = stochResult.k;
    if (stochValues.length >= 11) {
      let sum9 = 0;
      const kVals = new Array(stochValues.length);
      for (let i = 0; i < stochValues.length; i++) {
        sum9 += stochValues[i].value;
        if (i >= 9) sum9 -= stochValues[i - 9].value;
        if (i >= 8) {
          kVals[i] = sum9 / 9;
          if (i >= 10) {
            const dVal = (kVals[i] + kVals[i - 1] + kVals[i - 2]) / 3;
            const jVal = 3 * kVals[i] - 2 * dVal;
            const norm = Math.max(0, Math.min(100, (jVal + 100) / 2));
            kdjNormMap.set(stochValues[i].time, norm);
          }
        }
      }
    }

    // 7. A/D
    const adList = this.calculateAccDist(candles);
    const adNormMap = new Map();
    for (let i = 13; i < adList.length; i++) {
      let minA = Infinity, maxA = -Infinity;
      for (let j = 0; j < 14; j++) {
        const v = adList[i - j].value;
        if (v < minA) minA = v;
        if (v > maxA) maxA = v;
      }
      const diff = maxA - minA;
      const norm = diff === 0 ? 50 : ((adList[i].value - minA) / diff) * 100;
      adNormMap.set(adList[i].time, Math.max(0, Math.min(100, norm)));
    }

    // 8. Pi Cycle calculations: 111 DMA vs 2 * 350 DMA
    const p350 = Math.max(10, Math.round(350 / timeframeMultiplier));
    const p111 = Math.max(5, Math.round(111 / timeframeMultiplier));
    const ma350Raw = this.calculateSMA(candles, p350, 'close');
    const ma350Map = new Map(ma350Raw.map((x) => [x.time, x.value * 2]));
    const ma111List = this.calculateSMA(candles, p111, 'close');
    const ma111Map = new Map(ma111List.map((x) => [x.time, x.value]));

    const combined = [];
    const piCycle = [];
    const positionSize = [];
    const signals = [];

    let prevMa111 = null, prevMa350 = null;
    let prevCombined = 50;

    const startIdx = 30;
    for (let i = startIdx; i < candles.length; i++) {
      const c = candles[i];
      const time = c.time;

      const r = rsiMap.get(time) ?? 50;
      const m = macdMap.get(time) ?? 0;
      const s = sigMap.get(time) ?? 0;
      const macdNorm = c.close > 0 ? ((m - s) / c.close) * 1000 + 50 : 50;
      const st = stochMap.get(time) ?? 50;
      const sr = stochRsiMap.get(time) ?? 50;
      const dm = dmiMap.get(time) ?? 50;
      const kj = kdjNormMap.get(time) ?? 50;
      const ad = adNormMap.get(time) ?? 50;

      const baseValue = (r * 0.15 +
                         macdNorm * 0.15 +
                         st * 0.15 +
                         sr * 0.15 +
                         dm * 0.15 +
                         kj * 0.15 +
                         ad * 0.10);

      const m111 = ma111Map.get(time);
      const m350 = ma350Map.get(time);
      const hasPiCycle = m111 !== undefined && m350 !== undefined && m350 > 0;
      const piRatio = hasPiCycle ? (m111 / m350) : 1;
      const piNormalized = hasPiCycle ? ((piRatio - 0.9) * 100) : 50;

      const rawCombined = hasPiCycle ? (baseValue * 0.8 + piNormalized * 0.2) : baseValue;
      const compVal = Math.max(0, Math.min(100, rawCombined));
      combined.push({ time, value: compVal });
      if (hasPiCycle) {
        piCycle.push({ time, value: piNormalized });
      }

      const riskScore = hasPiCycle ? Math.max(compVal, (piRatio - 1) * 200) : compVal;

      // Pi Cycle cross signals (only when both MAs exist)
      let piTop = false, piBottom = false;
      if (hasPiCycle && prevMa111 !== null && prevMa350 !== null) {
        piTop = prevMa111 <= prevMa350 && m111 > m350;
        piBottom = prevMa111 >= prevMa350 && m111 < m350;
      }

      const posSize = piTop ? 20 : Math.max(20, Math.min(100, 100 - Math.max(0, riskScore - 70) * 2));
      positionSize.push({ time, value: posSize });

      const longSignal = (prevCombined <= 20 && compVal > 20) && !piTop;
      const shortSignal = (prevCombined >= 80 && compVal < 80) || piTop;

      if (piTop) {
        signals.push({ time, type: 'PI_TOP', value: compVal, price: c.close });
      } else if (piBottom) {
        signals.push({ time, type: 'PI_BOTTOM', value: compVal, price: c.close });
      }

      if (longSignal) {
        signals.push({ time, type: 'LONG', value: compVal, price: c.close, size: posSize });
      } else if (shortSignal) {
        signals.push({ time, type: 'SHORT', value: compVal, price: c.close, size: posSize });
      }

      if (hasPiCycle) {
        prevMa111 = m111;
        prevMa350 = m350;
      }
      prevCombined = compVal;
    }

    return { combined, piCycle, positionSize, signals };
  }
}

/**
 * Auction Market Theory & Volume Profile Engine
 * Calculates:
 * 1. Visible Range Volume Profile (VPVR) with Buy/Sell Delta and Value Area (70%)
 * 2. Fixed Range Volume Profile (FRVP) for bounded time intervals
 * 3. Institutional Session TPO (Time Price Opportunity / Market Profile) with
 *    30-min letters (A-Z), Initial Balance (IB), Value Area, Single Prints, and Naked POCs.
 */
class VolumeProfileEngine {
  /**
   * Calculate Visible Range Volume Profile (VPVR)
   * @param {Array} candles - Array of candle objects { time, open, high, low, close, volume }
   * @param {Object} visibleRange - { from: number, to: number } timestamps (seconds)
   * @param {Object} options - { rowCount: 70, vaPercent: 0.70 }
   */
  static calculateVPVR(candles, visibleRange = null, options = {}) {
    if (!candles || candles.length === 0) return null;

    const rowCount = options.rowCount || 70;
    const vaPercent = options.vaPercent !== undefined ? options.vaPercent : 0.70;

    // 1. Filter candles within visible range
    let filtered = candles;
    if (visibleRange && visibleRange.from !== null && visibleRange.to !== null) {
      filtered = candles.filter((c) => c.time >= visibleRange.from && c.time <= visibleRange.to);
      if (filtered.length === 0) filtered = candles;
    }

    return this.computeProfileFromCandles(filtered, rowCount, vaPercent);
  }

  /**
   * Calculate Fixed Range Volume Profile (FRVP) between two timestamps
   */
  static calculateFRVP(candles, startTime, endTime, options = {}) {
    if (!candles || candles.length === 0) return null;

    const rowCount = options.rowCount || 70;
    const vaPercent = options.vaPercent !== undefined ? options.vaPercent : 0.70;

    const tMin = Math.min(startTime, endTime);
    const tMax = Math.max(startTime, endTime);

    const filtered = candles.filter((c) => c.time >= tMin && c.time <= tMax);
    if (filtered.length === 0) return null;

    const profile = this.computeProfileFromCandles(filtered, rowCount, vaPercent);
    if (profile) {
      profile.startTime = tMin;
      profile.endTime = tMax;
    }
    return profile;
  }

  /**
   * Core Volume Profile binning & Value Area computation algorithm
   */
  static computeProfileFromCandles(candles, rowCount = 70, vaPercent = 0.70) {
    if (!candles || candles.length === 0) return null;

    let minPrice = Infinity;
    let maxPrice = -Infinity;
    let totalVolume = 0;

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      if (!Number.isFinite(c.low) || !Number.isFinite(c.high) || !Number.isFinite(c.open) || !Number.isFinite(c.close)) {
        continue;
      }
      if (c.low < minPrice) minPrice = c.low;
      if (c.high > maxPrice) maxPrice = c.high;
      if (Number.isFinite(c.volume) && c.volume > 0) {
        totalVolume += c.volume;
      }
    }

    if (!isFinite(minPrice) || !isFinite(maxPrice) || maxPrice <= minPrice) {
      return null;
    }

    // Without real volume there is nothing to profile — inventing 1 unit per bar
    // draws a plausible-looking but meaningless shape.
    if (totalVolume <= 0) return null;

    const priceRange = maxPrice - minPrice;
    const binSize = priceRange / rowCount;

    // Initialize bins
    const bins = [];
    for (let i = 0; i < rowCount; i++) {
      const pLow = minPrice + i * binSize;
      const pHigh = pLow + binSize;
      bins.push({
        index: i,
        priceLow: pLow,
        priceHigh: pHigh,
        priceMid: pLow + binSize / 2,
        buyVol: 0,
        sellVol: 0,
        totalVol: 0,
        isInVA: false,
        isPOC: false
      });
    }

    // Distribute candle volumes into price bins
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      if (!Number.isFinite(c.low) || !Number.isFinite(c.high) || !Number.isFinite(c.open) || !Number.isFinite(c.close)) {
        continue;
      }
      const vol = (Number.isFinite(c.volume) && c.volume > 0) ? c.volume : 0;
      if (vol === 0) continue;
      const range = c.high - c.low;

      // Estimate Buy vs Sell volume using close position in candle
      let buyRatio = 0.5;
      if (range > 0) {
        if (c.close >= c.open) {
          buyRatio = ((c.close - c.low) + (c.high - c.open)) / (2 * range);
        } else {
          buyRatio = (c.close - c.low) / (2 * range);
        }
        buyRatio = Math.max(0.15, Math.min(0.85, buyRatio));
      }
      const sellRatio = 1 - buyRatio;
      const candleBuyVol = vol * buyRatio;
      const candleSellVol = vol * sellRatio;

      // Find overlapping bins
      const startBinIdx = Math.max(0, Math.min(rowCount - 1, Math.floor((c.low - minPrice) / binSize)));
      const endBinIdx = Math.max(0, Math.min(rowCount - 1, Math.floor((c.high - minPrice) / binSize)));
      const span = Math.max(1, (endBinIdx - startBinIdx + 1));

      const volPerBinBuy = candleBuyVol / span;
      const volPerBinSell = candleSellVol / span;
      const volPerBinTotal = vol / span;

      for (let b = startBinIdx; b <= endBinIdx; b++) {
        bins[b].buyVol += volPerBinBuy;
        bins[b].sellVol += volPerBinSell;
        bins[b].totalVol += volPerBinTotal;
      }
    }

    // Find Point of Control (POC - bin with maximum total volume)
    let pocIdx = 0;
    let maxBinVol = -1;
    for (let i = 0; i < bins.length; i++) {
      if (bins[i].totalVol > maxBinVol) {
        maxBinVol = bins[i].totalVol;
        pocIdx = i;
      }
    }
    bins[pocIdx].isPOC = true;

    // Calculate Value Area (70% standard)
    const targetVAVolume = totalVolume * vaPercent;
    let currentVAVolume = bins[pocIdx].totalVol;
    bins[pocIdx].isInVA = true;

    let upIdx = pocIdx + 1;
    let downIdx = pocIdx - 1;

    while (currentVAVolume < targetVAVolume && (upIdx < rowCount || downIdx >= 0)) {
      const upVol = upIdx < rowCount ? bins[upIdx].totalVol : -1;
      const downVol = downIdx >= 0 ? bins[downIdx].totalVol : -1;

      if (upVol >= downVol && upVol >= 0) {
        currentVAVolume += upVol;
        bins[upIdx].isInVA = true;
        upIdx++;
      } else if (downVol >= 0) {
        currentVAVolume += downVol;
        bins[downIdx].isInVA = true;
        downIdx--;
      } else {
        break;
      }
    }

    const valBinIdx = Math.max(0, downIdx + 1);
    const vahBinIdx = Math.min(rowCount - 1, upIdx - 1);

    const pocPrice = bins[pocIdx].priceMid;
    const vahPrice = bins[vahBinIdx].priceHigh;
    const valPrice = bins[valBinIdx].priceLow;

    return {
      bins,
      poc: { price: pocPrice, volume: maxBinVol, index: pocIdx },
      vah: { price: vahPrice, index: vahBinIdx },
      val: { price: valPrice, index: valBinIdx },
      minPrice,
      maxPrice,
      totalVolume,
      maxBinVolume: maxBinVol
    };
  }

  /**
   * Calculate Institutional Session TPO (Time Price Opportunity / Market Profile)
   * Generates 30-min bracket letters (A-Z, a-z), Initial Balance (IB 1h),
   * Value Area (70% of TPOs), Single Prints, and Naked POCs.
   *
   * @param {Array} candles - Full history of candles
   * @param {Object} options - { bracketMinutes: 30, vaPercent: 0.70, rowCount: 60 }
   */
  static calculateTPO(candles, options = {}) {
    if (!candles || candles.length === 0) return [];

    const bracketMinutes = options.bracketMinutes || 30;
    const vaPercent = options.vaPercent !== undefined ? options.vaPercent : 0.70;
    const rowCount = options.rowCount || 50;

    const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

    // 1. Group candles by UTC calendar day (00:00:00 UTC)
    const sessionsMap = new Map();
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const d = new Date(c.time * 1000);
      const dayKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
      const sessionStartUtc = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000);

      if (!sessionsMap.has(dayKey)) {
        sessionsMap.set(dayKey, {
          dayKey,
          sessionStart: sessionStartUtc,
          sessionEnd: sessionStartUtc + 86400,
          candles: []
        });
      }
      sessionsMap.get(dayKey).candles.push(c);
    }

    const sessionResults = [];
    const allSessionList = Array.from(sessionsMap.values());

    for (let sIdx = 0; sIdx < allSessionList.length; sIdx++) {
      const sess = allSessionList[sIdx];
      const sCandles = sess.candles;
      if (sCandles.length < 2) continue;

      let sMinPrice = Infinity;
      let sMaxPrice = -Infinity;
      for (let i = 0; i < sCandles.length; i++) {
        if (sCandles[i].low < sMinPrice) sMinPrice = sCandles[i].low;
        if (sCandles[i].high > sMaxPrice) sMaxPrice = sCandles[i].high;
      }

      if (!isFinite(sMinPrice) || !isFinite(sMaxPrice) || sMaxPrice <= sMinPrice) continue;

      const priceRange = sMaxPrice - sMinPrice;
      const binSize = priceRange / rowCount;

      // Rows for TPO letters
      const rows = [];
      for (let r = 0; r < rowCount; r++) {
        const pLow = sMinPrice + r * binSize;
        rows.push({
          index: r,
          priceLow: pLow,
          priceHigh: pLow + binSize,
          priceMid: pLow + binSize / 2,
          letters: new Set(),
          letterString: '',
          tpoCount: 0,
          isInVA: false,
          isPOC: false,
          isSinglePrint: false
        });
      }

      // Initial Balance tracking (first 1 hour = elapsedSec < 3600)
      let ibHigh = -Infinity;
      let ibLow = Infinity;

      // Group candle into bracket
      const bracketSeconds = bracketMinutes * 60;
      for (let i = 0; i < sCandles.length; i++) {
        const c = sCandles[i];
        if (!Number.isFinite(c.low) || !Number.isFinite(c.high) || !Number.isFinite(c.time)) continue;
        const elapsedSec = Math.max(0, c.time - sess.sessionStart);
        const bracketIndex = Math.min(LETTERS.length - 1, Math.floor(elapsedSec / bracketSeconds));
        const letter = LETTERS[bracketIndex] || '•';

        // Update Initial Balance if in first 1 hour
        if (elapsedSec < 3600) {
          if (c.high > ibHigh) ibHigh = c.high;
          if (c.low < ibLow) ibLow = c.low;
        }

        const startR = Math.max(0, Math.min(rowCount - 1, Math.floor((c.low - sMinPrice) / binSize)));
        const endR = Math.max(0, Math.min(rowCount - 1, Math.floor((c.high - sMinPrice) / binSize)));

        for (let r = startR; r <= endR; r++) {
          rows[r].letters.add(letter);
        }
      }

      let totalTPO = 0;
      let pocRowIdx = 0;
      let maxTPO = -1;

      for (let r = 0; r < rowCount; r++) {
        const arr = Array.from(rows[r].letters);
        rows[r].tpoCount = arr.length;
        rows[r].letterString = arr.join('');
        totalTPO += arr.length;

        if (arr.length > maxTPO) {
          maxTPO = arr.length;
          pocRowIdx = r;
        }
      }

      rows[pocRowIdx].isPOC = true;

      // Value Area Calculation (70% of total TPOs)
      const targetTPO = totalTPO * vaPercent;
      let currentTPO = rows[pocRowIdx].tpoCount;
      rows[pocRowIdx].isInVA = true;

      let upR = pocRowIdx + 1;
      let downR = pocRowIdx - 1;

      while (currentTPO < targetTPO && (upR < rowCount || downR >= 0)) {
        const upCount = upR < rowCount ? rows[upR].tpoCount : -1;
        const downCount = downR >= 0 ? rows[downR].tpoCount : -1;

        if (upCount >= downCount && upCount >= 0) {
          currentTPO += upCount;
          rows[upR].isInVA = true;
          upR++;
        } else if (downCount >= 0) {
          currentTPO += downCount;
          rows[downR].isInVA = true;
          downR--;
        } else {
          break;
        }
      }

      const vahRowIdx = Math.min(rowCount - 1, upR - 1);
      const valRowIdx = Math.max(0, downR + 1);

      const pocPrice = rows[pocRowIdx].priceMid;
      const vahPrice = rows[vahRowIdx].priceHigh;
      const valPrice = rows[valRowIdx].priceLow;

      // Single Prints Detection: rows inside profile that only have 1 letter
      // (ignoring extreme high and low edges of the session)
      for (let r = 1; r < rowCount - 1; r++) {
        if (rows[r].tpoCount === 1) {
          rows[r].isSinglePrint = true;
        }
      }

      sessionResults.push({
        dayKey: sess.dayKey,
        sessionStart: sess.sessionStart,
        sessionEnd: sess.sessionEnd,
        minPrice: sMinPrice,
        maxPrice: sMaxPrice,
        rows,
        poc: { price: pocPrice, tpoCount: maxTPO, index: pocRowIdx },
        vah: { price: vahPrice, index: vahRowIdx },
        val: { price: valPrice, index: valRowIdx },
        ib: { high: isFinite(ibHigh) ? ibHigh : null, low: isFinite(ibLow) ? ibLow : null },
        isNakedPOC: true,
        totalTPO,
        _candles: sCandles
      });
    }

    // Reverse suffix-min/max pass to resolve Naked POC (NPOC) in O(S) for non-overlapping sessions
    let futureMinLow = Infinity;
    let futureMaxHigh = -Infinity;
    for (let i = sessionResults.length - 1; i >= 0; i--) {
      const sr = sessionResults[i];
      const pocPrice = sr.poc.price;
      let isNaked = true;

      if (pocPrice >= futureMinLow && pocPrice <= futureMaxHigh) {
        for (let nextS = i + 1; nextS < sessionResults.length; nextS++) {
          const nextSr = sessionResults[nextS];
          if (pocPrice < nextSr.minPrice || pocPrice > nextSr.maxPrice) continue;
          const nextCandles = nextSr._candles;
          for (let k = 0; k < nextCandles.length; k++) {
            if (pocPrice >= nextCandles[k].low && pocPrice <= nextCandles[k].high) {
              isNaked = false;
              break;
            }
          }
          if (!isNaked) break;
        }
      }

      sr.isNakedPOC = isNaked;
      if (sr.minPrice < futureMinLow) futureMinLow = sr.minPrice;
      if (sr.maxPrice > futureMaxHigh) futureMaxHigh = sr.maxPrice;
    }
    for (let i = 0; i < sessionResults.length; i++) {
      delete sessionResults[i]._candles;
    }

    return sessionResults;
  }
}

window.IndicatorsEngine = IndicatorsEngine;
window.VolumeProfileEngine = VolumeProfileEngine;
