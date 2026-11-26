/**
 * Multi-Monitor & Dual-Screen Manager (BroadcastChannel based).
 * Supports splitting 16 charts across 2 physical monitors (8 on Screen 1, 8 on Screen 2),
 * or running 16+16 in sync, or popping out individual charts to separate floating windows.
 * Zero server required. Real-time sub-millisecond cross-window synchronization.
 */
class DualScreenManager {
  constructor() {
    this.windowId = 'win_' + Math.random().toString(36).slice(2, 10);
    this.channelName = '16x16_dual_screen_sync';
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(this.channelName) : null;

    // Detect screen role and configuration from URL params
    const params = new URLSearchParams(window.location.search);
    this.screenRole = params.get('screen') || 'primary'; // 'primary' | 'secondary'
    const rawSolo = params.get('solo');
    const parsedSolo = rawSolo !== null ? parseInt(rawSolo, 10) : null;
    this.soloId = Number.isInteger(parsedSolo) && parsedSolo >= 0 && parsedSolo <= 15 ? parsedSolo : null;
    this.mode = params.get('mode') || 'split_8_8'; // 'split_8_8' | 'independent'

    this.isSecondary = this.screenRole === 'secondary';
    this.isSolo = this.soloId !== null;
    this.isDualActive = false;
    this.secondaryWindow = null;
    this.peerLastSeen = 0;
    this._heartbeatTimer = null;
    this._suppressDisconnectToast = false;

    this.initBroadcastListeners();
    if (this.isSecondary) {
      this.startHeartbeat();
    }
  }

  /**
   * Broadcast message to peer window(s)
   */
  broadcast(msg) {
    if (!this.channel) return;
    try {
      this.channel.postMessage({
        ...msg,
        senderId: this.windowId,
        senderRole: this.screenRole,
        timestamp: Date.now()
      });
    } catch (e) {
      console.warn('[DualScreen] Broadcast error:', e);
    }
  }

  /**
   * Initialize cross-window broadcast event listeners
   */
  initBroadcastListeners() {
    if (!this.channel) return;

    this.channel.onmessage = (event) => {
      const data = event.data;
      if (!data || data.senderId === this.windowId) return;

      this.peerLastSeen = Date.now();

      switch (data.type) {
        case 'CROSSHAIR_SYNC':
          if (window.chartManager && window.chartManager.crosshairSync) {
            window.chartManager.syncExternalCrosshair(data.time);
          }
          break;

        case 'GLOBAL_TIMEFRAME':
          if (window.chartManager) {
            window.chartManager.setGlobalInterval(data.interval, false);
            document.querySelectorAll('.btn-global-tf').forEach((b) => {
              b.classList.toggle('active', b.dataset.tf === data.interval);
            });
          }
          break;

        case 'RESTORE_MTF':
          if (window.chartManager) {
            window.chartManager.restoreMultiTimeframeIntervals();
          }
          break;

        case 'CLEAN_MODE_TOGGLE':
          if (window.chartManager) {
            window.chartManager.hideAllIndicators = data.hideAll;
            const btn = document.getElementById('btn-clean-mode');
            if (btn) btn.classList.toggle('active', data.hideAll);
            window.chartManager.charts.forEach((w) => {
              window.chartManager.applyDataToChart(w, w.candles);
            });
          }
          break;

        case 'INDICATOR_TOGGLE':
          if (window.chartManager) {
            window.chartManager.toggleAllChartsIndicator(data.indId, false);
          }
          break;

        case 'THEME_SYNC':
          if (window.app) {
            window.app.applyTheme(data.theme, false);
          }
          break;

        case 'CANDLE_PALETTE_SYNC':
          if (window.app) {
            window.app.applyCandlePalette(data.palette, false);
          }
          break;

        case 'REFRESH_ALL':
          if (window.chartManager) {
            window.chartManager.refreshAllCharts(false);
          }
          break;

        case 'DRAWINGS_UPDATED':
          if (window.drawingEngine) {
            window.drawingEngine.applyRemoteDrawings(data.drawingsData);
          }
          break;

        case 'SECONDARY_CONNECTED':
          this.isDualActive = true;
          this.peerLastSeen = Date.now();
          this.startHeartbeat();
          this.updateUI();
          if (window.drawingEngine && !this.isSecondary) {
            window.drawingEngine.broadcastDrawingUpdate();
          }
          if (window.showToast && !this.isSecondary) {
            window.showToast('2 ეკრანი', 'მეორე მონიტორი წარმატებით დაკავშირდა 🖥️', 'success');
          }
          break;

        case 'SECONDARY_DISCONNECTED':
          this.isDualActive = false;
          this.stopHeartbeat();
          this.updateUI();
          if (!this.isSecondary && window.chartManager) {
            // Restore primary window to full 16 charts
            window.chartManager.setScreenMode('all', '4x4');
            if (window.showToast && !this._suppressDisconnectToast) {
              window.showToast('2 ეკრანი', 'მეორე ეკრანი დაიხურა — 16-ვე ჩარტი გაერთიანდა ერთ ეკრანზე', 'info');
            }
          }
          break;

        case 'CLOSE_SECONDARY':
          if (this.isSecondary) {
            window.close();
          }
          break;

        case 'PING':
          this.broadcast({ type: 'PONG' });
          break;

        case 'PONG':
          this.isDualActive = true;
          this.updateUI();
          break;
      }
    };

    // Notify peers when window closes
    window.addEventListener('beforeunload', () => {
      if (this.isSecondary) {
        this.broadcast({ type: 'SECONDARY_DISCONNECTED' });
      }
    });
  }

