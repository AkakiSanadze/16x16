/**
 * In-Browser Pine Script Interpreter & Compiler.
 * Translates Pine Script (v4/v5/v6) syntax into vectorized JavaScript series calculations
 * and executes inside an isolated Web Worker sandbox with timeout protection.
 */

/**
 * Built-in Pine Runtime functions for array/series calculations.
 * Kept 100% self-contained so it can be serialized directly into the sandbox Worker.
 */
const PineRuntime = {
  sma(series, period) {
    const result = new Array(series.length).fill(NaN);
    if (!series || series.length < period || period <= 0) return result;
    let firstValid = -1;
    for (let i = 0; i < series.length; i++) {
      if (Number.isFinite(series[i])) { firstValid = i; break; }
    }
    if (firstValid === -1 || series.length - firstValid < period) return result;

    const clean = new Array(series.length).fill(NaN);
    let last = series[firstValid];
    for (let i = firstValid; i < series.length; i++) {
      if (Number.isFinite(series[i])) last = series[i];
      clean[i] = last;
    }

    let sum = 0;
    for (let i = firstValid; i < firstValid + period; i++) sum += clean[i];
    result[firstValid + period - 1] = sum / period;

    for (let i = firstValid + period; i < series.length; i++) {
      sum += clean[i] - clean[i - period];
      result[i] = sum / period;
    }
    return result;
  },

  ema(series, period) {
    const result = new Array(series.length).fill(NaN);
    if (!series || series.length < period || period <= 0) return result;
    let firstValid = -1;
    for (let i = 0; i < series.length; i++) {
      if (Number.isFinite(series[i])) { firstValid = i; break; }
    }
    if (firstValid === -1 || series.length - firstValid < period) return result;

    const k = 2 / (period + 1);
    let last = series[firstValid];
    let sum = 0;
    for (let i = firstValid; i < firstValid + period; i++) {
      if (Number.isFinite(series[i])) last = series[i];
      sum += last;
    }
    let ema = sum / period;
    result[firstValid + period - 1] = ema;

    for (let i = firstValid + period; i < series.length; i++) {
      if (Number.isFinite(series[i])) last = series[i];
      ema = last * k + ema * (1 - k);
      result[i] = ema;
    }
    return result;
  },

  rsi(series, period = 14) {
    const result = new Array(series.length).fill(NaN);
    if (!series || series.length < period + 1 || period <= 0) return result;

    let firstValid = -1;
    for (let i = 0; i < series.length; i++) {
      if (Number.isFinite(series[i])) {
        firstValid = i;
        break;
      }
    }
    if (firstValid === -1 || series.length - firstValid < period + 1) return result;

    const rsiFrom = (gain, loss) => {
      if (gain === 0 && loss === 0) return 50;
      if (loss === 0) return 100;
      if (gain === 0) return 0;
      return 100 - 100 / (1 + gain / loss);
    };

    let avgGain = 0;
    let avgLoss = 0;
    for (let i = firstValid + 1; i <= firstValid + period; i++) {
      const chg = series[i] - series[i - 1];
      if (Number.isFinite(chg)) {
        if (chg > 0) avgGain += chg;
        else avgLoss += Math.abs(chg);
      }
    }
    avgGain /= period;
    avgLoss /= period;
    result[firstValid + period] = rsiFrom(avgGain, avgLoss);

    for (let i = firstValid + period + 1; i < series.length; i++) {
      const chg = series[i] - series[i - 1];
      if (Number.isFinite(chg)) {
        const gain = chg > 0 ? chg : 0;
        const loss = chg < 0 ? Math.abs(chg) : 0;
        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;
      }
      result[i] = rsiFrom(avgGain, avgLoss);
    }
    return result;
  },

  atr(candles, period = 14) {
    const result = new Array(candles.length).fill(NaN);
    if (!candles || candles.length < period + 1 || period <= 0) return result;

    const tr = [];
    let lastTr = 0;
    for (let i = 1; i < candles.length; i++) {
      const val = Math.max(
        candles[i].high - candles[i].low,
        Math.abs(candles[i].high - candles[i - 1].close),
        Math.abs(candles[i].low - candles[i - 1].close)
      );
      if (Number.isFinite(val)) lastTr = val;
      tr.push(lastTr);
    }

    let sum = 0;
    for (let i = 0; i < period; i++) sum += tr[i];
    let atrVal = sum / period;
    result[period] = atrVal;

    for (let i = period; i < tr.length; i++) {
      atrVal = (atrVal * (period - 1) + tr[i]) / period;
      result[i + 1] = atrVal;
    }
    return result;
  },

  highest(series, period) {
    const result = new Array(series.length).fill(NaN);
    if (!series || period <= 0) return result;
    for (let i = period - 1; i < series.length; i++) {
      let maxVal = -Infinity;
      let found = false;
      for (let j = 0; j < period; j++) {
        const v = series[i - j];
        if (Number.isFinite(v)) {
          if (!found || v > maxVal) maxVal = v;
          found = true;
        }
      }
      result[i] = found ? maxVal : NaN;
    }
    return result;
  },

  lowest(series, period) {
    const result = new Array(series.length).fill(NaN);
    if (!series || period <= 0) return result;
    for (let i = period - 1; i < series.length; i++) {
      let minVal = Infinity;
      let found = false;
      for (let j = 0; j < period; j++) {
        const v = series[i - j];
        if (Number.isFinite(v)) {
          if (!found || v < minVal) minVal = v;
          found = true;
        }
      }
      result[i] = found ? minVal : NaN;
    }
    return result;
  },

  crossover(s1, s2) {
    const len = Array.isArray(s1) ? s1.length : (Array.isArray(s2) ? s2.length : 0);
    const result = new Array(len).fill(false);
    for (let i = 1; i < len; i++) {
      const s1Prev = typeof s1 === 'number' ? s1 : s1[i - 1];
      const s1Curr = typeof s1 === 'number' ? s1 : s1[i];
      const s2Prev = typeof s2 === 'number' ? s2 : s2[i - 1];
      const s2Curr = typeof s2 === 'number' ? s2 : s2[i];

      if (
        Number.isFinite(s1Prev) && Number.isFinite(s1Curr) &&
        Number.isFinite(s2Prev) && Number.isFinite(s2Curr) &&
        s1Prev <= s2Prev && s1Curr > s2Curr
      ) {
        result[i] = true;
      }
    }
    return result;
  },

  crossunder(s1, s2) {
    const len = Array.isArray(s1) ? s1.length : (Array.isArray(s2) ? s2.length : 0);
    const result = new Array(len).fill(false);
    for (let i = 1; i < len; i++) {
      const s1Prev = typeof s1 === 'number' ? s1 : s1[i - 1];
      const s1Curr = typeof s1 === 'number' ? s1 : s1[i];
      const s2Prev = typeof s2 === 'number' ? s2 : s2[i - 1];
      const s2Curr = typeof s2 === 'number' ? s2 : s2[i];

      if (
        Number.isFinite(s1Prev) && Number.isFinite(s1Curr) &&
        Number.isFinite(s2Prev) && Number.isFinite(s2Curr) &&
        s1Prev >= s2Prev && s1Curr < s2Curr
      ) {
        result[i] = true;
      }
    }
    return result;
  },

  change(series, length = 1) {
    if (!Array.isArray(series)) return NaN;
    const len = Math.max(1, parseInt(length, 10) || 1);
    const result = new Array(series.length).fill(NaN);
    for (let i = len; i < series.length; i++) {
      result[i] = series[i] - series[i - len];
    }
    return result;
  },

  cci(series, period = 20) {
    const result = new Array(series.length).fill(NaN);
    if (!series || series.length < period || period <= 0) return result;
    for (let i = period - 1; i < series.length; i++) {
      let sum = 0;
      let valid = true;
      for (let j = 0; j < period; j++) {
        if (!Number.isFinite(series[i - j])) { valid = false; break; }
        sum += series[i - j];
      }
      if (!valid) continue;
      const mean = sum / period;
      let devSum = 0;
      for (let j = 0; j < period; j++) devSum += Math.abs(series[i - j] - mean);
      const meanDev = devSum / period;
      result[i] = meanDev === 0 ? 0 : (series[i] - mean) / (0.015 * meanDev);
    }
    return result;
  },

  stoch(source, high, low, period = 14) {
    const srcArr = Array.isArray(source) ? source : new Array(high.length).fill(source);
    const result = new Array(srcArr.length).fill(NaN);
    for (let i = period - 1; i < srcArr.length; i++) {
      let hh = -Infinity, ll = Infinity;
      for (let j = 0; j < period; j++) {
        if (high[i - j] > hh) hh = high[i - j];
        if (low[i - j] < ll) ll = low[i - j];
      }
      const diff = hh - ll;
      result[i] = diff === 0 ? 50 : Math.max(0, Math.min(100, ((srcArr[i] - ll) / diff) * 100));
    }
    return result;
  },

  /** Money Flow Index — needs traded volume, so it takes the candle series. */
  mfi(candles, src = null, period = 14) {
    const n = candles ? candles.length : 0;
    const out = new Array(n).fill(NaN);
    if (n < period + 1) return out;

    const tp = new Array(n);
    for (let i = 0; i < n; i++) {
      const c = candles[i];
      if (Array.isArray(src)) tp[i] = Number.isFinite(src[i]) ? src[i] : (c.high + c.low + c.close) / 3;
      else if (typeof src === 'number') tp[i] = src;
      else tp[i] = (c.high + c.low + c.close) / 3;
    }

    const posFlow = new Array(n).fill(0);
    const negFlow = new Array(n).fill(0);
    for (let i = 1; i < n; i++) {
      const flow = tp[i] * (Number.isFinite(candles[i].volume) ? candles[i].volume : 0);
      if (tp[i] > tp[i - 1]) posFlow[i] = flow;
      else if (tp[i] < tp[i - 1]) negFlow[i] = flow;
    }

    for (let i = period; i < n; i++) {
      let pos = 0;
      let neg = 0;
      for (let j = i - period + 1; j <= i; j++) {
        pos += posFlow[j];
        neg += negFlow[j];
      }
      out[i] = neg === 0 ? (pos === 0 ? 50 : 100) : 100 - 100 / (1 + pos / neg);
    }
    return out;
  },

  macd(source, fast = 12, slow = 26, signal = 9) {
    const fastEma = this.ema(source, fast);
    const slowEma = this.ema(source, slow);
    const macdLine = fastEma.map((f, i) => f - slowEma[i]);
    const signalLine = this.ema(macdLine, signal);
    const hist = macdLine.map((m, i) => m - signalLine[i]);
    return [macdLine, signalLine, hist];
  },

  dmi(candles, len = 14, smooth = 14) {
    const n = candles ? candles.length : 0;
    const diplus = new Array(n).fill(NaN);
    const diminus = new Array(n).fill(NaN);
    const adxArr = new Array(n).fill(NaN);
    if (n < len + 1 || len <= 0) return [diplus, diminus, adxArr];

    const tr = new Array(n).fill(0);
    const plusDM = new Array(n).fill(0);
    const minusDM = new Array(n).fill(0);
    for (let i = 1; i < n; i++) {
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
    for (let i = 1; i <= len; i++) {
      sTR += tr[i];
      sPlus += plusDM[i];
      sMinus += minusDM[i];
    }

    const smoothLen = Math.max(1, smooth || len);
    let dxSum = 0;
    let dxCount = 0;
    let adx = 0;

    const record = (idx) => {
      const pDI = sTR === 0 ? 0 : (sPlus / sTR) * 100;
      const mDI = sTR === 0 ? 0 : (sMinus / sTR) * 100;
      const diSum = pDI + mDI;
      const dx = diSum === 0 ? 0 : (Math.abs(pDI - mDI) / diSum) * 100;
      dxCount++;
      if (dxCount <= smoothLen) {
        dxSum += dx;
        adx = dxSum / dxCount;
      } else {
        adx = (adx * (smoothLen - 1) + dx) / smoothLen;
      }
      diplus[idx] = pDI;
      diminus[idx] = mDI;
      adxArr[idx] = adx;
    };

    record(len);
    for (let i = len + 1; i < n; i++) {
      sTR = sTR - sTR / len + tr[i];
      sPlus = sPlus - sPlus / len + plusDM[i];
      sMinus = sMinus - sMinus / len + minusDM[i];
      record(i);
    }

    return [diplus, diminus, adxArr];
  },

  accdist(candles) {
    if (!candles || candles.length === 0) return [];
    let ad = 0;
    const out = new Array(candles.length);
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const range = c.high - c.low;
      const mfm = range === 0 ? 0 : ((c.close - c.low) - (c.high - c.close)) / range;
      ad += mfm * (Number.isFinite(c.volume) ? c.volume : 1);
      out[i] = ad;
    }
    return out;
  },

  cross(s1, s2) {
    const r1 = this.crossover(s1, s2);
    const r2 = this.crossunder(s1, s2);
    return r1.map((v, i) => v || r2[i]);
  },

  _op(a, op, b) {
    const isArrA = Array.isArray(a);
    const isArrB = Array.isArray(b);
    if (!isArrA && !isArrB) {
      if (op === '==') return a === b;
      if (op === '!=') return a !== b;
      if (op === '&&') return Boolean(a && b);
      if (op === '||') return Boolean(a || b);
      const na = typeof a === 'boolean' ? (a ? 1 : 0) : a;
      const nb = typeof b === 'boolean' ? (b ? 1 : 0) : b;
      switch (op) {
        case '+': return na + nb;
        case '-': return na - nb;
        case '*': return na * nb;
        case '/': return nb === 0 ? NaN : na / nb;
        case '%': return na % nb;
        case '>': return na > nb;
        case '<': return na < nb;
        case '>=': return na >= nb;
        case '<=': return na <= nb;
        default: return NaN;
      }
    }
    const len = isArrA ? a.length : b.length;
    const res = new Array(len);
    for (let i = 0; i < len; i++) {
      const rawA = isArrA ? a[i] : a;
      const rawB = isArrB ? b[i] : b;
      if (rawA === undefined || rawB === undefined) {
        res[i] = op === '==' ? rawA === rawB : (op === '!=' ? rawA !== rawB : NaN);
        continue;
      }
      if (op === '==') {
        res[i] = rawA === rawB;
        continue;
      }
      if (op === '!=') {
        res[i] = rawA !== rawB;
        continue;
      }
      if (op === '&&' || op === '||') {
        res[i] = op === '&&' ? Boolean(rawA && rawB) : Boolean(rawA || rawB);
        continue;
      }
      const na = typeof rawA === 'boolean' ? (rawA ? 1 : 0) : rawA;
      const nb = typeof rawB === 'boolean' ? (rawB ? 1 : 0) : rawB;
      if ((typeof na === 'number' && Number.isNaN(na)) || (typeof nb === 'number' && Number.isNaN(nb))) {
        res[i] = NaN;
        continue;
      }
      switch (op) {
        case '+': res[i] = na + nb; break;
        case '-': res[i] = na - nb; break;
        case '*': res[i] = na * nb; break;
        case '/': res[i] = nb === 0 ? NaN : na / nb; break;
        case '%': res[i] = na % nb; break;
        case '>': res[i] = na > nb; break;
        case '<': res[i] = na < nb; break;
        case '>=': res[i] = na >= nb; break;
        case '<=': res[i] = na <= nb; break;
        default: res[i] = NaN;
      }
    }
    return res;
  },

  _iff(cond, a, b) {
    const isArrC = Array.isArray(cond);
    const isArrA = Array.isArray(a);
    const isArrB = Array.isArray(b);
    if (!isArrC && !isArrA && !isArrB) {
      return cond ? a : b;
    }
    const len = isArrC ? cond.length : (isArrA ? a.length : b.length);
    const res = new Array(len);
    for (let i = 0; i < len; i++) {
      const c = isArrC ? cond[i] : cond;
      const va = isArrA ? a[i] : a;
      const vb = isArrB ? b[i] : b;
      res[i] = c ? va : vb;
    }
    return res;
  },

  /** Element-wise application for series arguments (math.max(close, open) etc.). */
  _zip(a, b, fn) {
    const arrA = Array.isArray(a);
    const arrB = Array.isArray(b);
    if (!arrA && !arrB) return fn(a, b);
    const n = arrA ? a.length : b.length;
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = fn(arrA ? a[i] : a, arrB ? b[i] : b);
    return out;
  },

  _map1(a, fn) {
    if (!Array.isArray(a)) return fn(a);
    return a.map((v) => fn(v));
  },

  _ref(series, offset = 1) {
    if (!Array.isArray(series)) return series;
    const parsed = parseInt(offset, 10);
    const off = Math.max(0, Number.isNaN(parsed) ? 1 : parsed);
    const res = new Array(series.length).fill(NaN);
    for (let i = off; i < series.length; i++) {
      res[i] = series[i - off];
    }
    return res;
  },

  _not(series) {
    if (Array.isArray(series)) {
      return series.map((v) => !v);
    }
    return !series;
  }
};

