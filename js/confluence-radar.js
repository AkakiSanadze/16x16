/**
 * Multi-Timeframe Confluence & Consensus Radar Engine.
 * Scans all active charts/timeframes in real time and calculates
 * directional alignment (Bullish / Bearish / Neutral) across selected indicators.
 */
class ConfluenceRadar {
  constructor() {
    this.targetIndicator = 'macd'; // 'macd' | 'rsi' | 'stochrsi' | 'gaussian' | 'bb' | 'ema' | 'fractal' | 'adptefv' | 'picycle'
    this.thresholdPct = 100; // 100% for strict consensus, or 80% / 70%
    this.lastTriggeredState = null; // 'bullish' | 'bearish' | null
    this.audioAlertEnabled = true;
    this.broadcastChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('16x16_radar_channel') : null;
    this.popoutWindow = null;

    if (this.broadcastChannel) {
      this.broadcastChannel.onmessage = (e) => {
        if (!e.data) return;
        if (e.data.type === 'SET_TARGET_INDICATOR') {
          this.targetIndicator = e.data.indicator;
          const selectInd = document.getElementById('radar-indicator-select');
          if (selectInd) selectInd.value = this.targetIndicator;
          if (window.app && window.app.updateConfluenceModalUI) {
            window.app.updateConfluenceModalUI();
          }
        } else if (e.data.type === 'SET_THRESHOLD') {
          this.thresholdPct = e.data.threshold;
          const selectThresh = document.getElementById('radar-threshold-select');
          if (selectThresh) selectThresh.value = String(this.thresholdPct);
          if (window.app && window.app.updateConfluenceModalUI) {
            window.app.updateConfluenceModalUI();
          }
        } else if (e.data.type === 'SET_AUDIO_ENABLED') {
          this.audioAlertEnabled = Boolean(e.data.enabled);
          const chkAudio = document.getElementById('radar-audio-chk');
          if (chkAudio) chkAudio.checked = this.audioAlertEnabled;
        }
      };
    }
  }

  _formatPrice(val) {
    if (!Number.isFinite(val)) return 'N/A';
    if (Math.abs(val) >= 100) return val.toFixed(0);
    if (Math.abs(val) >= 1) return val.toFixed(2);
    return val.toFixed(5);
  }

  /**
   * Evaluate a single chart's bullish/bearish state for the selected indicator
   */
  evaluateChartState(wrapper) {
    if (!wrapper || !wrapper.candles || wrapper.candles.length < 30) {
      return { state: 'neutral', score: 0, reason: 'არასაკმარისი მონაცემები' };
    }

    const candles = wrapper.candles;
    const last = candles[candles.length - 1];
    const sym = wrapper.config?.symbol || wrapper.symbol;
    const itv = wrapper.config?.interval || wrapper.interval;
    const cacheKey = `${sym}_${itv}_${this.targetIndicator}_${candles.length}_${last.time}_${last.close}`;

    if (wrapper._radarCacheKey === cacheKey && wrapper._radarCachedState) {
      return wrapper._radarCachedState;
    }

    const state = this._computeChartState(wrapper, candles, last);
    wrapper._radarCacheKey = cacheKey;
    wrapper._radarCachedState = state;
    return state;
  }