  /**
   * Heartbeat to verify peer presence (runs only while dual-screen session is active)
   */
  startHeartbeat() {
    if (this._heartbeatTimer) return;
    this.peerLastSeen = Date.now();
    this._heartbeatTimer = setInterval(() => {
      if (!this.isDualActive && !this.isSecondary) {
        this.stopHeartbeat();
        return;
      }
      this.broadcast({ type: 'PING' });
      if (!this.isSecondary && this.isDualActive && Date.now() - this.peerLastSeen > 12000) {
        this.isDualActive = false;
        this.stopHeartbeat();
        this.updateUI();
      }
    }, 4000);
  }

  stopHeartbeat() {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
  }

  /**
   * Apply screen-specific layout adjustments on startup
   */
  applyInitialScreenMode() {
    if (this.isSolo) {
      document.title = `16x16 Pro - ჩარტი #${this.soloId + 1}`;
      window.chartManager.toggleSoloView(this.soloId);
      this.renderScreenBanner(`🖥️ მცურავი ჩარტი #${this.soloId + 1}`);
      return;
    }

    if (this.isSecondary) {
      document.title = '16x16 Pro - ეკრანი 2 (ჩარტები 9-16)';
      if (this.mode === 'split_8_8') {
        window.chartManager.setScreenMode('screen2', '2x4');
        this.renderScreenBanner('🖥️ ეკრანი 2 (ჩარტები 9 - 16)');
      }
      this.broadcast({ type: 'SECONDARY_CONNECTED' });
      this.isDualActive = true;
      this.updateUI();
    }
  }

  /**
   * Render floating / header badge on secondary screen
   */
  renderScreenBanner(text) {
    const navLeft = document.querySelector('.nav-left');
    if (navLeft) {
      const badge = document.createElement('div');
      badge.className = 'screen-role-badge';
      badge.innerHTML = `<span class="dot-live"></span> <span>${text}</span>`;
      navLeft.appendChild(badge);
    }
  }

  /**
   * Open Secondary Window (Screen 2)
   */
  openDualScreen(mode = 'split_8_8') {
    const width = Math.min(window.screen.availWidth || 1920, 1920);
    const height = Math.min(window.screen.availHeight || 1080, 1080);

    const winUrl = `./?screen=secondary&mode=${mode}`;
    this.secondaryWindow = window.open(
      winUrl,
      'MultiChart_Screen2',
      `width=${width},height=${height},menubar=no,toolbar=no,location=no,status=no`
    );

    if (!this.secondaryWindow) {
      if (window.showToast) {
        window.showToast(
          'Popup დაიბლოკა ⚠️',
          'გთხოვთ ბრაუზერის მისამართების ზოლში დაუშვათ Pop-up ფანჯრები მეორე ეკრანის გასახსნელად.',
          'error'
        );
      }
      return;
    }

    if (mode === 'split_8_8') {
      window.chartManager.setScreenMode('screen1', '2x4');
    }

    this.isDualActive = true;
    this.startHeartbeat();
    this.updateUI();
    this.closeModal();

    if (window.showToast) {
      window.showToast(
        '2 ეკრანი გაიხსნა 🚀',
        'გადაიტანეთ ახალი ფანჯარა მეორე მონიტორზე. ჩარტები და კურსორი სინქრონულია!',
        'success'
      );
    }
  }

  /**
   * Pop out a single chart into a detached window
   */
  popOutChart(chartId) {
    const winUrl = `./?solo=${chartId}`;
    const pop = window.open(
      winUrl,
      `MultiChart_Solo_${chartId}`,
      'width=1000,height=750,menubar=no,toolbar=no,location=no,status=no'
    );
    if (!pop) {
      if (window.showToast) {
        window.showToast(
          'Popup დაიბლოკა ⚠️',
          'გთხოვთ ბრაუზერში დაუშვათ Pop-up ფანჯრები ცალკე ჩარტის გასახსნელად.',
          'error'
        );
      }
      return;
    }
    if (window.showToast) {
      window.showToast('Pop-out ჩარტი', `ჩარტი #${chartId + 1} გატანილია ცალკე ფანჯარაში`, 'info');
    }
  }