class PineEngine {
  constructor() {
    this._worker = null;
    this._workerUrl = null;
    this._reqCounter = 0;
    this._pending = new Map();
  }

  /** Strip // line comments only when outside string literals. */
  _stripCommentOutsideStrings(line) {
    let quote = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quote) {
        if (ch === '\\') { i++; continue; }
        if (ch === quote) quote = null;
      } else {
        if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '/' && line[i + 1] === '/') {
          return line.slice(0, i).trim();
        }
      }
    }
    return line.trim();
  }

  /** Replace string literals with __STR_N__ placeholders so regexes never touch string contents. */
  _maskStrings(str) {
    const strings = [];
    let masked = '';
    let i = 0;
    while (i < str.length) {
      const ch = str[i];
      if (ch === '"' || ch === "'") {
        const q = ch;
        let lit = ch;
        i++;
        while (i < str.length) {
          const c = str[i];
          lit += c;
          i++;
          if (c === '\\' && i < str.length) {
            lit += str[i++];
            continue;
          }
          if (c === q) break;
        }
        const token = `__STR_${strings.length}__`;
        strings.push(lit);
        masked += token;
      } else {
        masked += ch;
        i++;
      }
    }
    return { masked, strings };
  }

  _unmaskStrings(str, strings) {
    if (!strings || strings.length === 0) return str;
    return str.replace(/__STR_(\d+)__/g, (m, idx) => {
      const i = parseInt(idx, 10);
      return i >= 0 && i < strings.length ? strings[i] : m;
    });
  }

  /**
   * Parse and compile Pine Script into an executable sandboxed descriptor
   */
  compile(pineCode) {
    const lines = String(pineCode || '').split('\n');
    let title = 'Custom Pine Indicator';
    let overlay = true;

    // 1. Parse header indicator(...)
    for (const rawLine of lines) {
      const trimmed = this._stripCommentOutsideStrings(rawLine);
      if (trimmed.startsWith('indicator(') || trimmed.startsWith('study(')) {
        const titleMatch = trimmed.match(/(?:title\s*=\s*)?["']([^"']+)["']/);
        if (titleMatch) title = titleMatch[1];
        if (/overlay\s*=\s*false\b/.test(trimmed)) {
          overlay = false;
        } else if (/overlay\s*=\s*true\b/.test(trimmed)) {
          overlay = true;
        }
      }
    }

    // 2. Pre-process: strip comments outside quotes & join multi-line statements (quote-aware)
    const joinedLines = [];
    let buffer = '';
    for (const rawLine of lines) {
      const trimmed = this._stripCommentOutsideStrings(rawLine);
      if (!trimmed) continue;
      buffer = buffer ? `${buffer} ${trimmed}` : trimmed;

      let openCount = 0;
      let quote = null;
      for (let i = 0; i < buffer.length; i++) {
        const ch = buffer[i];
        if (quote) {
          if (ch === '\\') { i++; continue; }
          if (ch === quote) quote = null;
          continue;
        }
        if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '(' || ch === '[') {
          openCount++;
        } else if (ch === ')' || ch === ']') {
          openCount--;
        }
      }
      if (openCount <= 0 && !buffer.endsWith(',')) {
        joinedLines.push(buffer);
        buffer = '';
      }
    }
    if (buffer) joinedLines.push(buffer);

    const declaredVars = new Set([
      'open', 'high', 'low', 'close', 'volume', 'time',
      'hl2', 'hlc3', 'ohlc4', 'bar_index',
      'plotsList', 'shapesList', 'hlinesList', 'math', 'array',
      'color', 'shape', 'location', 'size', 'plot', 'plotshape', 'hline',
      'na', 'nz', 'input', 'input_int', 'input_float', 'input_source',
      'input_color', 'input_bool', 'input_string', 'accdist',
      'alertcondition', 'bgcolor'
    ]);

    const bodyLines = [];
    for (const rawStmt of joinedLines) {
      if (rawStmt.startsWith('indicator(') || rawStmt.startsWith('study(')) continue;

      const { masked, strings } = this._maskStrings(rawStmt);
      let l = masked;

      // Replace logical operators (strings are masked)
      l = l.replace(/\b(and|or|not)\b/g, (match, op) => {
        if (op === 'and') return '&&';
        if (op === 'or') return '||';
        if (op === 'not') return '!';
        return match;
      });

      // Replace Pine input calls & strip keyword-only input metadata (group=..., minval=..., etc.)
      l = l.replace(/\binput\.(int|float|source|color|bool|string)\s*\(/g, 'input_$1(');
      l = l.replace(/\b(input(?:_(?:int|float|source|color|bool|string))?)\s*\(([^()]*)\)/g, (m, fnName, argsStr) => {
        const parts = this._splitArgs(argsStr);
        if (parts.length === 0) return m;
        let defArg = parts[0];
        const defKw = parts.find((p) => /^defval\s*=(?!=)/.test(p));
        if (defKw) defArg = defKw.replace(/^defval\s*=\s*/, '').trim();
        else if (/^[a-zA-Z_][a-zA-Z0-9_]*\s*=(?!=)/.test(defArg)) {
          defArg = defArg.replace(/^[a-zA-Z_][a-zA-Z0-9_]*\s*=\s*/, '').trim();
        }
        return `${fnName}(${defArg})`;
      });

      // Handle atr, mfi, dmi with candles parameter
      l = l.replace(/\bta\.atr\s*\(/g, 'PineRuntime.atr(candles, ')
           .replace(/(?<!\.)\batr\s*\(/g, 'PineRuntime.atr(candles, ')
           .replace(/\bta\.mfi\s*\(/g, 'PineRuntime.mfi(candles, ')
           .replace(/\bta\.dmi\s*\(/g, 'PineRuntime.dmi(candles, ')
           .replace(/(?<!\.)\bdmi\s*\(/g, 'PineRuntime.dmi(candles, ')
           .replace(/\bta\.accdist\b/g, 'accdist');

      // Replace styles
      l = l.replace(/\bhline\.style_([a-zA-Z0-9_]+)\b/g, '"$1"')
           .replace(/\bplot\.style_([a-zA-Z0-9_]+)\b/g, '"$1"');

      // Replace ta. methods & v4 functions without ta. prefix
      l = l.replace(/\bta\.([a-zA-Z0-9_]+)\s*\(/g, 'PineRuntime.$1(');
      l = l.replace(/(?<!\.)\b(sma|ema|rsi|macd|crossover|crossunder|cross|highest|lowest|change|cci|stoch)\s*\(/g, 'PineRuntime.$1(')
           .replace(/(?<!\.)\bmfi\s*\(/g, 'PineRuntime.mfi(candles, ');

      // Transform plot, plotshape, hline keyword args & inline expressions
      l = l.replace(/^(plot|plotshape|hline)\s*\(([\s\S]*)\)$/, (match, fnName, argsStr) => {
        const parts = this._splitArgs(argsStr);
        if (!parts.length) return match;
        const firstArg = this._transformMaskedExpression(parts[0]);
        if (parts.length === 1) return `${fnName}(${firstArg})`;

        const opts = [];
        parts.slice(1).forEach((r) => {
          const kwMatch = r.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=(?!=)\s*([\s\S]+)$/);
          if (kwMatch) {
            const k = kwMatch[1];
            const v = this._transformMaskedExpression(kwMatch[2]);
            opts.push(`${k}: ${v}`);
          } else if (/^__STR_\d+__$/.test(r)) {
            opts.push(`title: ${r}`);
          } else if (r.includes('shape.')) {
            opts.push(`style: ${r}`);
          } else if (r.includes('location.')) {
            opts.push(`location: ${r}`);
          } else if (r.includes('color.') || r.toLowerCase().includes('color')) {
            opts.push(`color: ${this._transformMaskedExpression(r)}`);
          } else {
            opts.push(`title: ${this._transformMaskedExpression(r)}`);
          }
        });
        return `${fnName}(${firstArg}, { ${opts.join(', ')} })`;
      });

      // Handle reassignments `:=` to `=`
      const isReassignment = l.includes(':=');
      l = l.replace(/:=/g, '=');

      // Handle destructuring assignments: `[a, b, c] = expr`
      const destructMatch = l.match(/^(?:(?:var|let|const)\s+)?\[([^\]]+)\]\s*=(?!=)\s*([\s\S]+)$/);
      if (destructMatch) {
        const vars = destructMatch[1].split(',').map((v) => v.trim()).filter((v) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(v));
        const allDeclared = vars.length > 0 && vars.every((v) => declaredVars.has(v));
        vars.forEach((v) => declaredVars.add(v));
        const rhs = destructMatch[2].trim();
        const txRhs = (!rhs.startsWith('input') && !/^__STR_\d+__$/.test(rhs))
          ? this._transformMaskedExpression(rhs)
          : rhs;
        const prefix = (!allDeclared && !isReassignment && !/^(?:var|let|const)\s+/.test(l)) ? 'let ' : '';
        l = `${prefix}[${destructMatch[1]}] = ${txRhs}`;
      } else {
        // Single identifier assignment: `varName = expr`
        const assignMatch = l.match(/^((?:(?:var|let|const)\s+)?)([a-zA-Z_][a-zA-Z0-9_]*)\s*=(?!=)\s*([\s\S]+)$/);
        if (assignMatch) {
          let declKw = assignMatch[1];
          const varName = assignMatch[2];
          const rhs = assignMatch[3].trim();
          if (!declKw && !declaredVars.has(varName) && !isReassignment) {
            declKw = 'let ';
            declaredVars.add(varName);
          } else if (declKw) {
            declaredVars.add(varName);
          }
          const txRhs = (!rhs.startsWith('input') && !/^__STR_\d+__$/.test(rhs))
            ? this._transformMaskedExpression(rhs)
            : rhs;
          l = `${declKw}${varName} = ${txRhs}`;
        }
      }

      bodyLines.push(this._unmaskStrings(l, strings));
    }

    const bodyCode = bodyLines.join('\n');
    const usesAccdist = /\baccdist\b/.test(bodyCode);

    // 3. Build JavaScript code from Pine Script
    const jsCode = `
      const n = candles.length;
      const open = candles.map(c => c.open);
      const high = candles.map(c => c.high);
      const low = candles.map(c => c.low);
      const close = candles.map(c => c.close);
      const volume = candles.map(c => c.volume);
      const time = candles.map(c => c.time);
      const hl2 = candles.map(c => (c.high + c.low) / 2);
      const hlc3 = candles.map(c => (c.high + c.low + c.close) / 3);
      const ohlc4 = candles.map(c => (c.open + c.high + c.low + c.close) / 4);

      const plotsList = [];
      const shapesList = [];
      const hlinesList = [];

      function plot(series, options = {}) {
        let title = "Plot";
        let color = "#2962FF";
        let linewidth = 2;
        if (typeof options === "string") {
          title = options;
        } else if (typeof options === "object" && options !== null) {
          title = options.title || options.arg || title;
          color = options.color || color;
          linewidth = options.linewidth || linewidth;
        }
        plotsList.push({ series, title, color, linewidth });
      }

      function plotshape(condition, options = {}) {
        let title = "Signal";
        let color = "#00E676";
        let style = "triangleup";
        let location = "belowbar";
        if (typeof options === "object" && options !== null) {
          title = options.title || options.arg || title;
          color = options.color || color;
          style = options.style || style;
          location = options.location || location;
        }
        shapesList.push({ condition, title, color, style, location });
      }

      function hline(price, options = {}) {
        let title = "HLine";
        let color = "#787B86";
        if (typeof options === "string") {
          title = options;
        } else if (typeof options === "object" && options !== null) {
          title = options.title || options.arg || title;
          color = options.color || color;
        }
        hlinesList.push({ price, title, color });
      }

      function input(defVal) { return defVal; }
      const input_int = (d) => d;
      const input_float = (d) => d;
      const input_source = (d) => d;
      const input_color = (d) => d;
      const input_bool = (d) => d;
      const input_string = (d) => d;
      const na = NaN;
      const nz = (x, y = 0) => {
        if (Array.isArray(x)) {
          const out = new Array(x.length);
          const isArrY = Array.isArray(y);
          for (let i = 0; i < x.length; i++) {
            const v = x[i];
            const bad = v === undefined || v === null || (typeof v === 'number' && Number.isNaN(v));
            out[i] = bad ? (isArrY ? y[i] : y) : v;
          }
          return out;
        }
        return (x === undefined || x === null || (typeof x === 'number' && Number.isNaN(x))) ? y : x;
      };
      const alertcondition = () => {};
      const bgcolor = () => {};
      const bar_index = candles.map((_, i) => i);
      ${usesAccdist ? 'const accdist = PineRuntime.accdist(candles);' : ''}
      const color = {
        red: '#FF5252',
        green: '#4CAF50',
        blue: '#2196F3',
        orange: '#FF9800',
        purple: '#9C27B0',
        white: '#FFFFFF',
        black: '#000000',
        yellow: '#FFEB3B',
        gray: '#787B86',
        new: (c) => c
      };
      const shape = {
        triangleup: 'triangleup',
        triangledown: 'triangledown',
        cross: 'cross',
        circle: 'circle'
      };
      const location = {
        top: 'abovebar',
        bottom: 'belowbar',
        abovebar: 'abovebar',
        belowbar: 'belowbar'
      };
      const size = {
        small: 'small',
        normal: 'normal',
        large: 'large',
        tiny: 'tiny',
        huge: 'huge'
      };
      const math = {
        abs: (a) => PineRuntime._map1(a, Math.abs),
        max: (a, b) => PineRuntime._zip(a, b, Math.max),
        min: (a, b) => PineRuntime._zip(a, b, Math.min),
        sqrt: (a) => PineRuntime._map1(a, Math.sqrt),
        round: (a) => PineRuntime._map1(a, Math.round),
        floor: (a) => PineRuntime._map1(a, Math.floor),
        ceil: (a) => PineRuntime._map1(a, Math.ceil),
        log: (a) => PineRuntime._map1(a, Math.log),
        pow: (a, b) => PineRuntime._zip(a, b, Math.pow),
        sum: (val, len = 14) => {
          if (!Array.isArray(val)) return val * len;
          const out = new Array(val.length).fill(NaN);
          let acc = 0;
          for (let i = 0; i < val.length; i++) {
            const v = Number.isFinite(val[i]) ? val[i] : 0;
            acc += v;
            if (i >= len) acc -= Number.isFinite(val[i - len]) ? val[i - len] : 0;
            if (i >= len - 1) out[i] = acc;
          }
          return out;
        }
      };
      const array = {
        new_float: (sz = 0, initial_value = 0) => new Array(sz).fill(initial_value),
        new_int: (sz = 0, initial_value = 0) => new Array(sz).fill(initial_value),
        new_bool: (sz = 0, initial_value = false) => new Array(sz).fill(initial_value),
        set: (arr, index, value) => { if (arr) arr[index] = value; },
        get: (arr, index) => (arr ? arr[index] : 0),
        push: (arr, value) => { if (arr) arr.push(value); },
        size: (arr) => (arr ? arr.length : 0),
        clear: (arr) => { if (arr) arr.length = 0; }
      };
${bodyCode}
      return {
        plots: plotsList,
        shapes: shapesList,
        hlines: hlinesList,
        overlay: ${overlay},
        title: ${JSON.stringify(title)}
      };
    `;

    try {
      // Syntax-validate transpiled code without executing it on the main thread
      new Function('candles', 'PineRuntime', '"use strict";\n' + jsCode);
      return {
        success: true,
        title,
        overlay,
        jsCode
      };
    } catch (err) {
      console.error('[PineEngine] Compilation error:', err);
      return {
        success: false,
        error: err.message
      };
    }
  }

  /** Split a Pine argument list on top-level commas (quotes, parens and braces aware). */
  _splitArgs(str) {
    const parts = [];
    let cur = '';
    let depth = 0;
    let quote = null;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (quote) {
        cur += ch;
        if (ch === quote && str[i - 1] !== '\\') quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        cur += ch;
        continue;
      }
      if (ch === '(' || ch === '[' || ch === '{') depth++;
      else if (ch === ')' || ch === ']' || ch === '}') depth--;
      if (ch === ',' && depth === 0) {
        parts.push(cur.trim());
        cur = '';
        continue;
      }
      cur += ch;
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts;
  }

  transformPineExpression(expr) {
    if (!expr) return expr;
    const { masked, strings } = this._maskStrings(expr);
    const transformed = this._transformMaskedExpression(masked);
    return this._unmaskStrings(transformed, strings);
  }

  _transformMaskedExpression(expr) {
    if (!expr) return expr;
    expr = expr.trim();
    if (expr.endsWith(';')) expr = expr.slice(0, -1).trim();

    // 1. Bracket series offset: close[1] -> PineRuntime._ref(close, 1) (strings are masked)
    expr = expr.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\[\s*(\d+|[a-zA-Z_][a-zA-Z0-9_]*)\s*\]/g, 'PineRuntime._ref($1, $2)');

    // 2. Tokenize expression
    const tokens = [];
    let mutated = false;
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (/\s/.test(ch)) { i++; continue; }

      // Strings (if unmasked)
      if (ch === '"' || ch === "'") {
        const q = ch;
        let str = ch;
        i++;
        while (i < expr.length && expr[i] !== q) {
          if (expr[i] === '\\' && i + 1 < expr.length) { str += expr[i++]; }
          str += expr[i++];
        }
        if (i < expr.length) str += expr[i++];
        tokens.push({ type: 'LITERAL', val: str });
        continue;
      }

      // 2-character operators
      const two = expr.slice(i, i + 2);
      if (['==', '!=', '>=', '<=', '&&', '||'].includes(two)) {
        tokens.push({ type: 'OP', val: two });
        i += 2;
        continue;
      }

      // Word operators
      const remaining = expr.slice(i);
      const wordOpMatch = remaining.match(/^(and|or|not)\b/);
      if (wordOpMatch) {
        const op = wordOpMatch[1] === 'and' ? '&&' : (wordOpMatch[1] === 'or' ? '||' : '!');
        tokens.push({ type: 'OP', val: op });
        i += wordOpMatch[0].length;
        continue;
      }

      // Single character operators & grouping
      if (['+', '-', '*', '/', '%', '>', '<', '?', ':', '!', '(', ')', ','].includes(ch)) {
        tokens.push({ type: (ch === '(' || ch === ')' || ch === ',') ? 'PUNCT' : 'OP', val: ch });
        i++;
        continue;
      }

      // Identifiers & Function calls
      const idMatch = remaining.match(/^[a-zA-Z_][a-zA-Z0-9_.]*/);
      if (idMatch) {
        const idStr = idMatch[0];
        i += idStr.length;
        if (i < expr.length && expr[i] === '(') {
          let depth = 1;
          let inner = '';
          let quote = null;
          i++;
          while (i < expr.length && depth > 0) {
            const c = expr[i++];
            if (quote) {
              inner += c;
              if (c === '\\' && i < expr.length) { inner += expr[i++]; continue; }
              if (c === quote) quote = null;
              continue;
            }
            if (c === '"' || c === "'") {
              quote = c;
              inner += c;
              continue;
            }
            if (c === '(') depth++;
            else if (c === ')') {
              depth--;
              if (depth === 0) break;
            }
            inner += c;
          }
          const args = this._splitArgs(inner).map((a) => this._transformMaskedExpression(a));
          const rebuilt = `${idStr}(${args.join(', ')})`;
          if (rebuilt !== `${idStr}(${inner})`) mutated = true;
          tokens.push({ type: 'LITERAL', val: rebuilt });
        } else {
          tokens.push({ type: 'IDENT', val: idStr });
        }
        continue;
      }

      // Numbers
      const numMatch = remaining.match(/^[0-9]+(?:\.[0-9]+)?/);
      if (numMatch) {
        tokens.push({ type: 'LITERAL', val: numMatch[0] });
        i += numMatch[0].length;
        continue;
      }

      // Catch-all
      tokens.push({ type: 'LITERAL', val: ch });
      i++;
    }

    const hasVectorOp = tokens.some((t) => t.type === 'OP' && ['+', '-', '*', '/', '%', '>', '<', '>=', '<=', '==', '!=', '&&', '||', '?', '!'].includes(t.val));
    if (!hasVectorOp) {
      return mutated ? tokens.map((t) => t.val).join(' ') : expr;
    }

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseTernary = () => {
      const left = parseOr();
      if (peek() && peek().val === '?') {
        consume();
        const trueBranch = parseTernary();
        if (peek() && peek().val === ':') {
          consume();
          const falseBranch = parseTernary();
          return `PineRuntime._iff(${left}, ${trueBranch}, ${falseBranch})`;
        }
      }
      return left;
    };

    const parseOr = () => {
      let left = parseAnd();
      while (peek() && peek().val === '||') {
        consume();
        const right = parseAnd();
        left = `PineRuntime._op(${left}, '||', ${right})`;
      }
      return left;
    };

    const parseAnd = () => {
      let left = parseEquality();
      while (peek() && peek().val === '&&') {
        consume();
        const right = parseEquality();
        left = `PineRuntime._op(${left}, '&&', ${right})`;
      }
      return left;
    };

    const parseEquality = () => {
      let left = parseRelational();
      while (peek() && (peek().val === '==' || peek().val === '!=')) {
        const op = consume().val;
        const right = parseRelational();
        left = `PineRuntime._op(${left}, '${op}', ${right})`;
      }
      return left;
    };

    const parseRelational = () => {
      let left = parseAddSub();
      while (peek() && ['>', '<', '>=', '<='].includes(peek().val)) {
        const op = consume().val;
        const right = parseAddSub();
        left = `PineRuntime._op(${left}, '${op}', ${right})`;
      }
      return left;
    };

    const parseAddSub = () => {
      let left = parseMulDiv();
      while (peek() && (peek().val === '+' || peek().val === '-')) {
        const op = consume().val;
        const right = parseMulDiv();
        left = `PineRuntime._op(${left}, '${op}', ${right})`;
      }
      return left;
    };

    const parseMulDiv = () => {
      let left = parseUnary();
      while (peek() && (peek().val === '*' || peek().val === '/' || peek().val === '%')) {
        const op = consume().val;
        const right = parseUnary();
        left = `PineRuntime._op(${left}, '${op}', ${right})`;
      }
      return left;
    };

    const parseUnary = () => {
      if (peek() && peek().val === '!') {
        consume();
        return `PineRuntime._not(${parseUnary()})`;
      }
      if (peek() && peek().val === '-') {
        consume();
        return `PineRuntime._op(0, '-', ${parseUnary()})`;
      }
      if (peek() && peek().val === '+') {
        consume();
        return parseUnary();
      }
      return parsePrimary();
    };

    const parsePrimary = () => {
      const t = peek();
      if (!t) return '0';
      if (t.val === '(') {
        consume();
        const inner = parseTernary();
        if (peek() && peek().val === ')') consume();
        return inner;
      }
      consume();
      return t.val;
    };

    try {
      return parseTernary();
    } catch (e) {
      return expr;
    }
  }

  _buildWorkerSource() {
    const runtimeMembers = Object.entries(PineRuntime)
      .map(([k, fn]) => {
        const src = fn.toString();
        return src.startsWith('function') ? `${k}: ${src}` : src;
      })
      .join(',\n');

    return `
      const PineRuntime = {\n${runtimeMembers}\n};
      self.onmessage = function(e) {
        const { id, jsCode, candles } = e.data;
        try {
          const fn = new Function(
            'candles', 'PineRuntime',
            'fetch', 'XMLHttpRequest', 'WebSocket', 'importScripts', 'Worker', 'postMessage',
            '"use strict";\\n' + jsCode
          );
          const result = fn(candles, PineRuntime, undefined, undefined, undefined, undefined, undefined, undefined);
          self.postMessage({ id, ok: true, result });
        } catch (err) {
          self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
        }
      };
    `;
  }

  _ensureWorker() {
    if (this._worker) return this._worker;
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      throw new Error('Web Worker სენდბოქსი მიუწვდომელია ამ გარემოში');
    }
    if (!this._workerUrl) {
      const blob = new Blob([this._buildWorkerSource()], { type: 'application/javascript' });
      this._workerUrl = URL.createObjectURL(blob);
    }
    const worker = new Worker(this._workerUrl);
    worker.onmessage = (e) => {
      const { id, ok, result, error } = e.data || {};
      const entry = this._pending.get(id);
      if (!entry) return;
      this._pending.delete(id);
      clearTimeout(entry.timer);
      if (ok) entry.resolve(result);
      else entry.reject(new Error(error || 'Pine Script runtime error'));
    };
    worker.onerror = (err) => {
      const msg = (err && err.message) ? err.message : 'Worker error';
      this._rejectAllPending(new Error(msg));
      this._resetWorker();
    };
    this._worker = worker;
    return worker;
  }

  _resetWorker() {
    if (this._worker) {
      try { this._worker.terminate(); } catch {}
      this._worker = null;
    }
  }

  _rejectAllPending(err) {
    this._pending.forEach((entry) => {
      clearTimeout(entry.timer);
      entry.reject(err);
    });
    this._pending.clear();
  }

  _runInSandbox(jsCode, candles, timeoutMs = 3000) {
    return new Promise((resolve, reject) => {
      let worker;
      try {
        worker = this._ensureWorker();
      } catch (err) {
        reject(err);
        return;
      }

      const id = ++this._reqCounter;
      const timer = setTimeout(() => {
        if (!this._pending.has(id)) return;
        this._pending.delete(id);
        this._resetWorker();
        const timeoutErr = new Error(`Pine Script-ის შესრულება შეჩერდა (${timeoutMs}ms ლიმიტი - უსასრულო ციკლი?)`);
        this._rejectAllPending(timeoutErr);
        reject(timeoutErr);
      }, timeoutMs);

      this._pending.set(id, { resolve, reject, timer });
      try {
        worker.postMessage({ id, jsCode, candles });
      } catch (err) {
        this._pending.delete(id);
        clearTimeout(timer);
        reject(err);
      }
    });
  }

  /**
   * Execute compiled Pine Script in isolated Web Worker sandbox on candlestick series
   */
  async execute(compiledScript, candles, timeoutMs = 3000) {
    if (!compiledScript || !compiledScript.success || !compiledScript.jsCode) return null;
    try {
      const result = await this._runInSandbox(compiledScript.jsCode, candles, timeoutMs);
      if (!result) return null;

      // Format plot series into [{time, value}]
      const formattedPlots = (result.plots || []).map((p) => {
        const seriesData = [];
        if (Array.isArray(p.series)) {
          for (let i = 0; i < candles.length; i++) {
            const val = p.series[i];
            if (val !== undefined && val !== null && !isNaN(val)) {
              seriesData.push({ time: candles[i].time, value: val });
            }
          }
        } else if (typeof p.series === 'number' && Number.isFinite(p.series)) {
          for (let i = 0; i < candles.length; i++) {
            seriesData.push({ time: candles[i].time, value: p.series });
          }
        }
        return {
          title: p.title,
          color: p.color,
          linewidth: p.linewidth,
          data: seriesData
        };
      });

      // Format shape markers
      const markers = [];
      (result.shapes || []).forEach((s) => {
        if (Array.isArray(s.condition)) {
          let lwShape = 'arrowDown';
          if (s.style === 'triangleup') lwShape = 'arrowUp';
          else if (s.style === 'triangledown') lwShape = 'arrowDown';
          else if (s.style === 'cross' || s.style === 'circle') lwShape = 'circle';

          for (let i = 0; i < candles.length; i++) {
            if (s.condition[i]) {
              markers.push({
                time: candles[i].time,
                position: s.location === 'belowbar' ? 'belowBar' : 'aboveBar',
                color: s.color,
                shape: lwShape,
                text: s.title
              });
            }
          }
        }
      });

      return {
        title: result.title,
        overlay: result.overlay,
        plots: formattedPlots,
        markers,
        hlines: result.hlines || []
      };
    } catch (e) {
      console.error('[PineEngine] Runtime execution error:', e);
      if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
        window.showToast('Pine Script შეცდომა', e.message || 'სკრიპტის შესრულება ვერ მოხერხდა', 'error');
      }
      return null;
    }
  }
}

window.PineEngine = PineEngine;
window.pineEngine = new PineEngine();
window.PineRuntime = PineRuntime;