  _computeChartState(wrapper, candles, last) {
    if (this.targetIndicator === 'macd') {
      const macd = IndicatorsEngine.calculateMACD(candles, 12, 26, 9);
      if (!macd || macd.hist.length === 0) return { state: 'neutral', score: 0, reason: 'N/A' };

      const lastHist = macd.hist[macd.hist.length - 1].value;
      const lastMacd = macd.macd[macd.macd.length - 1].value;
      const lastSig = macd.signal[macd.signal.length - 1].value;

      if (lastHist > 0 && lastMacd >= lastSig) {
        return { state: 'bullish', score: 1, reason: `Hist: +${lastHist.toFixed(2)} (MACD > Signal)` };
      } else if (lastHist < 0 && lastMacd <= lastSig) {
        return { state: 'bearish', score: -1, reason: `Hist: ${lastHist.toFixed(2)} (MACD < Signal)` };
      }
      return { state: 'neutral', score: 0, reason: `Hist: ${lastHist.toFixed(2)}` };
    }

    if (this.targetIndicator === 'rsi') {
      const rsiList = IndicatorsEngine.calculateRSI(candles, 14);
      if (!rsiList || rsiList.length === 0) return { state: 'neutral', score: 0, reason: 'N/A' };
      const lastRSI = rsiList[rsiList.length - 1].value;

      if (lastRSI >= 55) {
        return { state: 'bullish', score: 1, reason: `RSI: ${lastRSI.toFixed(1)} (>50 Trend)` };
      } else if (lastRSI <= 45) {
        return { state: 'bearish', score: -1, reason: `RSI: ${lastRSI.toFixed(1)} (<50 Trend)` };
      }
      return { state: 'neutral', score: 0, reason: `RSI: ${lastRSI.toFixed(1)}` };
    }

    if (this.targetIndicator === 'stochrsi') {
      const stoch = IndicatorsEngine.calculateStochRSI(candles, 14, 14, 3, 3);
      if (!stoch || stoch.k.length === 0 || stoch.d.length === 0) return { state: 'neutral', score: 0, reason: 'N/A' };
      const lastK = stoch.k[stoch.k.length - 1].value;
      const lastD = stoch.d[stoch.d.length - 1].value;

      if (lastK > lastD && lastK < 80) {
        return { state: 'bullish', score: 1, reason: `%K (${lastK.toFixed(1)}) > %D (${lastD.toFixed(1)}) Bullish Cross` };
      } else if (lastK < lastD && lastK > 20) {
        return { state: 'bearish', score: -1, reason: `%K (${lastK.toFixed(1)}) < %D (${lastD.toFixed(1)}) Bearish Cross` };
      } else if (lastK <= 20) {
        return { state: 'bullish', score: 1, reason: `Oversold Reversal (%K: ${lastK.toFixed(1)} <= 20)` };
      } else if (lastK >= 80) {
        return { state: 'bearish', score: -1, reason: `Overbought Exhaustion (%K: ${lastK.toFixed(1)} >= 80)` };
      }
      return { state: 'neutral', score: 0, reason: `%K: ${lastK.toFixed(1)}, %D: ${lastD.toFixed(1)}` };
    }

    if (this.targetIndicator === 'gaussian') {
      const gc = IndicatorsEngine.calculateGaussianChannel(candles, 20, 4, 1.414);
      if (!gc || gc.middle.length < 2) return { state: 'neutral', score: 0, reason: 'N/A' };
      const lastMid = gc.middle[gc.middle.length - 1].value;
      const prevMid = gc.middle[gc.middle.length - 2].value;
      const isRising = lastMid >= prevMid;
      const midStr = this._formatPrice(lastMid);

      if (last.close > lastMid && isRising) {
        return { state: 'bullish', score: 1, reason: `ფასი > Gauss Mid ($${midStr}) & მზარდი 🟢` };
      } else if (last.close < lastMid && !isRising) {
        return { state: 'bearish', score: -1, reason: `ფასი < Gauss Mid ($${midStr}) & კლებადი 🔴` };
      } else if (last.close > lastMid) {
        return { state: 'bullish', score: 1, reason: `ფასი > Gauss Mid ($${midStr})` };
      } else {
        return { state: 'bearish', score: -1, reason: `ფასი < Gauss Mid ($${midStr})` };
      }
    }

    if (this.targetIndicator === 'bb') {
      const bb = IndicatorsEngine.calculateBollingerBands(candles, 20, 2.0);
      if (!bb || bb.middle.length === 0) return { state: 'neutral', score: 0, reason: 'N/A' };
      const lastMid = bb.middle[bb.middle.length - 1].value;
      const midStr = this._formatPrice(lastMid);
      const closeStr = this._formatPrice(last.close);

      if (last.close > lastMid) {
        return { state: 'bullish', score: 1, reason: `ფასი ($${closeStr}) > SMA20 Mid ($${midStr})` };
      } else {
        return { state: 'bearish', score: -1, reason: `ფასი ($${closeStr}) < SMA20 Mid ($${midStr})` };
      }
    }

    if (this.targetIndicator === 'ema') {
      const emaList = IndicatorsEngine.calculateEMA(candles, 20);
      if (!emaList || emaList.length === 0) return { state: 'neutral', score: 0, reason: 'N/A' };
      const lastEma = emaList[emaList.length - 1].value;

      if (last.close > lastEma) {
        return { state: 'bullish', score: 1, reason: `ფასი > EMA 20` };
      } else {
        return { state: 'bearish', score: -1, reason: `ფასი < EMA 20` };
      }
    }

    const barSec = (typeof DataFeedManager !== 'undefined')
      ? DataFeedManager.intervalToSeconds(wrapper.config?.interval)
      : 3600;
    const recencyWindowSec = Math.max(3600, barSec * 5);

    if (this.targetIndicator === 'fractal') {
      const fh = IndicatorsEngine.calculateFractalHarmonic(candles);
      if (!fh || fh.oscillator.length === 0) return { state: 'neutral', score: 0, reason: 'N/A' };
      const lastOsc = fh.oscillator[fh.oscillator.length - 1].value;
      const lastSig = fh.signals && fh.signals.length > 0 ? fh.signals[fh.signals.length - 1] : null;
      const isRecent = lastSig && (last.time - lastSig.time) <= recencyWindowSec;
      if (isRecent && lastSig.type === 'BUY') {
        return { state: 'bullish', score: 1, reason: `Fractal BUY სიგნალი (${lastOsc.toFixed(2)}) 🟢` };
      } else if (isRecent && lastSig.type === 'SELL') {
        return { state: 'bearish', score: -1, reason: `Fractal SELL სიგნალი (${lastOsc.toFixed(2)}) 🔴` };
      } else if (lastOsc > 0) {
        return { state: 'bullish', score: 1, reason: `Fractal Osc (${lastOsc.toFixed(2)}) > 0 🟢` };
      } else {
        return { state: 'bearish', score: -1, reason: `Fractal Osc (${lastOsc.toFixed(2)}) < 0 🔴` };
      }
    }

    if (this.targetIndicator === 'adptefv') {
      const efv = IndicatorsEngine.calculateAdaptiveEFV(candles);
      if (!efv || efv.composite.length === 0) return { state: 'neutral', score: 0, reason: 'N/A' };
      const lastComp = efv.composite[efv.composite.length - 1].value;
      const lastSig = efv.signals && efv.signals.length > 0 ? efv.signals[efv.signals.length - 1] : null;
      const isRecent = lastSig && (last.time - lastSig.time) <= recencyWindowSec;
      if (isRecent && lastSig.type.includes('BUY')) {
        return { state: 'bullish', score: 1, reason: `AdaptEFV ${lastSig.type} (${lastComp.toFixed(1)}) 🟢` };
      } else if (isRecent && lastSig.type.includes('SELL')) {
        return { state: 'bearish', score: -1, reason: `AdaptEFV ${lastSig.type} (${lastComp.toFixed(1)}) 🔴` };
      } else if (lastComp >= 50) {
        return { state: 'bullish', score: 1, reason: `AdaptEFV Composite (${lastComp.toFixed(1)}) >= 50 🟢` };
      } else {
        return { state: 'bearish', score: -1, reason: `AdaptEFV Composite (${lastComp.toFixed(1)}) < 50 🔴` };
      }
    }

    if (this.targetIndicator === 'picycle') {
      const pc = IndicatorsEngine.calculateBtcConfluencePiCycle(candles);
      if (!pc || pc.combined.length === 0) return { state: 'neutral', score: 0, reason: 'N/A' };
      const lastCombined = pc.combined[pc.combined.length - 1].value;
      const lastSig = pc.signals && pc.signals.length > 0 ? pc.signals[pc.signals.length - 1] : null;
      const isRecent = lastSig && (last.time - lastSig.time) <= recencyWindowSec;
      if (isRecent && (lastSig.type === 'LONG' || lastSig.type === 'PI_BOTTOM')) {
        return { state: 'bullish', score: 1, reason: `PiCycle ${lastSig.type} (${lastCombined.toFixed(1)}) 🟢` };
      } else if (isRecent && (lastSig.type === 'SHORT' || lastSig.type === 'PI_TOP')) {
        return { state: 'bearish', score: -1, reason: `PiCycle ${lastSig.type} (${lastCombined.toFixed(1)}) 🔴` };
      } else if (lastCombined >= 50) {
        return { state: 'bullish', score: 1, reason: `PiCycle Confluence (${lastCombined.toFixed(1)}) >= 50 🟢` };
      } else {
        return { state: 'bearish', score: -1, reason: `PiCycle Confluence (${lastCombined.toFixed(1)}) < 50 🔴` };
      }
    }

    return { state: 'neutral', score: 0, reason: 'N/A' };
  }

