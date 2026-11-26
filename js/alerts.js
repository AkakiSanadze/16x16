/**
 * Price Alert & Sound Notification Manager.
 * Offline Web Audio API Synthesizer + Browser Desktop Notifications.
 */
class AlertsManager {
  constructor() {
    this.alerts = []; // { id, chartId, symbol, price, direction: 'above'|'below', active: true, triggered: false }
    this.audioCtx = null;
    this.hasNotificationPermission = false;
    this.initNotifications();
    this.loadFromStorage();
  }

  async loadFromStorage() {
    try {
      if (window.storageManager) {
        const saved = await window.storageManager.get('settings', 'alerts');
        if (saved && Array.isArray(saved)) {
          this.alerts = saved;
          this.pruneStale();
          return;
        } else if (saved && Array.isArray(saved.value)) {
          this.alerts = saved.value;
          this.pruneStale();
          return;
        }
      }
      const raw = localStorage.getItem('16x16_price_alerts');
      if (raw) {
        this.alerts = JSON.parse(raw);
        this.pruneStale();
      }
    } catch (e) {
      console.warn('[Alerts] Error loading alerts from storage:', e);
    }
  }

  async saveToStorage() {
    try {
      if (window.storageManager) {
        await window.storageManager.set('settings', 'alerts', this.alerts);
      } else {
        localStorage.setItem('16x16_price_alerts', JSON.stringify(this.alerts));
      }
    } catch (e) {
      console.warn('[Alerts] Error saving alerts to storage:', e);
    }
  }

  initNotifications() {
    if ('Notification' in window && Notification.permission === 'granted') {
      this.hasNotificationPermission = true;
    }
  }

  async requestPermission() {
    if ('Notification' in window) {
      const res = await Notification.requestPermission();
      this.hasNotificationPermission = res === 'granted';
      return this.hasNotificationPermission;
    }
    return false;
  }

  ensureAudioContext() {
    if (!this.audioCtx) {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (AudioCtxClass) {
        this.audioCtx = new AudioCtxClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume()?.catch(() => {});
    }
  }

  playAlertSound(type = 'ping') {
    try {
      this.ensureAudioContext();
      if (!this.audioCtx) return;

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      const now = this.audioCtx.currentTime;

      if (type === 'ping') {
        // High crystalline chime
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now); // A5
        osc.frequency.exponentialRampToValueAtTime(1760, now + 0.15); // A6
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        osc.start(now);
        osc.stop(now + 0.5);
      } else {
        // Urgent alert double-beep
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(880, now + 0.1);
        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        osc.start(now);
        osc.stop(now + 0.4);
      }
    } catch (e) {
      console.warn('[Alerts] Audio playback warning:', e);
    }
  }

  addAlert(chartId, symbol, price, currentPrice) {
    const parsedPrice = parseFloat(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      return null;
    }
    const parsedCurrent = parseFloat(currentPrice);
    const refPrice = Number.isFinite(parsedCurrent) && parsedCurrent > 0 ? parsedCurrent : parsedPrice;
    const direction = parsedPrice >= refPrice ? 'above' : 'below';
    const alert = {
      id: 'alert_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      chartId,
      symbol: String(symbol || 'BTCUSDT').toUpperCase(),
      price: parsedPrice,
      direction,
      active: true,
      triggered: false,
      createdAt: Date.now()
    };
    this.alerts.push(alert);
    this.saveToStorage();
    this.playAlertSound('ping');
    return alert;
  }

  removeAlert(alertId) {
    this.alerts = this.alerts.filter((a) => a.id !== alertId);
    this.saveToStorage();
    return this.alerts.length;
  }

  clearTriggered() {
    this.alerts = this.alerts.filter((a) => !a.triggered);
    this.saveToStorage();
    return this.alerts.length;
  }

  /**
   * Triggered alerts used to live forever: they are invisible on the chart
   * (inactive) but still occupy storage. Drop them after a day.
   */
  pruneStale(maxAgeMs = 24 * 60 * 60 * 1000) {
    const now = Date.now();
    const before = this.alerts.length;
    this.alerts = this.alerts.filter((a) => !a.triggered || !a.triggeredAt || now - a.triggeredAt < maxAgeMs);
    if (this.alerts.length !== before) this.saveToStorage();
  }

  getAlertsForChart(chartId, symbol = null) {
    return this.alerts.filter((a) => {
      if (a.chartId !== chartId || !a.active) return false;
      if (symbol && a.symbol !== symbol.toUpperCase()) return false;
      return true;
    });
  }

  checkPrice(symbol, currentPrice) {
    const sym = symbol.toUpperCase();
    let stateChanged = false;
    this.alerts.forEach((alert) => {
      if (!alert.active || alert.triggered || alert.symbol !== sym) return;

      let triggered = false;
      if (alert.direction === 'above' && currentPrice >= alert.price) {
        triggered = true;
      } else if (alert.direction === 'below' && currentPrice <= alert.price) {
        triggered = true;
      }

      if (triggered) {
        alert.triggered = true;
        alert.triggeredAt = Date.now();
        alert.active = false;
        stateChanged = true;
        this.triggerAlert(alert, currentPrice);
      }
    });
    if (stateChanged) {
      this.saveToStorage();
    }
  }

  triggerAlert(alert, currentPrice) {
    this.playAlertSound('urgent');

    const title = `🚨 ფასის ალერტი: ${alert.symbol}`;
    const body = `${alert.symbol} მიაღწია მიზნობრივ ფასს: $${alert.price.toLocaleString()} (მიმდინარე: $${currentPrice.toLocaleString()})`;

    // Refresh visual lines on chart if chart is loaded
    if (window.chartManager) {
      const wrapper = window.chartManager.charts.get(alert.chartId);
      if (wrapper && typeof window.chartManager.renderChartAlerts === 'function') {
        window.chartManager.renderChartAlerts(wrapper);
      }
    }

    // Show desktop notification if allowed
    if (this.hasNotificationPermission && 'Notification' in window) {
      try {
        new Notification(title, {
          body,
          icon: './icons/icon-192.png'
        });
      } catch (e) {
        console.warn('Desktop notification error:', e);
      }
    }

    // Show UI toast message
    if (window.showToast) {
      window.showToast(title, body, 'alert');
    }
  }
}

window.alertsManager = new AlertsManager();
