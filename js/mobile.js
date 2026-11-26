/**
 * 16x16 Multi-Chart Pro Terminal - Mobile Experience Manager
 * Handles Mobile 1x1 Carousel / Solo focus, Bottom Bar Navigation,
 * Touch Gestures (Swipe between charts), Header Sync, and Mobile Drawing Bar.
 */

class MobileManager {
  constructor() {
    this.isMobile = false;
    this.activeChartIndex = 0;
    this.currentMobileLayout = '1x1'; // '1x1' or '2x2'
    this.touchStartX = 0;
    this.touchStartY = 0;
    this.touchStartTime = 0;
    this.prevDesktopLayout = '2x4';

    this.init();
  }

  init() {
    this.checkMobile();
    this._resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(this._resizeTimer);
      this._resizeTimer = setTimeout(() => this.handleResize(), 150);
    });
    window.addEventListener('orientationchange', () => {
      clearTimeout(this._resizeTimer);
      this._resizeTimer = setTimeout(() => this.handleResize(), 200);
    });

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this.setupUI());
    } else {
      this.setupUI();
    }
  }

  checkMobile() {
    this.isMobile = window.innerWidth <= 768 || (window.innerHeight <= 520 && window.innerWidth <= 950);
    return this.isMobile;
  }

  setupUI() {
    this.renderChartPills();
    this.bindEvents();
    this.setupSwipeGestures();

    // If chartManager is already initialized, activate mobile mode
    if (this.isMobile && window.chartManager) {
      this.enableMobileMode();
    }
  }

  renderChartPills() {
    const track = document.getElementById('mob-chart-pills-track');
    if (!track) return;

    track.innerHTML = '';
    for (let i = 0; i < 16; i++) {
      const pill = document.createElement('button');
      pill.className = `mob-chart-pill ${i === this.activeChartIndex ? 'active' : ''}`;
      pill.id = `mob-pill-${i}`;
      pill.textContent = i + 1;
      pill.title = `ჩარტი ${i + 1}`;
      pill.addEventListener('click', () => {
        this.goToChart(i);
      });
      track.appendChild(pill);
    }
  }

  bindEvents() {
    // Prev / Next chart buttons
    const btnPrev = document.getElementById('mob-chart-prev');
    const btnNext = document.getElementById('mob-chart-next');
    if (btnPrev) {
      btnPrev.addEventListener('click', () => this.goToChart(this.activeChartIndex - 1));
    }
    if (btnNext) {
      btnNext.addEventListener('click', () => this.goToChart(this.activeChartIndex + 1));
    }

    // Layout toggle (1x1 vs 2x2)
    const btnLayout = document.getElementById('mob-btn-layout-toggle');
    if (btnLayout) {
      btnLayout.addEventListener('click', () => this.toggleMobileLayout());
    }

    // Quick timeframe chips
    const tfChips = document.querySelectorAll('.mob-tf-chip');
    tfChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const tf = chip.dataset.tf;
        if (!tf) return;
        this.setChartTimeframe(tf);
      });
    });

    // Mobile action shortcuts
    const btnSearch = document.getElementById('mob-btn-search');
    if (btnSearch) {
      btnSearch.addEventListener('click', () => {
        if (window.app) window.app.openSymbolSearch(this.activeChartIndex);
      });
    }

    const btnHdrBadge = document.getElementById('mobile-header-badge');
    if (btnHdrBadge) {
      btnHdrBadge.addEventListener('click', () => {
        if (window.app) window.app.openSymbolSearch(this.activeChartIndex);
      });
    }

    const btnWl = document.getElementById('mob-btn-watchlist');
    if (btnWl) {
      btnWl.addEventListener('click', () => {
        const sidebar = document.getElementById('watchlist-sidebar');
        if (sidebar) sidebar.classList.toggle('open');
      });
    }

    const btnInd = document.getElementById('mob-btn-indicators');
    if (btnInd) {
      btnInd.addEventListener('click', () => {
        if (window.app) window.app.openIndicatorModal(this.activeChartIndex);
      });
    }

    const btnDraw = document.getElementById('mob-btn-draw');
    const tbDraw = document.getElementById('drawing-toolbar');
    const btnCloseDraw = document.getElementById('btn-mobile-draw-close');

    if (btnDraw && tbDraw) {
      btnDraw.addEventListener('click', () => {
        const isOpen = tbDraw.classList.toggle('mobile-open');
        btnDraw.classList.toggle('active', isOpen);
      });
    }

    if (btnCloseDraw && tbDraw) {
      btnCloseDraw.addEventListener('click', () => {
        tbDraw.classList.remove('mobile-open');
        if (btnDraw) btnDraw.classList.remove('active');
      });
    }

    const btnFull = document.getElementById('mob-btn-fullscreen');
    if (btnFull) {
      btnFull.addEventListener('click', () => {
        if (window.app) window.app.toggleZenMode();
      });
    }

    // Mobile bottom bar collapse / expand button
    const btnCollapseBar = document.getElementById('mob-btn-collapse-bar');
    const bottomBar = document.getElementById('mobile-bottom-bar');
    const collapseIcon = document.getElementById('mob-collapse-icon');
    if (btnCollapseBar && bottomBar) {
      const savedCollapsed = localStorage.getItem('16x16_mob_bar_collapsed') === '1';
      if (savedCollapsed) {
        bottomBar.classList.add('collapsed');
        if (collapseIcon) collapseIcon.textContent = '▴';
      }
      btnCollapseBar.addEventListener('click', () => {
        const isCollapsed = bottomBar.classList.toggle('collapsed');
        if (collapseIcon) collapseIcon.textContent = isCollapsed ? '▴' : '▾';
        localStorage.setItem('16x16_mob_bar_collapsed', isCollapsed ? '1' : '0');
        if (window.chartManager) {
          window.chartManager.reflowAllCharts();
        }
      });
    }
  }

  goToChart(index) {
    if (index < 0) index = 15;
    if (index > 15) index = 0;

    this.activeChartIndex = index;

    if (window.chartManager) {
      window.chartManager.activeChartId = index;
      if (this.currentMobileLayout === '1x1') {
        window.chartManager.soloChartId = index;
        window.chartManager.updateVisibilityByLayout();
        window.chartManager.reflowAllCharts();
      }
      window.chartManager.setActiveChart(index);
    }

    this.updateActiveChartUI(index);
  }

  updateActiveChartUI(index) {
    this.activeChartIndex = index;

    // Update bottom pills
    document.querySelectorAll('.mob-chart-pill').forEach((p, idx) => {
      p.classList.toggle('active', idx === index);
    });

    // Auto scroll the active pill into view
    const activePill = document.getElementById(`mob-pill-${index}`);
    const track = document.getElementById('mob-chart-pills-track');
    if (activePill && track) {
      activePill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }

    // Update mobile top navbar badge
    if (window.chartManager) {
      const wrapper = window.chartManager.charts.get(index);
      if (wrapper && wrapper.config) {
        const symEl = document.getElementById('mob-hdr-sym');
        const tfEl = document.getElementById('mob-hdr-tf');
        if (symEl) symEl.textContent = wrapper.config.symbol;
        if (tfEl) tfEl.textContent = wrapper.config.interval;

        // Highlight active TF chip
        document.querySelectorAll('.mob-tf-chip').forEach((chip) => {
          chip.classList.toggle('active', chip.dataset.tf === wrapper.config.interval);
        });

        // Set live price if available
        if (wrapper.candles && wrapper.candles.length > 0) {
          const last = wrapper.candles[wrapper.candles.length - 1];
          const formatted = last.close >= 1
            ? last.close.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })
            : last.close.toFixed(6);
          const isUp = last.close >= last.open;
          this.updateHeaderPrice(formatted, isUp);
        }
      }
    }
  }

  updateHeaderPrice(formattedPrice, isUp) {
    const priceEl = document.getElementById('mob-hdr-price');
    if (!priceEl) return;
    priceEl.textContent = `$${formattedPrice}`;
    priceEl.className = `mob-badge-price ${isUp ? 'up' : 'down'}`;
  }

  setChartTimeframe(tf) {
    if (!window.chartManager) return;
    window.chartManager.changeChartInterval(this.activeChartIndex, tf);
    this.updateActiveChartUI(this.activeChartIndex);
  }

  toggleMobileLayout() {
    if (!window.chartManager) return;
    if (this.currentMobileLayout === '1x1') {
      this.currentMobileLayout = '2x2';
      window.chartManager.soloChartId = null;
      window.chartManager.setLayout('2x2');
    } else {
      this.currentMobileLayout = '1x1';
      window.chartManager.setLayout('1x1');
      window.chartManager.soloChartId = this.activeChartIndex;
      window.chartManager.updateVisibilityByLayout();
      window.chartManager.reflowAllCharts();
    }

    this.updateLayoutButton();
  }

  /** Keeps the 1x1 / 2x2 button label equal to the grid actually rendered. */
  updateLayoutButton() {
    const btnLayout = document.getElementById('mob-btn-layout-toggle');
    if (!btnLayout || !window.chartManager) return;
    const layout = window.chartManager.activeLayout;
    const label = (layout === '1x1' || layout === '2x2') ? layout : this.currentMobileLayout;
    btnLayout.textContent = label;
    btnLayout.title = `ბადის რეჟიმი: ${label} (დაჭირე შესაცვლელად)`;
  }

  enableMobileMode() {
    if (!window.chartManager) return;
    if (window.chartManager.activeLayout !== '1x1' && window.chartManager.activeLayout !== '2x2') {
      this.prevDesktopLayout = window.chartManager.activeLayout || '2x4';
    }
    this.currentMobileLayout = '1x1';
    window.chartManager.setLayout('1x1');
    window.chartManager.soloChartId = this.activeChartIndex;
    window.chartManager.updateVisibilityByLayout();
    window.chartManager.reflowAllCharts();
    this.updateActiveChartUI(this.activeChartIndex);
    this.updateLayoutButton();
  }

  disableMobileMode() {
    if (!window.chartManager) return;
    window.chartManager.soloChartId = null;
    window.chartManager.setLayout(this.prevDesktopLayout || '2x4');
    window.chartManager.reflowAllCharts();
    this.updateLayoutButton();
  }

  handleResize() {
    const wasMobile = this.isMobile;
    const isNowMobile = this.checkMobile();

    if (!wasMobile && isNowMobile) {
      this.enableMobileMode();
    } else if (wasMobile && !isNowMobile) {
      this.disableMobileMode();
    } else if (isNowMobile && window.chartManager) {
      window.chartManager.reflowAllCharts();
    }
  }

  setupSwipeGestures() {
    const grid = document.getElementById('charts-grid');
    if (!grid) return;

    grid.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      // Don't swipe if in active drawing tool mode or dragging a drawing handle
      if (window.drawingEngine && (window.drawingEngine.activeTool !== 'cursor' || window.drawingEngine.dragHandle)) return;

      // Ignore swipe if touching splitter, indicator scale zone, or indicator tag
      if (e.target && e.target.closest('.ind-pane-splitter, .ind-scale-zone, .ind-pane-tag')) {
        this.ignoreSwipe = true;
        return;
      }

      // Ignore swipe if touching right price scale area
      const cell = e.target && e.target.closest('.chart-canvas-container');
      if (cell) {
        const rect = cell.getBoundingClientRect();
        if (e.touches[0].clientX >= rect.right - 64) {
          this.ignoreSwipe = true;
          return;
        }
      }

      this.ignoreSwipe = false;
      this.touchStartX = e.touches[0].clientX;
      this.touchStartY = e.touches[0].clientY;
      this.touchStartTime = Date.now();
    }, { passive: true });

    grid.addEventListener('touchend', (e) => {
      if (this.ignoreSwipe) {
        this.ignoreSwipe = false;
        return;
      }
      if (this.currentMobileLayout !== '1x1') return;
      if (window.drawingEngine && (window.drawingEngine.activeTool !== 'cursor' || window.drawingEngine.dragHandle)) return;
      if (!e.changedTouches || e.changedTouches.length === 0) return;

      const endX = e.changedTouches[0].clientX;
      const endY = e.changedTouches[0].clientY;
      const diffX = endX - this.touchStartX;
      const diffY = endY - this.touchStartY;
      const duration = Date.now() - this.touchStartTime;

      // Check horizontal swipe: dx > 60px, horizontal dominant (|dx| > 1.8 * |dy|), within 500ms
      if (Math.abs(diffX) > 60 && Math.abs(diffX) > Math.abs(diffY) * 1.8 && duration < 500) {
        if (diffX < 0) {
          // Swipe Left -> Next Chart
          this.goToChart(this.activeChartIndex + 1);
        } else {
          // Swipe Right -> Prev Chart
          this.goToChart(this.activeChartIndex - 1);
        }
      }
    }, { passive: true });
  }
}

// Instantiate and expose globally
window.mobileManager = new MobileManager();
