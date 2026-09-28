/**
 * Technical Indicators Mathematics Engine.
 * Supports Bollinger Bands, RSI, MACD, EMA, SMA, ATR, Volume, and Heikin-Ashi.
 */
class IndicatorsEngine {
  /**
   * Simple Moving Average (SMA)
   */
  static calculateSMA(data, period = 20, source = 'close') {
    const results = [];
    if (!data || data.length < period) return results;

    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const val = typeof data[i] === 'number' ? data[i] : data[i][source];
      sum += val;

      if (i >= period) {
        const oldVal = typeof data[i - period] === 'number' ? data[i - period] : data[i - period][source];
        sum -= oldVal;
      }

      if (i >= period - 1) {
        results.push({
          time: data[i].time,
          value: sum / period
        });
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
    let sum = 0;

    // Initial SMA for first value
    for (let i = 0; i < period; i++) {
      const val = typeof data[i] === 'number' ? data[i] : data[i][source];
      sum += val;
    }

    let ema = sum / period;
    results.push({ time: data[period - 1].time, value: ema });

    for (let i = period; i < data.length; i++) {
      const val = typeof data[i] === 'number' ? data[i] : data[i][source];
      ema = val * k + ema * (1 - k);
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

    const smaList = this.calculateSMA(data, period, source);
    const smaMap = new Map();
    smaList.forEach((item) => smaMap.set(item.time, item.value));

    for (let i = period - 1; i < data.length; i++) {
      const time = data[i].time;
      const ma = smaMap.get(time);
      if (ma === undefined) continue;

      let varianceSum = 0;
      for (let j = 0; j < period; j++) {
        const val = typeof data[i - j] === 'number' ? data[i - j] : data[i - j][source];
        varianceSum += Math.pow(val - ma, 2);
      }
      const stdev = Math.sqrt(varianceSum / period);

      upper.push({ time, value: ma + mult * stdev });
      middle.push({ time, value: ma });
      lower.push({ time, value: ma - mult * stdev });
    }

    return { upper, middle, lower };
  }

  /**
   * Relative Strength Index (RSI - Wilder's RMA)
   */
  static calculateRSI(data, period = 14, source = 'close') {
    const results = [];
    if (!data || data.length < period + 1) return results;

    let avgGain = 0;
    let avgLoss = 0;

    for (let i = 1; i <= period; i++) {
      const prev = typeof data[i - 1] === 'number' ? data[i - 1] : data[i - 1][source];
      const curr = typeof data[i] === 'number' ? data[i] : data[i][source];
      const change = curr - prev;
      if (change > 0) avgGain += change;
      else avgLoss += Math.abs(change);
    }

    avgGain /= period;
    avgLoss /= period;

    let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    let rsi = 100 - (100 / (1 + rs));
    results.push({ time: data[period].time, value: rsi });

    for (let i = period + 1; i < data.length; i++) {
      const prev = typeof data[i - 1] === 'number' ? data[i - 1] : data[i - 1][source];
      const curr = typeof data[i] === 'number' ? data[i] : data[i][source];
      const change = curr - prev;

      const gain = change > 0 ? change : 0;
      const loss = change < 0 ? Math.abs(change) : 0;

      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;

      rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi = 100 - (100 / (1 + rs));

      results.push({ time: data[i].time, value: rsi });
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

    if (!data || data.length < slowPeriod + signalPeriod) {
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
    for (let i = 1; i < data.length; i++) {
      const curr = data[i];
      const prev = data[i - 1];
      const tr = Math.max(
        curr.high - curr.low,
        Math.abs(curr.high - prev.close),
        Math.abs(curr.low - prev.close)
      );
      trValues.push({ time: curr.time, value: tr });
    }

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
   * Gaussian Channel (John Ehlers 4-Pole Gaussian Filter with Volatility Bands)
   * Produces an ultra-smooth, low-lag trend filter and dynamic volatility envelope.
   */
  static calculateGaussianChannel(candles, period = 20, poles = 4, mult = 1.414) {
    const upper = [];
    const middle = [];
    const lower = [];

    if (!candles || candles.length < period) {
      return { upper, middle, lower };
    }

    const w = (2 * Math.PI) / period;
    const beta = (1 - Math.cos(w)) / (Math.pow(2, 1 / poles) - 1);
    const alpha = -beta + Math.sqrt(beta * beta + 2 * beta);

    const a1 = 4 * (1 - alpha);
    const a2 = -6 * Math.pow(1 - alpha, 2);
    const a3 = 4 * Math.pow(1 - alpha, 3);
    const a4 = -Math.pow(1 - alpha, 4);
    const alphaPoles = Math.pow(alpha, 4);

    const filt = new Array(candles.length).fill(0);
    const trFilt = new Array(candles.length).fill(0);

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const src = (c.high + c.low + c.close) / 3;
      const prevClose = i > 0 ? candles[i - 1].close : c.open;
      const tr = Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));

      if (i < 4) {
        filt[i] = src;
        trFilt[i] = tr;
      } else {
        filt[i] = alphaPoles * src + a1 * filt[i - 1] + a2 * filt[i - 2] + a3 * filt[i - 3] + a4 * filt[i - 4];
        trFilt[i] = alphaPoles * tr + a1 * trFilt[i - 1] + a2 * trFilt[i - 2] + a3 * trFilt[i - 3] + a4 * trFilt[i - 4];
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
  static calculateCCI(candles, period = 20, source = 'close') {
    const results = [];
    if (!candles || candles.length < period) return results;

    const tpList = candles.map((c) => {
      const val = typeof c === 'number' ? c : (source === 'close' ? c.close : (c.high + c.low + c.close) / 3);
      return { time: c.time, val };
    });

    for (let i = period - 1; i < candles.length; i++) {
      let sum = 0;
      for (let j = 0; j < period; j++) {
        sum += tpList[i - j].val;
      }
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
      return 1 + (Math.log(ratio > 0 ? ratio : 1) / Math.log(length));
    };

    const closes = candles.map((c) => c.close);
    const highs = candles.map((c) => c.high);
    const lows = candles.map((c) => c.low);

    const oscillator = [];
    const signals = [];

    for (let i = 25; i < candles.length; i++) {
      const time = candles[i].time;
      const m = macdSeries.find((x) => x.time === time)?.value;
      const s = sigMap.get(time);
      const r = rsiMap.get(time);
      const c = cciMap.get(time);
      const a = atrMap.get(time);

      if (m === undefined || s === undefined || r === undefined || c === undefined || !a) continue;

      const fdClose = calcFD(closes, i, 20);
      const fdHigh = calcFD(highs, i, 20);
      const fdLow = calcFD(lows, i, 20);

      // Harmonic Pattern Check
      let harmonicPattern = false;
      if (i >= 4) {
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

      const vol = (aVal / c.close) * 100;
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
}

window.IndicatorsEngine = IndicatorsEngine;