  /**
   * Disable Dual Screen and combine back to single screen
   */
  disableDualScreen() {
    this._suppressDisconnectToast = true;
    setTimeout(() => { this._suppressDisconnectToast = false; }, 1000);
    this.stopHeartbeat();
    this.broadcast({ type: 'CLOSE_SECONDARY' });
    if (this.secondaryWindow && !this.secondaryWindow.closed) {
      try { this.secondaryWindow.close(); } catch (e) {}
    }
    this.secondaryWindow = null;
    this.isDualActive = false;

    if (window.chartManager) {
      window.chartManager.setScreenMode('all', '4x4');
    }

    this.updateUI();
    this.closeModal();

    if (window.showToast) {
      window.showToast('2 ეკრანი გაითიშა', 'ყველა 16 ჩარტი გაერთიანდა ერთ ეკრანზე', 'info');
    }
  }

  /**
   * Switch Dual Screen grid orientation (2x4 vs 4x2)
   */
  setOrientation(layoutKey) {
    if (!window.chartManager) return;
    const targetMode = this.isSecondary ? 'screen2' : (this.isDualActive ? 'screen1' : 'all');
    window.chartManager.setScreenMode(targetMode, layoutKey);
    if (window.showToast) {
      window.showToast('განლაგება', `ბადე შეიცვალა: ${layoutKey}`, 'info');
    }
  }

  /**
   * Update Navbar button state & badge
   */
  updateUI() {
    const btn = document.getElementById('btn-dual-screen');
    if (!btn) return;

    if (this.isDualActive) {
      btn.classList.add('connected');
      btn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
        <span class="ds-dot-online"></span>
        <span>2 ეკრანი (ონლაინ)</span>
      `;
    } else {
      btn.classList.remove('connected');
      btn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
        <span>2 ეკრანი</span>
      `;
    }

    // Update modal status banner if modal is open
    const statusEl = document.getElementById('ds-status-banner');
    if (statusEl) {
      if (this.isDualActive) {
        statusEl.className = 'ds-status-banner connected';
        statusEl.innerHTML = `
          <div class="status-icon">✅</div>
          <div>
            <strong>2 მონიტორი დაკავშირებულია (ეკრანი 1 + ეკრანი 2 ონლაინშია)</strong>
            <div style="font-size: 11px; opacity: 0.85;">კურსორი, ინდიკატორები და სიგნალები სინქრონიზებულია რეალურ დროში</div>
          </div>
        `;
      } else {
        statusEl.className = 'ds-status-banner disconnected';
        statusEl.innerHTML = `
          <div class="status-icon">🖥️</div>
          <div>
            <strong>1 მონიტორის რეჟიმი (სტანდარტული 4x4)</strong>
            <div style="font-size: 11px; opacity: 0.85;">გახსენით მეორე ეკრანი ქვემოთ მოცემული ღილაკით</div>
          </div>
        `;
      }
    }

    const disableBtn = document.getElementById('btn-ds-disable');
    if (disableBtn) {
      disableBtn.style.display = this.isDualActive ? 'inline-flex' : 'none';
    }
  }

  // Cross-window broadcast triggers
  broadcastCrosshair(chartId, time) {
    this.broadcast({ type: 'CROSSHAIR_SYNC', sourceChartId: chartId, time });
  }

  broadcastGlobalTimeframe(interval) {
    this.broadcast({ type: 'GLOBAL_TIMEFRAME', interval });
  }

  broadcastRestoreMtf() {
    this.broadcast({ type: 'RESTORE_MTF' });
  }

  broadcastCleanMode(hideAll) {
    this.broadcast({ type: 'CLEAN_MODE_TOGGLE', hideAll });
  }

  broadcastIndicatorToggle(indId) {
    this.broadcast({ type: 'INDICATOR_TOGGLE', indId });
  }

  broadcastTheme(theme) {
    this.broadcast({ type: 'THEME_SYNC', theme });
  }

  broadcastCandlePalette(palette) {
    this.broadcast({ type: 'CANDLE_PALETTE_SYNC', palette });
  }

  broadcastRefreshAll() {
    this.broadcast({ type: 'REFRESH_ALL' });
  }

  openModal() {
    const modal = document.getElementById('modal-dual-screen');
    if (modal) {
      this.updateUI();
      modal.classList.add('open');
    }
  }

  closeModal() {
    const modal = document.getElementById('modal-dual-screen');
    if (modal) modal.classList.remove('open');
  }
}

window.dualScreenManager = new DualScreenManager();
