/**
 * In-Browser Pine Script Interpreter & Compiler.
 * Translates Pine Script (v4/v5) syntax into lightning-fast JavaScript series calculations.
 * Executes on TradingView Lightweight Charts with zero latency.
 */

/**
 * Built-in Pine Runtime functions for array/series calculations
 */
const PineRuntime = {
  sma(series, period) {
    const result = new Array(series.length).fill(NaN);
    if (!series || series.length < period) return result;
    let firstValid = -1;
    for (let i = 0; i < series.length; i++) {
      if (!isNaN(series[i])) { firstValid = i; break; }
    }
    if (firstValid === -1 || series.length - firstValid < period) return result;

    let sum = 0;
    for (let i = firstValid; i < firstValid + period; i++) sum += series[i];
    result[firstValid + period - 1] = sum / period;

    for (let i = firstValid + period; i < series.length; i++) {
      sum += series[i] - series[i - period];
      result[i] = sum / period;
    }
    return result;
  },

  ema(series, period) {
    const result = new Array(series.length).fill(NaN);
    if (!series || series.length < period) return result;
    let firstValid = -1;
    for (let i = 0; i < series.length; i++) {
      if (!isNaN(series[i])) { firstValid = i; break; }
    }
    if (firstValid === -1 || series.length - firstValid < period) return result;

    const k = 2 / (period + 1);
    let sum = 0;
    for (let i = firstValid; i < firstValid + period; i++) sum += series[i];
    let ema = sum / period;
    result[firstValid + period - 1] = ema;

    for (let i = firstValid + period; i < series.length; i++) {
      ema = series[i] * k + ema * (1 - k);
      result[i] = ema;
    }
    return result;
  },

  rsi(series, period = 14) {
    const result = new Array(series.length).fill(NaN);
    if (!series || series.length < period + 1) return result;

    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 1; i <= period; i++) {
      const chg = series[i] - series[i - 1];
      if (chg > 0) avgGain += chg;
      else avgLoss += Math.abs(chg);
    }
    avgGain /= period;
    avgLoss /= period;
    result[period] = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));

    for (let i = period + 1; i < series.length; i++) {
      const chg = series[i] - series[i - 1];
      const gain = chg > 0 ? chg : 0;
      const loss = chg < 0 ? Math.abs(chg) : 0;
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      result[i] = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));
    }
    return result;
  },

  atr(candles, period = 14) {
    const result = new Array(candles.length).fill(NaN);
    if (!candles || candles.length < period + 1) return result;

    const tr = [];
    for (let i = 1; i < candles.length; i++) {
      const val = Math.max(
        candles[i].high - candles[i].low,
        Math.abs(candles[i].high - candles[i - 1].close),
        Math.abs(candles[i].low - candles[i - 1].close)
      );
      tr.push(val);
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
    for (let i = period - 1; i < series.length; i++) {
      let maxVal = -Infinity;
      for (let j = 0; j < period; j++) {
        if (series[i - j] > maxVal) maxVal = series[i - j];
      }
      result[i] = maxVal;
    }
    return result;
  },

  lowest(series, period) {
    const result = new Array(series.length).fill(NaN);
    for (let i = period - 1; i < series.length; i++) {
      let minVal = Infinity;
      for (let j = 0; j < period; j++) {
        if (series[i - j] < minVal) minVal = series[i - j];
      }
      result[i] = minVal;
    }
    return result;
  },

  crossover(s1, s2) {
    const result = new Array(s1.length).fill(false);
    for (let i = 1; i < s1.length; i++) {
      const s1Prev = s1[i - 1];
      const s1Curr = s1[i];
      const s2Prev = typeof s2 === 'number' ? s2 : s2[i - 1];
      const s2Curr = typeof s2 === 'number' ? s2 : s2[i];

      if (s1Prev <= s2Prev && s1Curr > s2Curr) {
        result[i] = true;
      }
    }
    return result;
  },

  crossunder(s1, s2) {
    const result = new Array(s1.length).fill(false);
    for (let i = 1; i < s1.length; i++) {
      const s1Prev = s1[i - 1];
      const s1Curr = s1[i];
      const s2Prev = typeof s2 === 'number' ? s2 : s2[i - 1];
      const s2Curr = typeof s2 === 'number' ? s2 : s2[i];

      if (s1Prev >= s2Prev && s1Curr < s2Curr) {
        result[i] = true;
      }
    }
    return result;
  },

  change(series) {
    const result = new Array(series.length).fill(NaN);
    for (let i = 1; i < series.length; i++) {
      result[i] = series[i] - series[i - 1];
    }
    return result;
  },

  cci(series, period = 20) {
    const result = new Array(series.length).fill(NaN);
    if (!series || series.length < period) return result;
    for (let i = period - 1; i < series.length; i++) {
      let sum = 0;
      for (let j = 0; j < period; j++) sum += series[i - j];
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

  mfi(hlc3, period = 14) {
    return this.rsi(hlc3, period);
  },

  macd(source, fast = 12, slow = 26, signal = 9) {
    const fastEma = this.ema(source, fast);
    const slowEma = this.ema(source, slow);
    const macdLine = fastEma.map((f, i) => f - slowEma[i]);
    const signalLine = this.ema(macdLine, signal);
    const hist = macdLine.map((m, i) => m - signalLine[i]);
    return [macdLine, signalLine, hist];
  },

  dmi(candles, len = 14, smooth = 1) {
    const list = IndicatorsEngine.calculateDMI(candles, len);
    const diplus = new Array(candles.length).fill(NaN);
    const diminus = new Array(candles.length).fill(NaN);
    const adx = new Array(candles.length).fill(NaN);
    list.forEach((item) => {
      const idx = candles.findIndex((c) => c.time === item.time);
      if (idx !== -1) {
        diplus[idx] = item.plusDI;
        diminus[idx] = item.minusDI;
        adx[idx] = item.dmiNorm;
      }
    });
    return [diplus, diminus, adx];
  },

  accdist(candles) {
    return IndicatorsEngine.calculateAccDist(candles).map((x) => x.value);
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
        case '==': return na == nb;
        case '!=': return na != nb;
        case '&&': return Boolean(a && b);
        case '||': return Boolean(a || b);
        default: return NaN;
      }
    }
    const len = isArrA ? a.length : b.length;
    const res = new Array(len);
    for (let i = 0; i < len; i++) {
      const rawA = isArrA ? a[i] : a;
      const rawB = isArrB ? b[i] : b;
      if (rawA === undefined || rawB === undefined) {
        res[i] = NaN;
        continue;
      }
      if (op === '&&' || op === '||') {
        res[i] = op === '&&' ? Boolean(rawA && rawB) : Boolean(rawA || rawB);
        continue;
      }
      const na = typeof rawA === 'boolean' ? (rawA ? 1 : 0) : rawA;
      const nb = typeof rawB === 'boolean' ? (rawB ? 1 : 0) : rawB;
      if (isNaN(na) || isNaN(nb)) {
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
        case '==': res[i] = na == nb; break;
        case '!=': res[i] = na != nb; break;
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
    this.customIndicators = new Map();
  }

  /**
   * Parse and compile Pine Script into an executable indicator object
   */
  compile(pineCode) {
    const lines = pineCode.split('\n');
    let title = 'Custom Pine Indicator';
    let overlay = true;

    // 1. Parse header indicator(...)
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('indicator(') || trimmed.startsWith('study(')) {
        const titleMatch = trimmed.match(/(?:title\s*=\s*)?["']([^"']+)["']/);
        if (titleMatch) title = titleMatch[1];
        if (trimmed.includes('overlay=false') || trimmed.includes('overlay = false')) {
          overlay = false;
        } else if (trimmed.includes('overlay=true') || trimmed.includes('overlay = true')) {
          overlay = true;
        }
      }
    }

    // 2. Pre-process: join statements that span multiple lines (unbalanced parentheses or ending with comma)
    const joinedLines = [];
    let buffer = '';
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('//@')) continue;
      if (buffer) {
        buffer += ' ' + trimmed;
      } else {
        buffer = trimmed;
      }
      let openCount = 0;
      for (const ch of buffer) {
        if (ch === '(' || ch === '[') openCount++;
        else if (ch === ')' || ch === ']') openCount--;
      }
      if (openCount <= 0 && !buffer.endsWith(',')) {
        joinedLines.push(buffer);
        buffer = '';
      }
    }
    if (buffer) joinedLines.push(buffer);

    // 3. Build JavaScript code from Pine Script
    let jsCode = `
      const n = candles.length;
      const open = candles.map(c => c.open);
      const high = candles.map(c => c.high);
      const low = candles.map(c => c.low);
      const close = candles.map(c => c.close);
      const volume = candles.map(c => c.volume);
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

      function input(defVal, title = "") {
        return defVal;
      }
      input.int = (d) => d;
      input.float = (d) => d;
      input.source = (d) => d;
      input.color = (d) => d;
      input.bool = (d) => d;
      input.string = (d) => d;
      const input_int = (d) => d;
      const input_float = (d) => d;
      const input_source = (d) => d;
      const input_color = (d) => d;
      const input_bool = (d) => d;
      const input_string = (d) => d;
      const na = NaN;
      const nz = (x, y = 0) => (x === undefined || x === null || isNaN(x) ? y : x);
      const alertcondition = () => {};
      const bgcolor = () => {};
      const bar_index = candles.map((_, i) => i);
      const accdist = IndicatorsEngine.calculateAccDist(candles).map(x => x.value);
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
        new: (c, t) => c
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
        abs: Math.abs,
        max: Math.max,
        min: Math.min,
        sqrt: Math.sqrt,
        round: Math.round,
        floor: Math.floor,
        ceil: Math.ceil,
        log: Math.log,
        pow: Math.pow,
        sum: (val, len) => (Array.isArray(val) ? val.slice(-len).reduce((a, b) => a + b, 0) : val * (len || 1))
      };
      const array = {
        new_float: (size = 0, initial_value = 0) => new Array(size).fill(initial_value),
        new_int: (size = 0, initial_value = 0) => new Array(size).fill(initial_value),
        new_bool: (size = 0, initial_value = false) => new Array(size).fill(initial_value),
        set: (arr, index, value) => { if (arr) arr[index] = value; },
        get: (arr, index) => (arr ? arr[index] : 0),
        push: (arr, value) => { if (arr) arr.push(value); },
        size: (arr) => (arr ? arr.length : 0),
        clear: (arr) => { if (arr) arr.length = 0; }
      };
    \n`;

    const declaredVars = new Set([
      'open', 'high', 'low', 'close', 'volume', 'time',
      'hl2', 'hlc3', 'ohlc4', 'bar_index',
      'plotsList', 'shapesList', 'hlinesList', 'math', 'array',
      'color', 'shape', 'location', 'plot'
    ]);

    const bodyLines = [];
    for (let l of joinedLines) {
      if (l.startsWith('indicator(') || l.startsWith('study(')) continue;

      // Transform plot, plotshape, hline keyword args into option objects
      l = l.replace(/\b(plot|plotshape|hline)\s*\((.+)\)$/, (match, fnName, argsStr) => {
        const parts = [];
        let cur = '', inQuote = false, qChar = '';
        let parenDepth = 0;
        for (let i = 0; i < argsStr.length; i++) {
          const ch = argsStr[i];
          if ((ch === '"' || ch === "'") && argsStr[i - 1] !== '\\') {
            if (!inQuote) { inQuote = true; qChar = ch; }
            else if (qChar === ch) { inQuote = false; }
          }
          if (!inQuote) {
            if (ch === '(' || ch === '[') parenDepth++;
            else if (ch === ')' || ch === ']') parenDepth--;
          }
          if (ch === ',' && !inQuote && parenDepth === 0) {
            parts.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        if (cur.trim()) parts.push(cur.trim());

        if (parts.length <= 1) return match;
        const firstArg = parts[0];
        const rest = parts.slice(1);
        const opts = [];
        rest.forEach((r) => {
          const eqIdx = r.indexOf('=');
          if (eqIdx !== -1) {
            const k = r.slice(0, eqIdx).trim();
            const v = r.slice(eqIdx + 1).trim();
            opts.push(`${k}: ${v}`);
          } else {
            if (r.startsWith('"') || r.startsWith("'")) opts.push(`title: ${r}`);
            else if (r.includes('shape.')) opts.push(`style: ${r}`);
            else if (r.includes('location.')) opts.push(`location: ${r}`);
            else if (r.includes('color.') || r.toLowerCase().includes('color')) opts.push(`color: ${r}`);
            else opts.push(`title: ${r}`);
          }
        });
        return `${fnName}(${firstArg}, { ${opts.join(', ')} })`;
      });

      // Replace logical operators outside quotes
      l = l.replace(/"[^"]*"|'[^']*'|\b(and|or|not)\b/g, (match, op) => {
        if (!op) return match;
        if (op === 'and') return '&&';
        if (op === 'or') return '||';
        if (op === 'not') return '!';
        return match;
      });

      // Replace Pine input calls
      l = l.replace(/input\.int\s*\(/g, 'input_int(')
           .replace(/input\.float\s*\(/g, 'input_float(')
           .replace(/input\.source\s*\(/g, 'input_source(')
           .replace(/input\.color\s*\(/g, 'input_color(')
           .replace(/input\.bool\s*\(/g, 'input_bool(')
           .replace(/input\.string\s*\(/g, 'input_string(');

      // Handle atr with candles parameter
      l = l.replace(/\bta\.atr\s*\(/g, 'PineRuntime.atr(candles, ')
           .replace(/(?<!\.)\batr\s*\(/g, 'PineRuntime.atr(candles, ');

      // Handle dmi with candles parameter
      l = l.replace(/\bta\.dmi\s*\(/g, 'PineRuntime.dmi(candles, ')
           .replace(/(?<!\.)\bdmi\s*\(/g, 'PineRuntime.dmi(candles, ');

      // Handle accdist
      l = l.replace(/\bta\.accdist\b/g, 'accdist');

      // Replace styles
      l = l.replace(/\bhline\.style_([a-zA-Z0-9_]+)\b/g, '"$1"')
           .replace(/\bplot\.style_([a-zA-Z0-9_]+)\b/g, '"$1"');

      // Replace ta. methods
      l = l.replace(/\bta\.([a-zA-Z0-9_]+)\s*\(/g, 'PineRuntime.$1(');

      // Support v4 without ta. prefix
      l = l.replace(/(?<!\.)\b(sma|ema|rsi|macd|crossover|crossunder|highest|lowest|change|cci|stoch|mfi)\s*\(/g, 'PineRuntime.$1(');

      // Handle reassignments `:=` to `=`
      const isReassignment = l.includes(':=');
      l = l.replace(/:\=/g, '=');

      // If line is assignment like `varName = ...` or `[a, b] = ...`, declare with `let ` if not already declared
      const assignIdentMatch = l.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*/);
      if (assignIdentMatch) {
        const varName = assignIdentMatch[1];
        if (!declaredVars.has(varName) && !isReassignment && !l.startsWith('var ') && !l.startsWith('let ') && !l.startsWith('const ')) {
          l = 'let ' + l;
          declaredVars.add(varName);
        }
      } else if (/^\[[^\]]+\]\s*=\s*/.test(l) && !l.startsWith('var ') && !l.startsWith('let ') && !l.startsWith('const ')) {
        l = 'let ' + l;
      }

      // Vectorize series arithmetic in assignment lines
      const assignMatch = l.match(/^((?:let\s+|var\s+|const\s+)?[a-zA-Z_][a-zA-Z0-9_]*\s*=\s*)(.+)$/);
      if (assignMatch) {
        const prefix = assignMatch[1];
        const rhs = assignMatch[2].trim();
        if (!rhs.startsWith('input') && !rhs.startsWith('"') && !rhs.startsWith("'")) {
          l = prefix + this.transformPineExpression(rhs);
        }
      }

      bodyLines.push(l);
    }

    jsCode += bodyLines.join('\n') + `
      return {
        plots: plotsList,
        shapes: shapesList,
        hlines: hlinesList,
        overlay: ${overlay},
        title: ${JSON.stringify(title)}
      };
    `;

    // Security sandbox check: reject code attempting to reach browser globals
    const dangerousGlobals = /\b(window|document|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|eval|Function|importScripts|globalThis)\b/;
    if (dangerousGlobals.test(jsCode)) {
      return {
        success: false,
        error: 'SecurityError: Script contains prohibited access to browser environment.'
      };
    }

    try {
      const runner = new Function('candles', 'PineRuntime', jsCode);
      return {
        success: true,
        title,
        overlay,
        run: (candles) => runner(candles.map((c) => ({ ...c })), PineRuntime)
      };
    } catch (err) {
      console.error('[PineEngine] Compilation error:', err);
      return {
        success: false,
        error: err.message
      };
    }
  }

  transformPineExpression(expr) {
    if (!expr) return expr;
    expr = expr.trim();
    if (expr.endsWith(';')) expr = expr.slice(0, -1).trim();

    // 1. Bracket series offset: close[1] -> PineRuntime._ref(close, 1)
    expr = expr.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\[\s*(\d+)\s*\]/g, 'PineRuntime._ref($1, $2)');

    // 2. Tokenize expression
    const tokens = [];
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (/\s/.test(ch)) { i++; continue; }

      // Strings
      if (ch === '"' || ch === "'") {
        let q = ch, str = ch; i++;
        while (i < expr.length && expr[i] !== q) {
          if (expr[i] === '\\') { str += expr[i++]; }
          str += expr[i++];
        }
        str += expr[i++];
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
          let fnCallStr = idStr + '(';
          i++;
          while (i < expr.length && depth > 0) {
            const c = expr[i++];
            fnCallStr += c;
            if (c === '(') depth++;
            else if (c === ')') depth--;
          }
          tokens.push({ type: 'LITERAL', val: fnCallStr });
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

    const hasVectorOp = tokens.some((t) => t.type === 'OP' && ['+', '-', '*', '/', '%', '>', '<', '>=', '<=', '==', '!=', '&&', '||', '?'].includes(t.val));
    if (!hasVectorOp) return expr;

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseTernary = () => {
      let left = parseOr();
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

  /**
   * Execute compiled Pine Script on candlestick series
   */
  execute(compiledScript, candles) {
    if (!compiledScript || !compiledScript.success) return null;
    try {
      const result = compiledScript.run(candles);
      // Format plot series into [{time, value}]
      const formattedPlots = result.plots.map((p) => {
        const seriesData = [];
        if (Array.isArray(p.series)) {
          for (let i = 0; i < candles.length; i++) {
            const val = p.series[i];
            if (val !== undefined && val !== null && !isNaN(val)) {
              seriesData.push({ time: candles[i].time, value: val });
            }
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
      result.shapes.forEach((s) => {
        if (Array.isArray(s.condition)) {
          for (let i = 0; i < candles.length; i++) {
            if (s.condition[i]) {
              markers.push({
                time: candles[i].time,
                position: s.location === 'belowbar' ? 'belowBar' : 'aboveBar',
                color: s.color,
                shape: s.style === 'triangleup' ? 'arrowUp' : 'arrowDown',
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
        hlines: result.hlines
      };
    } catch (e) {
      console.error('[PineEngine] Runtime execution error:', e);
      return null;
    }
  }
}

window.PineEngine = PineEngine;
window.pineEngine = new PineEngine();
window.PineRuntime = PineRuntime;