  /**
   * Scan only currently visible charts in active layout and return consensus report
   */
  scanAllCharts() {
    if (!window.chartManager || !window.chartManager.charts) return null;
    const charts = window.chartManager.charts;
    const isVisibleFn = typeof window.chartManager.isChartVisible === 'function'
      ? (id) => window.chartManager.isChartVisible(id)
      : () => true;
    const allWrappers = Array.from(charts.values()).filter((w) => w && !w.destroyed && isVisibleFn(w.id));

    if (allWrappers.length === 0) return null;

    let bullishCount = 0;
    let bearishCount = 0;
    let neutralCount = 0;
    const details = [];

    allWrappers.forEach((wrapper) => {
      const evaluation = this.evaluateChartState(wrapper);
      if (evaluation.state === 'bullish') bullishCount++;
      else if (evaluation.state === 'bearish') bearishCount++;
      else neutralCount++;

      details.push({
        id: wrapper.id,
        interval: wrapper.config.interval,
        symbol: wrapper.config.symbol,
        state: evaluation.state,
        reason: evaluation.reason
      });
    });

    const total = allWrappers.length;
    const bullishPct = Math.round((bullishCount / total) * 100);
    const bearishPct = Math.round((bearishCount / total) * 100);

    let consensus = 'mixed';
    if (total >= 2) {
      if (bullishPct >= this.thresholdPct) consensus = 'full_bullish';
      else if (bearishPct >= this.thresholdPct) consensus = 'full_bearish';
      else if (bullishPct >= 70) consensus = 'strong_bullish';
      else if (bearishPct >= 70) consensus = 'strong_bearish';
    }

    // Trigger notification if state transitioned to consensus threshold
    if (consensus === 'full_bullish' && this.lastTriggeredState !== 'bullish') {
      this.lastTriggeredState = 'bullish';
      this.onFullConfluenceTriggered('BULLISH', bullishCount, total, bullishPct);
    } else if (consensus === 'full_bearish' && this.lastTriggeredState !== 'bearish') {
      this.lastTriggeredState = 'bearish';
      this.onFullConfluenceTriggered('BEARISH', bearishCount, total, bearishPct);
    } else if (consensus !== 'full_bullish' && consensus !== 'full_bearish') {
      this.lastTriggeredState = null;
    }

    const report = {
      indicator: this.targetIndicator.toUpperCase(),
      total,
      bullishCount,
      bearishCount,
      neutralCount,
      bullishPct,
      bearishPct,
      consensus,
      details
    };

    // Broadcast live report to pop-out window if open
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage({
          type: 'RADAR_UPDATE',
          report,
          targetIndicator: this.targetIndicator,
          thresholdPct: this.thresholdPct,
          audioAlertEnabled: this.audioAlertEnabled
        });
      } catch (e) {}
    }

    return report;
  }

  /**
   * Open dedicated standalone pop-out window
   */
  openPopoutWindow() {
    if (this.popoutWindow && !this.popoutWindow.closed) {
      this.popoutWindow.focus();
      return;
    }
    const width = 640;
    const height = 820;
    const left = Math.max(0, (window.screen.width || 1440) - width - 40);
    const top = 60;
    this.popoutWindow = window.open(
      'radar-window.html',
      '16x16_Radar_Popout',
      `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,location=no,status=no,resizable=yes`
    );

    if (!this.popoutWindow) {
      if (window.showToast) {
        window.showToast(
          'Popup დაიბლოკა ⚠️',
          'გთხოვთ ბრაუზერში დაუშვათ Pop-up ფანჯრები რადარის ცალკე ფანჯარაში გასახსნელად.',
          'error'
        );
      }
      return;
    }

    if (window.app && window.app.closeAllModals) {
      window.app.closeAllModals();
    }
    if (window.showToast) {
      window.showToast('რადარი', 'რადარი გაიხსნა ცალკე ფანჯარაში ⧉', 'info');
    }
  }

  onFullConfluenceTriggered(direction, count, total, pct = 100) {
    if (this.audioAlertEnabled && window.alertsManager) {
      window.alertsManager.playAlertSound('urgent');
    }

    const title = `🚨 ${pct}% MTF ${direction} CONFLUENCE!`;
    const body = `${total} ხილული ჩარტიდან ${count}-ზე ${this.targetIndicator.toUpperCase()} იძლევა ერთობლივ ${direction} სიგნალს!`;

    if (window.showToast) {
      window.showToast(title, body, direction === 'BULLISH' ? 'success' : 'alert');
    }

    // Pulse charts with glow
    const container = document.getElementById('charts-grid');
    if (container) {
      const glowClass = direction === 'BULLISH' ? 'confluence-glow-bull' : 'confluence-glow-bear';
      container.classList.add(glowClass);
      setTimeout(() => container.classList.remove(glowClass), 4000);
    }
  }
}

window.confluenceRadar = new ConfluenceRadar();
