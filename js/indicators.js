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
}

window.IndicatorsEngine = IndicatorsEngine;
