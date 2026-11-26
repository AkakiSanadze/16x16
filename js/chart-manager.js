/**
 * Chart Manager: Orchestrates up to 16 Lightweight Charts instances.
 * Handles Canvas rendering, dynamic indicator series, multi-timeframe feeds,
 * Crosshair synchronization, solo zoom, and responsive resizing.
 */
class ChartManager {
  constructor() {
    this.charts = new Map(); // id -> chart instance wrapper
    this.activeLayout = '2x4'; // '1x1', '2x2', '3x3', '4x4', '2x4', '4x2'
    this.screenMode = 'all'; // 'all' (0-15), 'screen1' (0-7), 'screen2' (8-15)
    this.soloChartId = null; // id of maximized chart if in solo mode
    this.crosshairSync = true;
    this.isSyncingCrosshair = false;
    this.currentTheme = 'dark';
    this.currentCandlePalette = localStorage.getItem('16x16_candle_palette') || 'classic';
    this.container = document.getElementById('charts-grid');
    this.resizeObserver = null;
    this.activeChartId = 0; // Currently focused chart
    this.hideAllIndicators = false;
    this.activeGlobalInterval = null;
    this.savedMtfIntervals = null;
    this.defaultRightOffset = 12; // Standard breathing margin between latest bar and right price scale
  }

  static resolveExchange(symbol, exchange = 'binance') {
    const sym = String(symbol || '').toUpperCase().replace(/\//g, '');
    let targetEx = (exchange || 'binance').toLowerCase();
    if (sym === 'BTC_USDT' || targetEx === 'gateio') {
      targetEx = 'gateio';
    } else if (sym === 'BTCUSD' || targetEx === 'bitstamp') {
      targetEx = 'bitstamp';
    } else if (sym === 'VVVUSDT' || sym === 'VVV') {
      targetEx = 'bybit';
    } else if (sym === 'DIEMUSDT' || sym === 'DIEM') {
      targetEx = 'dex';
    }
    return { sym, exchange: targetEx };
  }

  static LAYOUT_LIMITS = {
    '1x1': 1,
    '2x2': 4,
    '2x4': 8,
    '4x2': 8,
    '3x3': 9,
    '4x4': 16
  };

  static INDICATOR_META = [
    { id: 'volume', pillLabel: 'Vol', pillClass: 'pill-vol', label: 'Volume (მოცულობა)', shortTitle: 'Volume (მოცულობა)' },
    { id: 'vpvr', pillLabel: 'VPVR', pillClass: 'pill-vpvr', label: 'Volume Profile (VPVR)', shortTitle: 'Volume Profile (VPVR)' },
    { id: 'tpo', pillLabel: 'TPO', pillClass: 'pill-tpo', label: 'Session TPO (Market Profile)', shortTitle: 'Session TPO (Market Profile)' },
    { id: 'bb', pillLabel: 'BB (20,2)', pillClass: 'pill-bb', label: 'Bollinger Bands (20,2)', shortTitle: 'Bollinger Bands' },
    { id: 'gaussian', pillLabel: 'Gauss (20,4)', pillClass: 'pill-gaussian', label: 'Gaussian Channel (20, 4 poles)', shortTitle: 'Gaussian Channel' },
    { id: 'rsi', pillLabel: 'RSI (14)', pillClass: 'pill-rsi', label: 'RSI (14)', shortTitle: 'RSI' },
    { id: 'stochrsi', pillLabel: 'StochRSI', pillClass: 'pill-stochrsi', label: 'Stochastic RSI (14, 14, 3, 3)', shortTitle: 'Stochastic RSI' },
    { id: 'macd', pillLabel: 'MACD', pillClass: 'pill-macd', label: 'MACD (12,26,9)', shortTitle: 'MACD' },
    { id: 'fractal', pillLabel: 'Fractal', pillClass: 'pill-fractal', label: 'Fractal Harmonic', shortTitle: 'Fractal Harmonic' },
    { id: 'adptefv', pillLabel: 'AdaptEFV', pillClass: 'pill-adptefv', label: 'Adaptive EFV (AdaptEFV)', shortTitle: 'Adaptive EFV' },
    { id: 'picycle', pillLabel: 'PiCycle', pillClass: 'pill-picycle', label: 'BTC Confluence & Pi Cycle 2', shortTitle: 'BTC Confluence & Pi Cycle 2' }
  ];

  /**
   * Theme color palettes
   */
  getThemeColors(themeName = this.currentTheme) {
    if (themeName === 'oled') {
      return {
        bg: '#000000',
        cardBg: '#05070a',
        border: '#161b22',
        text: '#c9d1d9',
        grid: '#0d1117',
        crosshair: '#58a6ff'
      };
    } else if (themeName === 'light') {
      return {
        bg: '#ffffff',
        cardBg: '#f6f8fa',
        border: '#d0d7de',
        text: '#24292f',
        grid: '#eaeef2',
        crosshair: '#0969da'
      };
    } else if (themeName === 'navy') {
      return {
        bg: '#080c16',
        cardBg: '#0e1526',
        border: '#1c2b48',
        text: '#cbd5e1',
        grid: '#111c33',
        crosshair: '#38bdf8'
      };
    } else if (themeName === 'amber') {
      return {
        bg: '#0a0907',
        cardBg: '#12100a',
        border: '#2e2413',
        text: '#ffb000',
        grid: '#1a160d',
        crosshair: '#ffb000'
      };
    }
    // Default TradingView dark slate
    return {
      bg: '#0b0e14',
      cardBg: '#11151c',
      border: '#1f2633',
      text: '#9ba3af',
      grid: '#151b26',
      crosshair: '#00E5FF'
    };
  }

  /**
   * Candle color palettes (Independent from UI theme)
   */
  getCandlePaletteColors(paletteName = this.currentCandlePalette) {
    switch (paletteName) {
      case 'neon':
        return {
          upColor: '#00E5FF',
          downColor: '#FF1744',
          volUp: 'rgba(0, 229, 255, 0.4)',
          volDown: 'rgba(255, 23, 68, 0.4)'
        };
      case 'colorblind':
        return {
          upColor: '#2962FF',
          downColor: '#FF6D00',
          volUp: 'rgba(41, 98, 255, 0.4)',
          volDown: 'rgba(255, 109, 0, 0.4)'
        };
      case 'monochrome':
        return {
          upColor: '#E2E8F0',
          downColor: '#475569',
          volUp: 'rgba(226, 232, 240, 0.4)',
          volDown: 'rgba(71, 85, 105, 0.5)'
        };
      case 'classic':
      default:
        return {
          upColor: '#089981',
          downColor: '#f23645',
          volUp: 'rgba(8, 153, 129, 0.4)',
          volDown: 'rgba(242, 54, 69, 0.4)'
        };
    }
  }

  /**
   * Update all charts candle and volume series colors immediately
   */
  setCandlePalette(paletteName) {
    this.currentCandlePalette = paletteName;
    const p = this.getCandlePaletteColors(paletteName);

    this.charts.forEach((wrapper) => {
      // 1. Update Candlestick / Heikin-Ashi Series colors
      if (wrapper.mainSeries && wrapper.config.chartType !== 'line' && wrapper.config.chartType !== 'area') {
        try {
          wrapper.mainSeries.applyOptions({
            upColor: p.upColor,
            downColor: p.downColor,
            borderUpColor: p.upColor,
            borderDownColor: p.downColor,
            wickUpColor: p.upColor,
            wickDownColor: p.downColor
          });
        } catch (e) {}
      }

      // 2. Update Volume Series bar colors
      if (wrapper.volumeSeries && wrapper.candles && wrapper.candles.length > 0) {
        const hasVol = wrapper.config.indicators.some((ind) => ind.id === 'volume' && ind.enabled);
        if (hasVol && !this.hideAllIndicators) {
          try {
            const volData = wrapper.candles.map((c) => ({
              time: c.time,
              value: c.volume || 0,
              color: c.close >= c.open ? p.volUp : p.volDown
            }));
            wrapper.volumeSeries.setData(volData);
          } catch (e) {}
        }
      }
    });
  }

  isChartVisible(id) {
    if (this.soloChartId !== null) {
      return id === this.soloChartId;
    }
    if (this.screenMode === 'screen1') {
      return id >= 0 && id < 8;
    }
    if (this.screenMode === 'screen2') {
      return id >= 8 && id < 16;
    }
    const maxCount = ChartManager.LAYOUT_LIMITS[this.activeLayout] || 16;
    return id >= 0 && id < maxCount;
  }

  async ensureVisibleChartsLoaded() {
    const loadPromises = [];
    this.charts.forEach((wrapper) => {
      if (this.isChartVisible(wrapper.id) && !wrapper._isLoaded) {
        wrapper._isLoaded = true;
        loadPromises.push(this.loadChartData(wrapper));
      }
    });
    if (loadPromises.length > 0) {
      await Promise.all(loadPromises);
    }
  }

  syncGlobalIndicatorButtons() {
    const syncBtn = (indId, btnId) => {
      const btn = document.getElementById(btnId);
      if (!btn) return;
      let enabledCount = 0;
      this.charts.forEach((w) => {
        if (w.config?.indicators?.some((i) => i.id === indId && i.enabled)) enabledCount++;
      });
      btn.classList.toggle('active', enabledCount > 0 && enabledCount >= this.charts.size / 2);
    };
    syncBtn('volume', 'btn-toggle-global-vol');
    syncBtn('vpvr', 'btn-toggle-global-vpvr');
    syncBtn('tpo', 'btn-toggle-global-tpo');

    this.charts.forEach((w) => {
      const vpvrBtn = w.vpvrBtnEl || document.getElementById(`btn-vpvr-${w.id}`);
      if (vpvrBtn) {
        const hasVpvr = Boolean(w.config?.indicators?.some((i) => i.id === 'vpvr' && i.enabled));
        vpvrBtn.classList.toggle('active', hasVpvr);
      }
    });
  }

  /**
   * Initialize layout with given chart configurations
   */
  async initLayout(workspaceConfig) {
    this.activeLayout = workspaceConfig.layout || '2x4';
    this.crosshairSync = workspaceConfig.crosshairSync ?? true;

    // Clear previous charts and global timeframe states
    this.destroyAll();
    this.activeGlobalInterval = null;
    this.savedMtfIntervals = null;
    document.querySelectorAll('.btn-global-tf').forEach((b) => b.classList.remove('active'));

    // Create 16 chart slots in the DOM
    this.container.className = `grid-layout layout-${this.activeLayout}`;
    this.container.innerHTML = '';

    // Deep clone chartsData to prevent mutating the workspace preset in memory
    const chartsData = JSON.parse(JSON.stringify(workspaceConfig.charts || []));

    for (let i = 0; i < 16; i++) {
      const config = chartsData[i] || {
        id: i,
        symbol: 'BTCUSDT',
        exchange: 'binance',
        marketType: 'spot',
        interval: '15m',
        chartType: 'candlestick',
        indicators: [
          { id: 'gaussian', enabled: true, params: { period: 20, poles: 4, mult: 1.414 } },
          { id: 'rsi', enabled: true, params: { length: 14 } },
          { id: 'macd', enabled: true, params: { fast: 12, slow: 26, signal: 9 } },
          { id: 'volume', enabled: true, params: {} }
        ]
      };
      config.id = i;

      const cell = this.createChartCellDOM(i, config);
      this.container.appendChild(cell);

      // Create Chart Wrapper synchronously
      const chartWrapper = this.setupChartInstance(cell, config);
      this.charts.set(i, chartWrapper);
    }

    this.setupResizeObserver();
    this.updateVisibilityByLayout();
    this.syncGlobalIndicatorButtons();
    this.reflowAllCharts();

    // Lazy-load only charts visible in the active layout
    await this.ensureVisibleChartsLoaded();
    // Align all visible charts with standard uniform rightOffset margin
    this.resetAllTimeScales(this.defaultRightOffset || 12);
  }

  escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  createChartCellDOM(id, config) {
    const cell = document.createElement('div');
    cell.className = 'chart-cell';
    cell.id = `chart-cell-${id}`;
    cell.dataset.chartId = id;

    const safeSymbol = this.escapeHtml(config.symbol);
    const rawExchange = (config.exchange || 'binance');
    const safeExchangeBadge = this.escapeHtml(rawExchange === 'gateio' ? 'GATE.IO' : rawExchange.toUpperCase());
    const safeInterval = this.escapeHtml(config.interval);
    const rawLinkGroup = config.linkGroup || 'none';
    const linkTitles = {
      none: 'ჯგუფური ბმული: გამორთულია (დააჭირეთ ფერის ასარჩევად)',
      red: 'ჯგუფური ბმული: წითელი ჯგუფი (სიმბოლო და TF სინქრონიზდება)',
      blue: 'ჯგუფური ბმული: ლურჯი ჯგუფი (სიმბოლო და TF სინქრონიზდება)',
      green: 'ჯგუფური ბმული: მწვანე ჯგუფი (სიმბოლო და TF სინქრონიზდება)'
    };
    const safeLinkTitle = this.escapeHtml(linkTitles[rawLinkGroup] || linkTitles.none);
    const safeLinkGroup = this.escapeHtml(rawLinkGroup);

    cell.innerHTML = `
      <div class="chart-header">
        <div class="header-left">
          <button class="btn-link-group group-${safeLinkGroup}" id="link-group-btn-${id}"
                  data-group="${safeLinkGroup}"
                  title="${safeLinkTitle}"
                  onclick="window.chartManager.cycleLinkGroup(${id})">
            <span class="link-dot"></span>
          </button>
          <button class="btn-symbol" title="შეცვალეთ წყვილი" onclick="window.app.openSymbolSearch(${id})">
            <span class="symbol-text">${safeSymbol}</span>
            <span class="badge exchange-badge">${safeExchangeBadge}</span>
            <span class="badge offline-badge" id="offline-badge-${id}" style="display: none; background: rgba(242, 54, 69, 0.2); color: #ff5252; font-size: 8px; border: 1px solid rgba(242, 54, 69, 0.4);" title="ქსელის შეფერხება: სათადარიგო ოფლაინ მონაცემები">OFFLINE</span>
          </button>
          
          <div class="dropdown interval-dropdown">
            <button class="btn-interval" id="interval-btn-${id}">
              <span>${safeInterval}</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div class="dropdown-menu interval-menu" id="interval-menu-${id}">
              <div class="interval-section-title">წამები & წუთები</div>
              <div class="interval-grid">
                <button onclick="window.chartManager.changeChartInterval(${id}, '1s')">1s</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '1m')">1m</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '3m')">3m</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '5m')">5m</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '15m')">15m</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '30m')">30m</button>
              </div>
              <div class="interval-section-title">საათები</div>
              <div class="interval-grid">
                <button onclick="window.chartManager.changeChartInterval(${id}, '1h')">1h</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '2h')">2h</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '4h')">4h</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '6h')">6h</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '8h')">8h</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '12h')">12h</button>
              </div>
              <div class="interval-section-title">დღეები & კვირები</div>
              <div class="interval-grid">
                <button onclick="window.chartManager.changeChartInterval(${id}, '1d')">1D</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '3d')">3D</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '5d')">5D</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '1w')">1W</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '2w')">2W</button>
              </div>
              <div class="interval-section-title">თვეები & წელი</div>
              <div class="interval-grid">
                <button onclick="window.chartManager.changeChartInterval(${id}, '1M')">1M</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '3M')">3M</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '6M')">6M</button>
                <button onclick="window.chartManager.changeChartInterval(${id}, '1Y')">1Y</button>
              </div>
            </div>
          </div>

          <div class="price-ticker" id="ticker-${id}">
            <span class="price-val">--</span>
            <span class="change-val">--</span>
          </div>
        </div>

        <div class="header-right">
          <button class="btn-icon btn-refresh-chart" id="btn-refresh-${id}" title="ჩარტის განახლება (Refresh)" onclick="window.chartManager.refreshChart(${id})">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
          </button>
          <button class="btn-icon btn-toggle-vpvr" id="btn-vpvr-${id}" title="Visible Range Volume Profile (VPVR)" onclick="window.chartManager.toggleIndicator(${id}, 'vpvr')">
            <span style="font-size: 10px; font-weight: 800; letter-spacing: -0.5px;">VP</span>
          </button>
          <button class="btn-icon" title="ინდიკატორები" onclick="window.app.openIndicatorModal(${id})">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
          </button>
          <button class="btn-icon" title="ჰორიზონტალური S/R ხაზი" onclick="window.chartManager.addSupportLineAtCurrentPrice(${id})">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="2" y1="12" x2="22" y2="12"/></svg>
          </button>
          <button class="btn-icon btn-clear-chart-drawings" title="ნახაზების / S/R ხაზების გასუფთავება" onclick="window.chartManager.clearDrawingsForChart(${id})">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
          </button>
          <button class="btn-icon" title="ფასის ალერტის დამატება" onclick="window.chartManager.promptAddAlert(${id})">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
          </button>
          <button class="btn-icon btn-popout" title="ცალკე მცურავ ფანჯარაში გატანა (Pop-out მეორე მონიტორზე)" onclick="window.dualScreenManager.popOutChart(${id})">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
          </button>
          <button class="btn-icon btn-maximize" title="სრულ ეკრანზე გაშლა / Solo view" onclick="window.chartManager.toggleSoloView(${id})">
            <svg class="icon-max" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
            <svg class="icon-restore" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>
          </button>
        </div>
      </div>

      <div class="chart-canvas-container" id="canvas-container-${id}">
        <div class="chart-indicators-bar" id="ind-bar-${id}"></div>
        <div class="ind-subpane-layer" id="ind-subpane-layer-${id}"></div>
        <div class="chart-loader" id="loader-${id}">
          <div class="spinner"></div>
        </div>
      </div>
    `;

    // Dropdown toggle handler
    const btnInterval = cell.querySelector(`#interval-btn-${id}`);
    const menuInterval = cell.querySelector(`#interval-menu-${id}`);
    btnInterval.addEventListener('click', (e) => {
      e.stopPropagation();
      document.querySelectorAll('.interval-menu').forEach((m) => {
        if (m !== menuInterval) m.classList.remove('open');
      });
      menuInterval.classList.toggle('open');
    });

    cell.addEventListener('click', () => {
      this.setActiveChart(id);
    });

    return cell;
  }

  setActiveChart(id) {
    this.activeChartId = id;
    document.querySelectorAll('.chart-cell').forEach((c) => c.classList.remove('active-focused'));
    const cell = document.getElementById(`chart-cell-${id}`);
    if (cell) cell.classList.add('active-focused');
    if (window.mobileManager) {
      window.mobileManager.updateActiveChartUI(id);
    }
  }

  /**
   * Instantiate Lightweight Charts canvas and indicator series
   */
  setupChartInstance(cellDOM, config) {
    const id = config.id;
    const canvasContainer = cellDOM.querySelector(`#canvas-container-${id}`);
    const colors = this.getThemeColors();

    const chartOptions = {
      layout: {
        background: { type: 'solid', color: colors.bg },
        textColor: colors.text,
        fontSize: 11,
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      },
      grid: {
        vertLines: { color: colors.grid, style: 1 },
        horzLines: { color: colors.grid, style: 1 }
      },
      crosshair: {
        mode: 1, // Magnet
        vertLine: {
          color: colors.crosshair,
          width: 1,
          style: 3,
          labelBackgroundColor: colors.cardBg
        },
        horzLine: {
          color: colors.crosshair,
          width: 1,
          style: 3,
          labelBackgroundColor: colors.cardBg
        }
      },
      rightPriceScale: {
        borderColor: colors.border,
        autoScale: true,
        scaleMargins: {
          top: 0.08,
          bottom: 0.22
        }
      },
      timeScale: {
        borderColor: colors.border,
        timeVisible: true,
        secondsVisible: config.interval === '1s',
        rightOffset: this.defaultRightOffset || 12,
        barSpacing: 6,
        minBarSpacing: 0.5
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
    };

    const chart = LightweightCharts.createChart(canvasContainer, chartOptions);

    // 1. Candlestick series
    let mainSeries;
    if (config.chartType === 'line') {
      mainSeries = chart.addLineSeries({
        color: '#2962FF',
        lineWidth: 2
      });
    } else if (config.chartType === 'area') {
      mainSeries = chart.addAreaSeries({
        topColor: 'rgba(41, 98, 255, 0.4)',
        bottomColor: 'rgba(41, 98, 255, 0.0)',
        lineColor: '#2962FF',
        lineWidth: 2
      });
    } else {
      const candleColors = this.getCandlePaletteColors();
      mainSeries = chart.addCandlestickSeries({
        upColor: candleColors.upColor,
        downColor: candleColors.downColor,
        borderUpColor: candleColors.upColor,
        borderDownColor: candleColors.downColor,
        wickUpColor: candleColors.upColor,
        wickDownColor: candleColors.downColor
      });
    }

    // 2. Volume series
    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: '', // Overlay on separate margin
      scaleMargins: {
        top: 0.85,
        bottom: 0.0
      }
    });

    // 3. Bollinger Bands series
    const bbUpper = chart.addLineSeries({
      color: 'rgba(41, 98, 255, 0.8)',
      lineWidth: 1,
      lineStyle: 0,
      priceLineVisible: false
    });
    const bbMiddle = chart.addLineSeries({
      color: 'rgba(255, 145, 0, 0.8)',
      lineWidth: 1,
      lineStyle: 2,
      priceLineVisible: false
    });
    const bbLower = chart.addLineSeries({
      color: 'rgba(41, 98, 255, 0.8)',
      lineWidth: 1,
      lineStyle: 0,
      priceLineVisible: false
    });

    // 4. RSI sub-pane series
    const rsiSeries = chart.addLineSeries({
      color: '#E040FB',
      lineWidth: 1.5,
      priceScaleId: 'rsi_scale',
      priceLineVisible: false
    });
    chart.priceScale('rsi_scale').applyOptions({
      borderColor: colors.border
    });

    // 5. MACD series (MACD line, Signal line, Histogram)
    const macdLineSeries = chart.addLineSeries({
      color: '#00E5FF',
      lineWidth: 1.5,
      priceScaleId: 'macd_scale',
      priceLineVisible: false
    });
    const macdSignalSeries = chart.addLineSeries({
      color: '#FF5252',
      lineWidth: 1.5,
      priceScaleId: 'macd_scale',
      priceLineVisible: false
    });
    const macdHistSeries = chart.addHistogramSeries({
      priceScaleId: 'macd_scale',
      priceLineVisible: false
    });
    chart.priceScale('macd_scale').applyOptions({
      borderColor: colors.border
    });

    // 6. Gaussian Channel series (Overlay on main price scale)
    const gaussUpper = chart.addLineSeries({
      color: 'rgba(8, 153, 129, 0.75)',
      lineWidth: 1,
      lineStyle: 0,
      priceLineVisible: false
    });
    const gaussMiddle = chart.addLineSeries({
      color: '#00E5FF',
      lineWidth: 1.5,
      lineStyle: 0,
      priceLineVisible: false
    });
    const gaussLower = chart.addLineSeries({
      color: 'rgba(242, 54, 69, 0.75)',
      lineWidth: 1,
      lineStyle: 0,
      priceLineVisible: false
    });

    // 7. Stochastic RSI sub-pane series (%K and %D)
    const stochKSeries = chart.addLineSeries({
      color: '#00E5FF',
      lineWidth: 1.5,
      priceScaleId: 'stochrsi_scale',
      priceLineVisible: false
    });
    const stochDSeries = chart.addLineSeries({
      color: '#FFD600',
      lineWidth: 1.5,
      priceScaleId: 'stochrsi_scale',
      priceLineVisible: false
    });
    chart.priceScale('stochrsi_scale').applyOptions({
      borderColor: colors.border
    });

    // 8. Fractal Harmonic Oscillator sub-pane series
    const fractalSeries = chart.addLineSeries({
      color: '#00E5FF',
      lineWidth: 1.5,
      priceScaleId: 'fractal_scale',
      priceLineVisible: false
    });
    chart.priceScale('fractal_scale').applyOptions({
      borderColor: colors.border
    });

    // 9. Adaptive EFV (Composite & Energy) sub-pane series
    const adptefvCompSeries = chart.addLineSeries({
      color: '#2962FF',
      lineWidth: 2,
      priceScaleId: 'adptefv_scale',
      priceLineVisible: false
    });
    const adptefvEnergySeries = chart.addLineSeries({
      color: '#FF5252',
      lineWidth: 1,
      priceScaleId: 'adptefv_scale',
      priceLineVisible: false
    });
    chart.priceScale('adptefv_scale').applyOptions({
      borderColor: colors.border
    });

    // 10. BTC Confluence & Pi Cycle 2 (Combined, Pi Cycle, and Position Sizing)
    const picycleCombinedSeries = chart.addLineSeries({
      color: '#2962FF',
      lineWidth: 2,
      priceScaleId: 'picycle_scale',
      priceLineVisible: false
    });
    const picyclePiSeries = chart.addLineSeries({
      color: '#E040FB',
      lineWidth: 1.5,
      priceScaleId: 'picycle_scale',
      priceLineVisible: false
    });
    const picyclePosSeries = chart.addLineSeries({
      color: '#FFD600',
      lineWidth: 1,
      lineStyle: 2,
      priceScaleId: 'picycle_scale',
      priceLineVisible: false
    });
    chart.priceScale('picycle_scale').applyOptions({
      borderColor: colors.border
    });

    const wrapper = {
      id,
      config,
      chart,
      mainSeries,
      volumeSeries,
      bbSeries: { upper: bbUpper, middle: bbMiddle, lower: bbLower },
      gaussianSeries: { upper: gaussUpper, middle: gaussMiddle, lower: gaussLower },
      rsiSeries,
      stochRsiSeries: { k: stochKSeries, d: stochDSeries },
      macdSeries: { line: macdLineSeries, signal: macdSignalSeries, hist: macdHistSeries },
      fractalSeries,
      adptefvSeries: { composite: adptefvCompSeries, energy: adptefvEnergySeries },
      picycleSeries: { combined: picycleCombinedSeries, piCycle: picyclePiSeries, posSize: picyclePosSeries },
      customPineSeries: [],
      pineMarkersMap: new Map(),
      horizontalLines: [],
      candles: [],
      unsubscribeWs: null,
      destroyed: false,
      _isLoaded: false,
      cellEl: cellDOM,
      canvasContainerEl: canvasContainer,
      tickerEl: cellDOM.querySelector(`#ticker-${id}`),
      tickerPriceEl: cellDOM.querySelector('.price-val'),
      tickerChangeEl: cellDOM.querySelector('.change-val'),
      indBarEl: cellDOM.querySelector(`#ind-bar-${id}`),
      subPaneLayerEl: cellDOM.querySelector(`#ind-subpane-layer-${id}`),
      loaderEl: cellDOM.querySelector(`#loader-${id}`),
      offlineBadgeEl: cellDOM.querySelector(`#offline-badge-${id}`),
      symbolEl: cellDOM.querySelector('.symbol-text'),
      exchangeBadgeEl: cellDOM.querySelector('.exchange-badge'),
      intervalTextEl: cellDOM.querySelector(`#interval-btn-${id} span`),
      intervalMenuEl: cellDOM.querySelector(`#interval-menu-${id}`),
      linkGroupBtnEl: cellDOM.querySelector(`#link-group-btn-${id}`),
      vpvrBtnEl: cellDOM.querySelector(`#btn-vpvr-${id}`),
      refreshBtnEl: cellDOM.querySelector(`#btn-refresh-${id}`)
    };

    // Apply initial scale margins based on indicators
    this.updateScaleMargins(wrapper);

    // Crosshair sync
    this.setupCrosshairSync(wrapper, chart, id);

    // Attach Drawing Engine overlay canvas
    if (window.drawingEngine) {
      window.drawingEngine.attachToChart(wrapper);
    }

    // Create Auction Market Theory overlay canvas (VPVR & Session TPO)
    let amtCanvas = canvasContainer.querySelector(`#amt-canvas-${id}`);
    if (!amtCanvas) {
      amtCanvas = document.createElement('canvas');
      amtCanvas.id = `amt-canvas-${id}`;
      amtCanvas.className = 'chart-amt-overlay';
      canvasContainer.appendChild(amtCanvas);
    }
    wrapper.amtCanvas = amtCanvas;

    // Coalesce AMT and sub-pane scale updates across scroll, zoom, and pointer drags
    chart.timeScale().subscribeVisibleTimeRangeChange(() => {
      this.scheduleOverlayRender(wrapper);
    });
    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      this.scheduleOverlayRender(wrapper);
    });
    canvasContainer.addEventListener('wheel', () => {
      this.scheduleOverlayRender(wrapper);
    }, { passive: true });
    canvasContainer.addEventListener('mousemove', (e) => {
      if (e.buttons > 0) {
        this.scheduleOverlayRender(wrapper);
      }
    });

    return wrapper;
  }

  scheduleOverlayRender(wrapper) {
    if (!wrapper || wrapper.destroyed || wrapper._overlayRafPending) return;
    wrapper._overlayRafPending = true;
    requestAnimationFrame(() => {
      wrapper._overlayRafPending = false;
      if (!wrapper || wrapper.destroyed || !this.isChartVisible(wrapper.id)) return;
      this.renderAuctionMarketTheory(wrapper);
      this.updateSubPaneScaleLabels(wrapper);
    });
  }

  /**
   * Fast binary search to find candle closest to targetTime (O(log N))
   */
  findCandleByTime(candles, targetTime) {
    if (!candles || candles.length === 0) return null;
    let low = 0;
    let high = candles.length - 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const t = candles[mid].time;
      if (t === targetTime) return candles[mid];
      if (t < targetTime) low = mid + 1;
      else high = mid - 1;
    }
    if (low >= candles.length) return candles[candles.length - 1];
    if (high < 0) return candles[0];
    return Math.abs(candles[low].time - targetTime) < Math.abs(candles[high].time - targetTime)
      ? candles[low]
      : candles[high];
  }

  /**
   * Setup crosshair synchronization for a chart
   */
  setupCrosshairSync(wrapper, chart, id) {
    chart.subscribeCrosshairMove((param) => {
      if (!this.crosshairSync || this.isSyncingCrosshair) return;

      if (!param || !param.time || !param.point) {
        this.isSyncingCrosshair = true;
        try {
          this.charts.forEach((otherWrapper, otherId) => {
            if (otherId !== id && otherWrapper.chart && !otherWrapper.destroyed) {
              try {
                otherWrapper.chart.clearCrosshairPosition();
              } catch (e) {}
            }
          });
          if (window.dualScreenManager) {
            window.dualScreenManager.broadcastCrosshair(id, null);
          }
        } finally {
          this.isSyncingCrosshair = false;
        }
        return;
      }

      this.isSyncingCrosshair = true;
      try {
        this.charts.forEach((otherWrapper, otherId) => {
          if (otherId !== id && otherWrapper.chart && !otherWrapper.destroyed && otherWrapper.candles && otherWrapper.candles.length > 0) {
            try {
              const candle = this.findCandleByTime(otherWrapper.candles, param.time);
              const price = candle ? candle.close : otherWrapper.candles[otherWrapper.candles.length - 1].close;
              otherWrapper.chart.setCrosshairPosition(price, param.time, otherWrapper.mainSeries);
            } catch (e) {}
          }
        });
        if (window.dualScreenManager) {
          window.dualScreenManager.broadcastCrosshair(id, param.time);
        }
      } finally {
        this.isSyncingCrosshair = false;
      }
    });
  }

  /**
   * Metadata definitions for all supported sub-pane indicators
   */
  getSubPaneDefinitions() {
    return [
      {
        id: 'macd',
        scaleId: 'macd_scale',
        label: 'MACD',
        color: '#00E5FF',
        fixedLevels: [0],
        getSeries: (w) => w.macdSeries?.line,
        formatVal: (v) => v.toFixed(2)
      },
      {
        id: 'rsi',
        scaleId: 'rsi_scale',
        label: 'RSI (14)',
        color: '#E040FB',
        fixedLevels: [70, 50, 30],
        getSeries: (w) => w.rsiSeries,
        formatVal: (v) => Math.round(v).toString()
      },
      {
        id: 'stochrsi',
        scaleId: 'stochrsi_scale',
        label: 'StochRSI',
        color: '#FFD600',
        fixedLevels: [80, 50, 20],
        getSeries: (w) => w.stochRsiSeries?.k,
        formatVal: (v) => Math.round(v).toString()
      },
      {
        id: 'fractal',
        scaleId: 'fractal_scale',
        label: 'Fractal',
        color: '#00E5FF',
        fixedLevels: [0],
        getSeries: (w) => w.fractalSeries,
        formatVal: (v) => v.toFixed(2)
      },
      {
        id: 'adptefv',
        scaleId: 'adptefv_scale',
        label: 'AdaptEFV',
        color: '#FF9100',
        fixedLevels: [70, 50, 30],
        getSeries: (w) => w.adptefvSeries?.composite,
        formatVal: (v) => v.toFixed(1)
      },
      {
        id: 'picycle',
        scaleId: 'picycle_scale',
        label: 'PiCycle',
        color: '#E040FB',
        fixedLevels: [70, 50, 30],
        getSeries: (w) => w.picycleSeries?.combined,
        formatVal: (v) => v.toFixed(1)
      }
    ];
  }

  getActiveSubPanes(wrapper) {
    if (!wrapper || !wrapper.config || !wrapper.config.indicators) return [];
    const allDefs = this.getSubPaneDefinitions();
    return allDefs.filter((def) => {
      return wrapper.config.indicators.some((ind) => ind.id === def.id && ind.enabled);
    });
  }

  /**
   * Dynamically configure non-overlapping vertical scale margins
   * with custom user-adjusted heights and vertical scale zooms.
   */
  updateScaleMargins(wrapper, skipOverlayRebuild = false) {
    if (!wrapper || !wrapper.chart || wrapper.destroyed) return;

    if (this.hideAllIndicators) {
      wrapper.chart.priceScale('right').applyOptions({
        autoScale: true,
        scaleMargins: { top: 0.05, bottom: 0.05 }
      });
      wrapper._subPaneLayout = [];
      if (!skipOverlayRebuild) this.renderSubPaneOverlays(wrapper);
      return;
    }

    if (!wrapper.config.subPaneHeights) wrapper.config.subPaneHeights = {};
    if (!wrapper.config.subPaneZooms) wrapper.config.subPaneZooms = {};

    const hasVol = wrapper.config.indicators.some((ind) => ind.id === 'volume' && ind.enabled);
    const activePanes = this.getActiveSubPanes(wrapper);
    const count = activePanes.length;

    if (count === 0) {
      wrapper.chart.priceScale('right').applyOptions({
        autoScale: true,
        scaleMargins: { top: 0.05, bottom: hasVol ? 0.15 : 0.05 }
      });
      if (hasVol && wrapper.volumeSeries) {
        wrapper.volumeSeries.priceScale().applyOptions({
          scaleMargins: { top: 0.82, bottom: 0.02 }
        });
      }
      wrapper._subPaneLayout = [];
      if (!skipOverlayRebuild) this.renderSubPaneOverlays(wrapper);
      return;
    }

    const isMobile = window.innerWidth <= 768;
    const defaultPaneHeight = isMobile
      ? Math.min(0.24, 0.54 / count)
      : Math.min(0.22, 0.60 / count);

    // 1. Determine raw requested height per sub-pane
    const paneHeights = activePanes.map((p) => {
      const saved = wrapper.config.subPaneHeights[p.scaleId];
      if (typeof saved === 'number' && saved >= 0.06 && saved <= 0.55) {
        return saved;
      }
      return defaultPaneHeight;
    });

    // 2. Clamp total sub-panes height so the main price chart always retains at least 32%
    const maxTotalHeight = isMobile ? 0.62 : 0.68;
    let sumHeights = paneHeights.reduce((a, b) => a + b, 0);
    if (sumHeights > maxTotalHeight) {
      const factor = maxTotalHeight / sumHeights;
      for (let k = 0; k < paneHeights.length; k++) {
        paneHeights[k] = Math.max(0.06, paneHeights[k] * factor);
      }
      sumHeights = paneHeights.reduce((a, b) => a + b, 0);
    }

    // 3. Configure main price scale and volume scale margins
    const totalBottomMargin = sumHeights + 0.03;
    wrapper.chart.priceScale('right').applyOptions({
      autoScale: true,
      scaleMargins: { top: 0.05, bottom: totalBottomMargin }
    });

    if (hasVol && wrapper.volumeSeries) {
      wrapper.volumeSeries.priceScale().applyOptions({
        scaleMargins: {
          top: Math.max(0.08, 1 - totalBottomMargin - 0.20),
          bottom: totalBottomMargin
        }
      });
    }

    // 4. Calculate stacked vertical bands from bottom up
    // activePanes[0] is top sub-pane; activePanes[count - 1] is bottommost sub-pane right above timeScale
    const subPaneLayout = [];
    let accBottom = 0.015; // small breathing margin above bottom timeScale

    for (let i = count - 1; i >= 0; i--) {
      const def = activePanes[i];
      const h = paneHeights[i];
      const bandBottom = accBottom;
      const bandTop = 1 - (bandBottom + h);
      const bandHeight = h;
      accBottom += h + 0.012; // 0.012 gap for splitter line

      // Vertical Zoom within this sub-pane (default = 1.0, range 0.25 to 2.5)
      const rawZoom = wrapper.config.subPaneZooms[def.scaleId];
      const zoom = (typeof rawZoom === 'number' && rawZoom >= 0.25 && rawZoom <= 3.0) ? rawZoom : 1.0;

      let effectiveSpan;
      if (zoom <= 1.0) {
        effectiveSpan = Math.max(0.02, bandHeight * 0.84 * zoom);
      } else {
        effectiveSpan = Math.min(bandHeight * 0.96, bandHeight * (0.84 + (zoom - 1) * 0.10));
      }

      const innerPad = Math.max(0.002, (bandHeight - effectiveSpan) / 2);
      const scaleTop = Math.max(0.005, Math.min(0.99, bandTop + innerPad));
      const scaleBottom = Math.max(0.005, Math.min(0.99, bandBottom + innerPad));

      try {
        wrapper.chart.priceScale(def.scaleId).applyOptions({
          autoScale: true,
          scaleMargins: { top: scaleTop, bottom: scaleBottom }
        });
      } catch (e) {
        console.warn(`[ChartManager] Error setting scaleMargins for ${def.scaleId}:`, e);
      }

      subPaneLayout[i] = {
        def,
        index: i,
        bandTop,
        bandBottom,
        bandHeight,
        scaleTop,
        scaleBottom,
        zoom
      };
    }

    wrapper._subPaneLayout = subPaneLayout;
    if (!skipOverlayRebuild) {
      this.renderSubPaneOverlays(wrapper);
    }
  }

  /**
   * Reposition existing sub-pane DOM nodes in-place (preserves active dragged nodes)
   */
  repositionSubPaneOverlays(wrapper) {
    if (!wrapper || wrapper.destroyed || !wrapper._subPaneDomItems || !wrapper._subPaneLayout) return;
    const container = wrapper.canvasContainerEl || document.getElementById(`canvas-container-${wrapper.id}`);
    if (!container) return;
    const clientH = container.clientHeight;
    const clientW = container.clientWidth;
    if (clientH <= 0 || clientW <= 0) return;

    const plotHeight = Math.max(40, clientH - 26);
    wrapper._subPaneLayout.forEach((item, idx) => {
      const domEntry = wrapper._subPaneDomItems[idx];
      if (!domEntry) return;
      domEntry.itemRef.current = item;
      const topPx = Math.round(item.bandTop * plotHeight);
      const heightPx = Math.round(item.bandHeight * plotHeight);
      domEntry.splitter.style.top = `${topPx}px`;
      domEntry.splitter.style.width = `${clientW}px`;
      domEntry.tag.style.top = `${topPx + 4}px`;
      domEntry.scaleZone.style.top = `${topPx}px`;
      domEntry.scaleZone.style.height = `${heightPx}px`;
    });

    this.updateSubPaneScaleLabels(wrapper);
  }

  /**
   * Render interactive DOM splitters and separate right scales for sub-panes
   */
  renderSubPaneOverlays(wrapper) {
    if (!wrapper || wrapper.destroyed) return;
    const layer = wrapper.subPaneLayerEl || document.getElementById(`ind-subpane-layer-${wrapper.id}`);
    if (!layer) return;

    if (this.hideAllIndicators || !wrapper._subPaneLayout || wrapper._subPaneLayout.length === 0) {
      layer.innerHTML = '';
      wrapper._subPaneDomItems = [];
      return;
    }

    const container = wrapper.canvasContainerEl || document.getElementById(`canvas-container-${wrapper.id}`);
    if (!container) return;
    const clientH = container.clientHeight;
    const clientW = container.clientWidth;
    if (clientH <= 0 || clientW <= 0) return;

    const timeAxisH = 26;
    const plotHeight = Math.max(40, clientH - timeAxisH);
    const rightScaleW = 54;

    layer.innerHTML = '';
    wrapper._subPaneDomItems = [];

    wrapper._subPaneLayout.forEach((item) => {
      const topPx = Math.round(item.bandTop * plotHeight);
      const heightPx = Math.round(item.bandHeight * plotHeight);
      const itemRef = { current: item };

      // 1. Draggable Horizontal Splitter Handle at the top of the sub-pane
      const splitter = document.createElement('div');
      splitter.className = 'ind-pane-splitter';
      splitter.style.top = `${topPx}px`;
      splitter.style.width = `${clientW}px`;
      splitter.title = `გამყოფი: ჩაეჭიდეთ ${item.def.label}-ის ასაწევ/დასაწევად • 2x კლიკი: Auto-ზომა`;

      const pill = document.createElement('span');
      pill.className = 'ind-splitter-pill';
      splitter.appendChild(pill);

      this.attachSplitterDrag(splitter, wrapper, itemRef, plotHeight);
      layer.appendChild(splitter);

      // 2. Sub-pane Label Tag (Top-left of the sub-pane)
      const tag = document.createElement('span');
      tag.className = 'ind-pane-tag';
      tag.style.top = `${topPx + 4}px`;
      tag.style.color = item.def.color;
      tag.textContent = item.def.label;
      tag.title = `${item.def.label} • დააჭირეთ გამოსართავად`;
      tag.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleIndicator(wrapper.id, item.def.id);
      });
      layer.appendChild(tag);

      // 3. Separate Right-Scale Zone for this indicator
      const scaleZone = document.createElement('div');
      scaleZone.className = 'ind-scale-zone';
      scaleZone.id = `ind-scale-${wrapper.id}-${item.def.id}`;
      scaleZone.style.top = `${topPx}px`;
      scaleZone.style.height = `${heightPx}px`;
      scaleZone.style.width = `${rightScaleW}px`;
      scaleZone.title = `${item.def.label} შკალა • დრაგინგით გაწელვა/შეკუმშვა • 2x კლიკი: Auto-შკალა`;

      this.attachScaleZoneDrag(scaleZone, wrapper, itemRef, plotHeight);
      layer.appendChild(scaleZone);

      wrapper._subPaneDomItems.push({ scaleId: item.def.scaleId, splitter, tag, scaleZone, itemRef });
    });

    // Refresh live labels and ticks
    this.updateSubPaneScaleLabels(wrapper);
  }

  /**
   * Splitter drag logic (resizes pane height in-place without destroying dragged DOM)
   */
  attachSplitterDrag(splitter, wrapper, itemRef, plotHeight) {
    let startY = 0;
    let startHeight = 0;
    let isDragging = false;
    let lastTap = 0;

    const onStart = (clientY, e) => {
      e.stopPropagation();
      e.preventDefault();
      if (wrapper._activeDragCleanup) wrapper._activeDragCleanup(true);
      const curItem = itemRef.current;
      startY = clientY;
      startHeight = curItem.bandHeight;
      isDragging = true;
      splitter.classList.add('dragging');

      const onMove = (moveY) => {
        if (!isDragging || wrapper.destroyed) return;
        const container = wrapper.canvasContainerEl || document.getElementById(`canvas-container-${wrapper.id}`);
        const curPlotH = container ? Math.max(40, container.clientHeight - 26) : plotHeight;
        const dy = moveY - startY;
        const deltaRatio = -dy / curPlotH;
        const newH = Math.max(0.08, Math.min(0.52, startHeight + deltaRatio));
        wrapper.config.subPaneHeights[curItem.def.scaleId] = Math.round(newH * 1000) / 1000;
        this.updateScaleMargins(wrapper, true);
        this.repositionSubPaneOverlays(wrapper);
      };

      const onEnd = (aborted = false) => {
        if (!isDragging) return;
        isDragging = false;
        splitter.classList.remove('dragging');
        window.removeEventListener('mousemove', mouseMoveHandler);
        window.removeEventListener('mouseup', mouseUpHandler);
        window.removeEventListener('touchmove', touchMoveHandler);
        window.removeEventListener('touchend', touchEndHandler);
        if (wrapper._activeDragCleanup === onEnd) wrapper._activeDragCleanup = null;
        if (!aborted && !wrapper.destroyed && window.app && window.app.saveCurrentState) {
          window.app.saveCurrentState();
        }
      };

      const mouseMoveHandler = (ev) => onMove(ev.clientY);
      const mouseUpHandler = () => onEnd(false);
      const touchMoveHandler = (ev) => {
        if (ev.touches.length > 0) onMove(ev.touches[0].clientY);
      };
      const touchEndHandler = () => onEnd(false);

      wrapper._activeDragCleanup = onEnd;
      window.addEventListener('mousemove', mouseMoveHandler, { passive: false });
      window.addEventListener('mouseup', mouseUpHandler);
      window.addEventListener('touchmove', touchMoveHandler, { passive: false });
      window.addEventListener('touchend', touchEndHandler);
    };

    splitter.addEventListener('mousedown', (e) => {
      onStart(e.clientY, e);
    });

    splitter.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTap < 350) {
          e.preventDefault();
          e.stopPropagation();
          delete wrapper.config.subPaneHeights[itemRef.current.def.scaleId];
          this.updateScaleMargins(wrapper);
          if (window.app && window.app.saveCurrentState) window.app.saveCurrentState();
          return;
        }
        lastTap = now;
        onStart(e.touches[0].clientY, e);
      }
    }, { passive: false });

    splitter.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      delete wrapper.config.subPaneHeights[itemRef.current.def.scaleId];
      this.updateScaleMargins(wrapper);
      if (window.app && window.app.saveCurrentState) {
        window.app.saveCurrentState();
      }
    });
  }

  /**
   * Scale zone drag logic (scales indicator amplitude vertically in-place)
   */
  attachScaleZoneDrag(scaleZone, wrapper, itemRef, plotHeight) {
    let startY = 0;
    let startZoom = 1.0;
    let isDragging = false;
    let lastTap = 0;

    const onStart = (clientY, e) => {
      e.stopPropagation();
      e.preventDefault();
      if (wrapper._activeDragCleanup) wrapper._activeDragCleanup(true);
      const curItem = itemRef.current;
      startY = clientY;
      startZoom = wrapper.config.subPaneZooms[curItem.def.scaleId] || 1.0;
      isDragging = true;
      scaleZone.classList.add('dragging');

      const onMove = (moveY) => {
        if (!isDragging || wrapper.destroyed) return;
        const container = wrapper.canvasContainerEl || document.getElementById(`canvas-container-${wrapper.id}`);
        const curPlotH = container ? Math.max(40, container.clientHeight - 26) : plotHeight;
        const dy = moveY - startY;
        const zoomDelta = -dy / (curPlotH * 0.35);
        const newZoom = Math.max(0.25, Math.min(2.8, startZoom + zoomDelta));
        wrapper.config.subPaneZooms[curItem.def.scaleId] = Math.round(newZoom * 100) / 100;
        this.updateScaleMargins(wrapper, true);
        this.repositionSubPaneOverlays(wrapper);
      };

      const onEnd = (aborted = false) => {
        if (!isDragging) return;
        isDragging = false;
        scaleZone.classList.remove('dragging');
        window.removeEventListener('mousemove', mouseMoveHandler);
        window.removeEventListener('mouseup', mouseUpHandler);
        window.removeEventListener('touchmove', touchMoveHandler);
        window.removeEventListener('touchend', touchEndHandler);
        if (wrapper._activeDragCleanup === onEnd) wrapper._activeDragCleanup = null;
        if (!aborted && !wrapper.destroyed && window.app && window.app.saveCurrentState) {
          window.app.saveCurrentState();
        }
      };

      const mouseMoveHandler = (ev) => onMove(ev.clientY);
      const mouseUpHandler = () => onEnd(false);
      const touchMoveHandler = (ev) => {
        if (ev.touches.length > 0) onMove(ev.touches[0].clientY);
      };
      const touchEndHandler = () => onEnd(false);

      wrapper._activeDragCleanup = onEnd;
      window.addEventListener('mousemove', mouseMoveHandler, { passive: false });
      window.addEventListener('mouseup', mouseUpHandler);
      window.addEventListener('touchmove', touchMoveHandler, { passive: false });
      window.addEventListener('touchend', touchEndHandler);
    };

    scaleZone.addEventListener('mousedown', (e) => {
      onStart(e.clientY, e);
    });

    scaleZone.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTap < 350) {
          e.preventDefault();
          e.stopPropagation();
          delete wrapper.config.subPaneZooms[itemRef.current.def.scaleId];
          this.updateScaleMargins(wrapper);
          if (window.app && window.app.saveCurrentState) window.app.saveCurrentState();
          return;
        }
        lastTap = now;
        onStart(e.touches[0].clientY, e);
      }
    }, { passive: false });

    scaleZone.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      delete wrapper.config.subPaneZooms[itemRef.current.def.scaleId];
      this.updateScaleMargins(wrapper);
      if (window.app && window.app.saveCurrentState) {
        window.app.saveCurrentState();
      }
    });
  }

  /**
   * Update scale level ticks and live value pill for each sub-pane
   */
  updateSubPaneScaleLabels(wrapper) {
    if (!wrapper || wrapper.destroyed || !wrapper._subPaneLayout || !this.isChartVisible(wrapper.id)) return;
    const container = wrapper.canvasContainerEl || document.getElementById(`canvas-container-${wrapper.id}`);
    if (!container) return;
    const clientH = container.clientHeight;
    if (clientH <= 0) return;
    const plotHeight = Math.max(40, clientH - 26);

    wrapper._subPaneLayout.forEach((item, idx) => {
      const domEntry = wrapper._subPaneDomItems && wrapper._subPaneDomItems[idx];
      const scaleZone = domEntry?.scaleZone || document.getElementById(`ind-scale-${wrapper.id}-${item.def.id}`);
      if (!scaleZone) return;

      scaleZone.textContent = '';
      const series = item.def.getSeries(wrapper);
      if (!series) return;

      const topPx = Math.round(item.bandTop * plotHeight);
      const heightPx = Math.round(item.bandHeight * plotHeight);

      // Render fixed or dynamic scale level ticks (e.g. 70, 50, 30 for RSI)
      const levels = item.def.fixedLevels || [0];
      levels.forEach((lvl) => {
        try {
          const coord = series.priceToCoordinate(lvl);
          if (coord !== null && !isNaN(coord)) {
            const relY = Math.round(coord - topPx);
            if (relY >= 4 && relY <= heightPx - 4) {
              const tick = document.createElement('span');
              tick.className = 'ind-scale-tick';
              tick.style.top = `${relY}px`;
              tick.textContent = lvl.toString();
              scaleZone.appendChild(tick);
            }
          }
        } catch (e) {}
      });

      // Render live value badge for all sub-pane indicator types
      let liveVal = null;
      if (item.def.id === 'rsi') liveVal = wrapper._lastRsiVal;
      else if (item.def.id === 'macd') liveVal = wrapper._lastMacdVal;
      else if (item.def.id === 'stochrsi') liveVal = wrapper._lastStochRsiVal;
      else if (item.def.id === 'fractal') liveVal = wrapper._lastFractalVal;
      else if (item.def.id === 'adptefv') liveVal = wrapper._lastAdaptEfvVal;
      else if (item.def.id === 'picycle') liveVal = wrapper._lastPiCycleVal;

      if (liveVal !== undefined && liveVal !== null && Number.isFinite(liveVal)) {
        try {
          const liveY = series.priceToCoordinate(liveVal);
          if (liveY !== null && !isNaN(liveY)) {
            const relY = Math.max(8, Math.min(heightPx - 8, Math.round(liveY - topPx)));
            const badge = document.createElement('span');
            badge.className = 'ind-scale-live';
            badge.style.top = `${relY}px`;
            badge.style.backgroundColor = item.def.color;
            badge.textContent = item.def.formatVal ? item.def.formatVal(liveVal) : liveVal.toFixed(1);
            scaleZone.appendChild(badge);
          }
        } catch (e) {}
      }
    });
  }

  /**
   * Update Floating Indicator Pill Bar on Chart Canvas
   */
  updateIndicatorBarDOM(wrapper) {
    const bar = wrapper.indBarEl || document.getElementById(`ind-bar-${wrapper.id}`);
    if (!bar) return;

    if (this.hideAllIndicators) {
      bar.innerHTML = '<span class="ind-pill disabled" title="Clean Mode აქტიურია">ინდიკატორები: Off</span>';
      return;
    }

    bar.innerHTML = ChartManager.INDICATOR_META.map((item) => {
      const configInd = wrapper.config.indicators.find((i) => i.id === item.id);
      const isEnabled = configInd ? configInd.enabled : false;
      const eyeIcon = isEnabled
        ? '<svg class="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>'
        : '<svg class="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m2 2 20 20"/><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/></svg>';

      const safeLabel = this.escapeHtml(item.pillLabel);
      const safeId = this.escapeHtml(item.id);

      return `
        <span class="ind-pill ${item.pillClass} ${isEnabled ? 'active' : 'disabled'}"
              title="დააჭირეთ ${safeLabel}-ის ${isEnabled ? 'გამოსართავად' : 'ჩასართავად'}"
              onclick="event.stopPropagation(); window.chartManager.toggleIndicator(${wrapper.id}, '${safeId}')">
          ${eyeIcon}
          <span>${safeLabel}</span>
        </span>
      `;
    }).join('');
  }

  /**
   * Toggle a specific indicator on a chart directly
   */
  toggleIndicator(chartId, indId) {
    const wrapper = this.charts.get(chartId);
    if (!wrapper) return;

    let found = wrapper.config.indicators.find((i) => i.id === indId);
    let newState = true;
    if (found) {
      found.enabled = !found.enabled;
      newState = found.enabled;
    } else {
      wrapper.config.indicators.push({ id: indId, enabled: true });
      newState = true;
    }

    const btn = (indId === 'vpvr' && wrapper.vpvrBtnEl) ? wrapper.vpvrBtnEl : document.getElementById(`btn-${indId}-${chartId}`);
    if (btn) btn.classList.toggle('active', newState);
    this.syncGlobalIndicatorButtons();

    this.applyDataToChart(wrapper, wrapper.candles, false);
    if (window.app && window.app.saveCurrentState) {
      window.app.saveCurrentState();
    }

    const meta = ChartManager.INDICATOR_META.find((m) => m.id === indId);
    const title = meta ? meta.label : indId;
    if (window.showToast) {
      window.showToast(title, `${title} ${newState ? 'ჩაირთო ✅' : 'გაითიშა ❌'}`, newState ? 'success' : 'info');
    }
  }

  /**
   * Toggle an indicator across all 16 charts simultaneously
   */
  toggleAllChartsIndicator(indId, broadcast = true) {
    let enabledCount = 0;
    this.charts.forEach((w) => {
      const found = w.config.indicators.find((i) => i.id === indId);
      if (found && found.enabled) enabledCount++;
    });

    const targetState = enabledCount < this.charts.size / 2;

    this.charts.forEach((wrapper) => {
      let found = wrapper.config.indicators.find((i) => i.id === indId);
      if (found) {
        found.enabled = targetState;
      } else {
        wrapper.config.indicators.push({ id: indId, enabled: targetState });
      }
      const btn = (indId === 'vpvr' && wrapper.vpvrBtnEl) ? wrapper.vpvrBtnEl : document.getElementById(`btn-${indId}-${wrapper.id}`);
      if (btn) btn.classList.toggle('active', targetState);

      if (wrapper._isLoaded && wrapper.candles && wrapper.candles.length > 0) {
        this.applyDataToChart(wrapper, wrapper.candles, false);
      } else {
        this.updateIndicatorBarDOM(wrapper);
      }
    });

    const globalBtnId = indId === 'volume' ? 'btn-toggle-global-vol' : `btn-toggle-global-${indId}`;
    const globalBtn = document.getElementById(globalBtnId);
    if (globalBtn) globalBtn.classList.toggle('active', targetState);

    if (broadcast && window.dualScreenManager && typeof window.dualScreenManager.broadcastIndicatorToggle === 'function') {
      window.dualScreenManager.broadcastIndicatorToggle(indId);
    }

    if (window.app && window.app.saveCurrentState) {
      window.app.saveCurrentState();
    }

    const meta = ChartManager.INDICATOR_META.find((m) => m.id === indId);
    const title = meta ? meta.shortTitle : indId;
    if (window.showToast) {
      window.showToast(title, `ყველა 16 ჩარტზე: ${title} ${targetState ? 'ჩაირთო ✅' : 'გაითიშა ❌'}`, targetState ? 'success' : 'info');
    }
    return targetState;
  }

  /**
   * Refresh a single chart
   */
  async refreshChart(id) {
    const wrapper = this.charts.get(id);
    if (!wrapper) return;

    const btn = wrapper.refreshBtnEl || document.getElementById(`btn-refresh-${id}`);
    if (btn) btn.classList.add('spinning');

    wrapper._isLoaded = true;
    await this.loadChartData(wrapper);

    if (btn) {
      setTimeout(() => btn.classList.remove('spinning'), 600);
    }
    if (window.showToast) {
      window.showToast('განახლება', `${wrapper.config.symbol} (${wrapper.config.interval}) განახლდა`, 'info');
    }
  }

  /**
   * Refresh visible charts simultaneously (hidden charts stay lazy until shown)
   */
  async refreshAllCharts(broadcast = true) {
    const btn = document.getElementById('btn-refresh-all');
    if (btn) btn.classList.add('spinning');

    if (broadcast && window.dualScreenManager && typeof window.dualScreenManager.broadcastRefreshAll === 'function') {
      window.dualScreenManager.broadcastRefreshAll();
    }

    const promises = [];
    this.charts.forEach((wrapper) => {
      if (this.isChartVisible(wrapper.id)) {
        wrapper._isLoaded = true;
        promises.push(this.loadChartData(wrapper));
      } else {
        if (wrapper.unsubscribeWs) {
          wrapper.unsubscribeWs();
          wrapper.unsubscribeWs = null;
        }
        wrapper._isLoaded = false;
      }
    });
    await Promise.all(promises);

    if (btn) {
      setTimeout(() => btn.classList.remove('spinning'), 600);
    }
    if (window.showToast) {
      window.showToast('განახლება', 'აქტიური ჩარტები წარმატებით განახლდა', 'success');
    }
  }

  /**
   * Load Historical Klines and connect WebSocket
   */
  async loadChartData(wrapper) {
    if (!wrapper || wrapper.destroyed) return;
    wrapper._isLoaded = true;
    const reqToken = (wrapper._loadToken = (wrapper._loadToken || 0) + 1);
    const { id, config } = wrapper;
    const loader = wrapper.loaderEl || document.getElementById(`loader-${id}`);
    if (loader) loader.style.display = 'flex';

    if (wrapper.unsubscribeWs) {
      wrapper.unsubscribeWs();
      wrapper.unsubscribeWs = null;
    }

    try {
      const klines = await window.dataFeedManager.fetchHistoricalKlines(
        config.exchange,
        config.marketType,
        config.symbol,
        config.interval,
        500
      );

      if (reqToken !== wrapper._loadToken || wrapper.destroyed) return;

      const hasData = Array.isArray(klines) && klines.length > 0;
      if (hasData) {
        wrapper.candles = klines;
      }

      const isReferenceSeries = hasData && klines.some((k) => k.isReference);
      const offlineBadge = wrapper.offlineBadgeEl || document.getElementById(`offline-badge-${id}`);
      if (offlineBadge) {
        if (!hasData) {
          offlineBadge.style.display = 'inline-block';
          offlineBadge.textContent = 'NO DATA';
          offlineBadge.style.background = 'rgba(242, 54, 69, 0.2)';
          offlineBadge.style.color = '#ff5252';
          offlineBadge.style.cursor = 'pointer';
          offlineBadge.title = 'მონაცემები მიუწვდომელია — დაჭირე ხელახლა ჩასატვირთად';
          offlineBadge.onclick = (ev) => {
            if (ev) ev.stopPropagation();
            this.loadChartData(wrapper);
          };
        } else if (isReferenceSeries) {
          offlineBadge.style.display = 'inline-block';
          offlineBadge.textContent = 'REFERENCE';
          offlineBadge.style.background = 'rgba(255, 214, 0, 0.18)';
          offlineBadge.style.color = '#ffd600';
          offlineBadge.style.cursor = 'default';
          offlineBadge.title = 'ხელით შედგენილი საცნობარო ისტორია — ავტომატურად არ განახლდება';
          offlineBadge.onclick = null;
        } else {
          offlineBadge.style.display = 'none';
          offlineBadge.onclick = null;
        }
      }

      if (hasData) {
        this.applyDataToChart(wrapper, klines, true);
      } else if (window.app && window.app.showToast) {
        window.app.showToast(
          'მონაცემები მიუწვდომელია',
          `${config.symbol} · ${config.interval} — ბირჟა არ პასუხობს. სცადე ხელახლა.`,
          'error'
        );
      }

      // Subscribe to real-time tick updates
      wrapper.unsubscribeWs = window.dataFeedManager.subscribeKlines(
        config.exchange,
        config.marketType,
        config.symbol,
        config.interval,
        (liveCandle) => {
          if (reqToken !== wrapper._loadToken || wrapper.destroyed) return;
          this.handleLiveCandle(wrapper, liveCandle);
        }
      );
    } catch (e) {
      console.warn(`[ChartManager] Error loading chart ${id}:`, e);
    } finally {
      if (reqToken === wrapper._loadToken && !wrapper.destroyed && loader) {
        loader.style.display = 'none';
      }
    }
  }

  _computeAndApplyStdIndicators(wrapper, candles, includeCustomPine = true) {
    if (!wrapper || wrapper.destroyed || !candles || candles.length === 0) return;

    const getInd = (id) => wrapper.config.indicators.find((ind) => ind.id === id);

    // 1. Bollinger Bands
    const bbInd = getInd('bb');
    const hasBB = Boolean(bbInd && bbInd.enabled);
    wrapper.bbSeries.upper.applyOptions({ visible: hasBB });
    wrapper.bbSeries.middle.applyOptions({ visible: hasBB });
    wrapper.bbSeries.lower.applyOptions({ visible: hasBB });
    if (hasBB) {
      const p = bbInd.params || {};
      const bb = IndicatorsEngine.calculateBollingerBands(candles, p.period || 20, p.mult || 2.0, p.source || 'close');
      wrapper.bbSeries.upper.setData(bb.upper);
      wrapper.bbSeries.middle.setData(bb.middle);
      wrapper.bbSeries.lower.setData(bb.lower);
    } else {
      wrapper.bbSeries.upper.setData([]);
      wrapper.bbSeries.middle.setData([]);
      wrapper.bbSeries.lower.setData([]);
    }

    // 2. Gaussian Channel (Overlay)
    const gaussInd = getInd('gaussian');
    const hasGauss = Boolean(gaussInd && gaussInd.enabled);
    wrapper.gaussianSeries.upper.applyOptions({ visible: hasGauss });
    wrapper.gaussianSeries.middle.applyOptions({ visible: hasGauss });
    wrapper.gaussianSeries.lower.applyOptions({ visible: hasGauss });
    if (hasGauss) {
      const p = gaussInd.params || {};
      const gc = IndicatorsEngine.calculateGaussianChannel(candles, p.period || 20, p.poles || 4, p.mult || 1.414);
      wrapper.gaussianSeries.upper.setData(gc.upper);
      wrapper.gaussianSeries.middle.setData(gc.middle);
      wrapper.gaussianSeries.lower.setData(gc.lower);
    } else {
      wrapper.gaussianSeries.upper.setData([]);
      wrapper.gaussianSeries.middle.setData([]);
      wrapper.gaussianSeries.lower.setData([]);
    }

    // 3. RSI
    const rsiInd = getInd('rsi');
    const hasRSI = Boolean(rsiInd && rsiInd.enabled);
    wrapper.rsiSeries.applyOptions({ visible: hasRSI });
    if (hasRSI) {
      const p = rsiInd.params || {};
      const rsi = IndicatorsEngine.calculateRSI(candles, p.length || 14, p.source || 'close');
      wrapper.rsiSeries.setData(rsi);
      wrapper._lastRsiVal = rsi.length > 0 ? rsi[rsi.length - 1].value : undefined;
    } else {
      wrapper.rsiSeries.setData([]);
      wrapper._lastRsiVal = undefined;
    }

    // 4. Stochastic RSI
    const stochInd = getInd('stochrsi');
    const hasStochRSI = Boolean(stochInd && stochInd.enabled);
    wrapper.stochRsiSeries.k.applyOptions({ visible: hasStochRSI });
    wrapper.stochRsiSeries.d.applyOptions({ visible: hasStochRSI });
    if (hasStochRSI) {
      const p = stochInd.params || {};
      const stoch = IndicatorsEngine.calculateStochRSI(
        candles,
        p.rsiPeriod || 14,
        p.stochPeriod || 14,
        p.smoothK || 3,
        p.smoothD || 3
      );
      wrapper.stochRsiSeries.k.setData(stoch.k);
      wrapper.stochRsiSeries.d.setData(stoch.d);
      wrapper._lastStochRsiVal = stoch.k.length > 0 ? stoch.k[stoch.k.length - 1].value : undefined;
    } else {
      wrapper.stochRsiSeries.k.setData([]);
      wrapper.stochRsiSeries.d.setData([]);
      wrapper._lastStochRsiVal = undefined;
    }

    // 5. MACD
    const macdInd = getInd('macd');
    const hasMACD = Boolean(macdInd && macdInd.enabled);
    wrapper.macdSeries.line.applyOptions({ visible: hasMACD });
    wrapper.macdSeries.signal.applyOptions({ visible: hasMACD });
    wrapper.macdSeries.hist.applyOptions({ visible: hasMACD });
    if (hasMACD) {
      const p = macdInd.params || {};
      const macd = IndicatorsEngine.calculateMACD(candles, p.fast || 12, p.slow || 26, p.signal || 9, p.source || 'close');
      wrapper.macdSeries.line.setData(macd.macd);
      wrapper.macdSeries.signal.setData(macd.signal);
      wrapper.macdSeries.hist.setData(macd.hist);
      wrapper._lastMacdVal = macd.macd.length > 0 ? macd.macd[macd.macd.length - 1].value : undefined;
    } else {
      wrapper.macdSeries.line.setData([]);
      wrapper.macdSeries.signal.setData([]);
      wrapper.macdSeries.hist.setData([]);
      wrapper._lastMacdVal = undefined;
    }

    // 6. Fractal Harmonic
    const fracInd = getInd('fractal');
    const hasFractal = Boolean(fracInd && fracInd.enabled);
    wrapper.fractalSeries.applyOptions({ visible: hasFractal });
    let fractalSignals = [];
    if (hasFractal) {
      const fh = IndicatorsEngine.calculateFractalHarmonic(candles, fracInd.params || {});
      wrapper.fractalSeries.setData(fh.oscillator);
      wrapper._lastFractalVal = fh.oscillator.length > 0 ? fh.oscillator[fh.oscillator.length - 1].value : undefined;
      fractalSignals = fh.signals || [];
    } else {
      wrapper.fractalSeries.setData([]);
      wrapper._lastFractalVal = undefined;
    }

    // 7. Adaptive EFV (Energy, Frequency, Vibration)
    const efvInd = getInd('adptefv');
    const hasAdaptEFV = Boolean(efvInd && efvInd.enabled);
    wrapper.adptefvSeries.composite.applyOptions({ visible: hasAdaptEFV });
    wrapper.adptefvSeries.energy.applyOptions({ visible: hasAdaptEFV });
    let efvSignals = [];
    if (hasAdaptEFV) {
      const efv = IndicatorsEngine.calculateAdaptiveEFV(candles, efvInd.params || {});
      wrapper.adptefvSeries.composite.setData(efv.composite);
      wrapper.adptefvSeries.energy.setData(efv.energy);
      wrapper._lastAdaptEfvVal = efv.composite.length > 0 ? efv.composite[efv.composite.length - 1].value : undefined;
      efvSignals = efv.signals || [];
    } else {
      wrapper.adptefvSeries.composite.setData([]);
      wrapper.adptefvSeries.energy.setData([]);
      wrapper._lastAdaptEfvVal = undefined;
    }

    // 8. BTC Confluence & Pi Cycle 2
    const piInd = getInd('picycle');
    const hasPiCycle = Boolean(piInd && piInd.enabled);
    wrapper.picycleSeries.combined.applyOptions({ visible: hasPiCycle });
    wrapper.picycleSeries.piCycle.applyOptions({ visible: hasPiCycle });
    wrapper.picycleSeries.posSize.applyOptions({ visible: hasPiCycle });
    let piSignals = [];
    if (hasPiCycle) {
      const pc = IndicatorsEngine.calculateBtcConfluencePiCycle(candles, piInd.params || {});
      wrapper.picycleSeries.combined.setData(pc.combined);
      wrapper.picycleSeries.piCycle.setData(pc.piCycle);
      wrapper.picycleSeries.posSize.setData(pc.positionSize);
      wrapper._lastPiCycleVal = pc.combined.length > 0 ? pc.combined[pc.combined.length - 1].value : undefined;
      piSignals = pc.signals || [];
    } else {
      wrapper.picycleSeries.combined.setData([]);
      wrapper.picycleSeries.piCycle.setData([]);
      wrapper.picycleSeries.posSize.setData([]);
      wrapper._lastPiCycleVal = undefined;
    }

    // Markers for signals on main series
    const markers = [];
    if (hasFractal) {
      fractalSignals.forEach((s) => {
        markers.push({
          time: s.time,
          position: s.type === 'BUY' ? 'belowBar' : 'aboveBar',
          color: s.type === 'BUY' ? '#00E676' : '#FF1744',
          shape: s.type === 'BUY' ? 'arrowUp' : 'arrowDown',
          text: `Fractal ${s.type}`
        });
      });
    }
    if (hasAdaptEFV) {
      efvSignals.forEach((s) => {
        const isBuy = s.type.includes('BUY');
        const isStrong = s.type.includes('STRONG');
        markers.push({
          time: s.time,
          position: isBuy ? 'belowBar' : 'aboveBar',
          color: isStrong ? (isBuy ? '#00E676' : '#FF1744') : (isBuy ? '#26A69A' : '#EF5350'),
          shape: isBuy ? 'arrowUp' : 'arrowDown',
          text: isStrong ? (isBuy ? 'Strong BUY' : 'Strong SELL') : (isBuy ? 'BUY' : 'SELL')
        });
      });
    }
    if (hasPiCycle) {
      piSignals.forEach((s) => {
        let pos = 'belowBar', color = '#00E676', shape = 'arrowUp', text = 'Pi Long';
        if (s.type === 'LONG') {
          pos = 'belowBar';
          color = '#00E676';
          shape = 'arrowUp';
          text = `Long (${s.size}%)`;
        } else if (s.type === 'SHORT') {
          pos = 'aboveBar';
          color = '#FF1744';
          shape = 'arrowDown';
          text = `Short (${s.size}%)`;
        } else if (s.type === 'PI_TOP') {
          pos = 'aboveBar';
          color = '#E040FB';
          shape = 'circle';
          text = '🔥 PI CYCLE TOP';
        } else if (s.type === 'PI_BOTTOM') {
          pos = 'belowBar';
          color = '#00E5FF';
          shape = 'circle';
          text = '🟢 PI CYCLE BOTTOM';
        }
        markers.push({ time: s.time, position: pos, color, shape, text });
      });
    }
    wrapper.stdMarkers = markers;
    this.syncChartMarkers(wrapper);

    // 9. Custom Pine Script Indicators
    if (wrapper.customPineSeries && wrapper.customPineSeries.length > 0) {
      wrapper.customPineSeries.forEach((item) => {
        try { item.series.applyOptions({ visible: true }); } catch {}
      });
      if (includeCustomPine) {
        this.reapplyCustomPineScripts(wrapper);
      }
    }
  }

  /**
   * Apply calculated indicator series to the chart
   */
  applyDataToChart(wrapper, candles, resetView = true) {
    if (!candles || candles.length === 0 || !wrapper || wrapper.destroyed) return;

    let displayCandles = candles;
    if (wrapper.config.chartType === 'heikinashi') {
      displayCandles = IndicatorsEngine.convertToHeikinAshi(candles);
      if (displayCandles.length > 0) {
        wrapper._lastHaBar = displayCandles[displayCandles.length - 1];
        wrapper._prevHaBar = displayCandles.length >= 2 ? displayCandles[displayCandles.length - 2] : displayCandles[displayCandles.length - 1];
      }
    } else if (wrapper.config.chartType === 'line' || wrapper.config.chartType === 'area') {
      displayCandles = candles.map((c) => ({ time: c.time, value: c.close }));
    } else {
      displayCandles = candles.map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close
      }));
    }

    wrapper.mainSeries.setData(displayCandles);

    // Maintain uniform standard right margin offset across all charts & force autoscale on new data
    if (resetView) {
      try {
        wrapper.chart.priceScale('right').applyOptions({
          autoScale: true
        });
        wrapper.chart.timeScale().applyOptions({
          rightOffset: this.defaultRightOffset || 12
        });
        wrapper.chart.timeScale().fitContent();
      } catch (e) {}
    }

    // Update dynamic scale margins
    this.updateScaleMargins(wrapper);

    // Volume series (Honors toggle and Clean Mode)
    const hasVol = wrapper.config.indicators.some((ind) => ind.id === 'volume' && ind.enabled);
    const isVolVisible = hasVol && !this.hideAllIndicators;
    wrapper.volumeSeries.applyOptions({ visible: isVolVisible });
    if (isVolVisible) {
      const p = this.getCandlePaletteColors();
      const volData = candles.map((c) => ({
        time: c.time,
        value: c.volume,
        color: c.close >= c.open ? p.volUp : p.volDown
      }));
      wrapper.volumeSeries.setData(volData);
    } else {
      wrapper.volumeSeries.setData([]);
    }

    // Indicators calculations
    if (!this.hideAllIndicators) {
      this._computeAndApplyStdIndicators(wrapper, candles, true);
    } else {
      // Clear and hide all indicators in Clean Mode
      wrapper.volumeSeries.applyOptions({ visible: false });
      wrapper.volumeSeries.setData([]);
      wrapper.bbSeries.upper.applyOptions({ visible: false });
      wrapper.bbSeries.middle.applyOptions({ visible: false });
      wrapper.bbSeries.lower.applyOptions({ visible: false });
      wrapper.bbSeries.upper.setData([]);
      wrapper.bbSeries.middle.setData([]);
      wrapper.bbSeries.lower.setData([]);
      wrapper.gaussianSeries.upper.applyOptions({ visible: false });
      wrapper.gaussianSeries.middle.applyOptions({ visible: false });
      wrapper.gaussianSeries.lower.applyOptions({ visible: false });
      wrapper.gaussianSeries.upper.setData([]);
      wrapper.gaussianSeries.middle.setData([]);
      wrapper.gaussianSeries.lower.setData([]);
      wrapper.rsiSeries.applyOptions({ visible: false });
      wrapper.rsiSeries.setData([]);
      wrapper.stochRsiSeries.k.applyOptions({ visible: false });
      wrapper.stochRsiSeries.d.applyOptions({ visible: false });
      wrapper.stochRsiSeries.k.setData([]);
      wrapper.stochRsiSeries.d.setData([]);
      wrapper.macdSeries.line.applyOptions({ visible: false });
      wrapper.macdSeries.signal.applyOptions({ visible: false });
      wrapper.macdSeries.hist.applyOptions({ visible: false });
      wrapper.macdSeries.line.setData([]);
      wrapper.macdSeries.signal.setData([]);
      wrapper.macdSeries.hist.setData([]);
      wrapper.fractalSeries.applyOptions({ visible: false });
      wrapper.fractalSeries.setData([]);
      wrapper.adptefvSeries.composite.applyOptions({ visible: false });
      wrapper.adptefvSeries.energy.applyOptions({ visible: false });
      wrapper.adptefvSeries.composite.setData([]);
      wrapper.adptefvSeries.energy.setData([]);
      wrapper.picycleSeries.combined.applyOptions({ visible: false });
      wrapper.picycleSeries.piCycle.applyOptions({ visible: false });
      wrapper.picycleSeries.posSize.applyOptions({ visible: false });
      wrapper.picycleSeries.combined.setData([]);
      wrapper.picycleSeries.piCycle.setData([]);
      wrapper.picycleSeries.posSize.setData([]);
      if (wrapper.customPineSeries && wrapper.customPineSeries.length > 0) {
        wrapper.customPineSeries.forEach((item) => {
          try { item.series.applyOptions({ visible: false }); } catch {}
        });
      }
      wrapper.mainSeries.setMarkers([]);
    }

    // Update indicator pill bar DOM
    this.updateIndicatorBarDOM(wrapper);

    if (!this.isChartVisible(wrapper.id)) return;

    // Update Header Price Ticker
    const lastCandle = candles[candles.length - 1];
    this.updateHeaderTicker(wrapper.id, lastCandle);

    // Render synced drawings
    if (window.drawingEngine) {
      window.drawingEngine.renderChartDrawings(wrapper);
    }

    // Render Active Price Alerts
    this.renderChartAlerts(wrapper);

    // Render Auction Market Theory (VPVR & Session TPO)
    this.renderAuctionMarketTheory(wrapper);

    // Update Sub-pane scale labels and live pills
    this.updateSubPaneScaleLabels(wrapper);
  }

  handleLiveCandle(wrapper, liveCandle) {
    if (!liveCandle || !wrapper || wrapper.destroyed) return;
    const bucketTime = DataFeedManager.getBucketTime(liveCandle.time, wrapper.config.interval);
    let barToUpdate = {
      time: bucketTime,
      open: liveCandle.open,
      high: liveCandle.high,
      low: liveCandle.low,
      close: liveCandle.close,
      volume: liveCandle.volume
    };
    let isNewBar = false;

    if (!wrapper.candles || wrapper.candles.length === 0) {
      wrapper.candles = [barToUpdate];
      isNewBar = true;
    } else {
      const last = wrapper.candles[wrapper.candles.length - 1];
      if (last.time === bucketTime) {
        last.high = Math.max(last.high, liveCandle.high);
        last.low = Math.min(last.low, liveCandle.low);
        last.close = liveCandle.close;
        if (typeof liveCandle.volumeDelta === 'number') {
          last.volume = Math.max(0, (last.volume || 0) + liveCandle.volumeDelta);
        } else if (typeof liveCandle.volume === 'number' && !liveCandle.isSynthetic) {
          last.volume = liveCandle.volume;
        }
        barToUpdate = last;
      } else if (bucketTime > last.time) {
        isNewBar = true;
        wrapper.candles.push(barToUpdate);
        if (wrapper.candles.length > 10000) wrapper.candles.shift();
      } else {
        return;
      }
    }

    // Update main series (do NOT pass bar.color so user candle palette applies to live bars)
    try {
      const chartType = wrapper.config?.chartType || 'candlestick';
      if (chartType === 'line' || chartType === 'area') {
        wrapper.mainSeries.update({
          time: barToUpdate.time,
          value: barToUpdate.close
        });
      } else if (chartType === 'heikinashi') {
        if (isNewBar && wrapper._lastHaBar) {
          wrapper._prevHaBar = wrapper._lastHaBar;
        }
        const baseHa = wrapper._prevHaBar || wrapper._lastHaBar;
        const haClose = (barToUpdate.open + barToUpdate.high + barToUpdate.low + barToUpdate.close) / 4;
        const haOpen = baseHa ? (baseHa.open + baseHa.close) / 2 : (barToUpdate.open + barToUpdate.close) / 2;
        const haHigh = Math.max(barToUpdate.high, haOpen, haClose);
        const haLow = Math.min(barToUpdate.low, haOpen, haClose);
        const haBar = {
          time: barToUpdate.time,
          open: haOpen,
          high: haHigh,
          low: haLow,
          close: haClose
        };
        wrapper._lastHaBar = haBar;
        wrapper.mainSeries.update(haBar);
      } else {
        wrapper.mainSeries.update({
          time: barToUpdate.time,
          open: barToUpdate.open,
          high: barToUpdate.high,
          low: barToUpdate.low,
          close: barToUpdate.close
        });
      }
    } catch (e) {}

    // Update volume only if enabled and not hidden
    const hasVol = wrapper.config.indicators.some((ind) => ind.id === 'volume' && ind.enabled);
    if (hasVol && !this.hideAllIndicators) {
      try {
        const p = this.getCandlePaletteColors();
        wrapper.volumeSeries.update({
          time: barToUpdate.time,
          value: barToUpdate.volume || 0,
          color: barToUpdate.close >= barToUpdate.open ? p.volUp : p.volDown
        });
      } catch (e) {}
    }

    // Check alerts (only on authentic live ticks)
    if (!liveCandle.isFallback && !liveCandle.isSynthetic && window.alertsManager) {
      window.alertsManager.checkPrice(wrapper.config.symbol, liveCandle.close);
    }

    // Update watchlist live price if matching
    if (window.app && window.app.updateWatchlistTicker) {
      window.app.updateWatchlistTicker(wrapper.config.symbol, liveCandle.close);
    }

    // Skip heavy DOM/indicator/canvas renders for hidden cells
    if (!this.isChartVisible(wrapper.id)) return;

    // Throttled live indicator refresh (on new bar or every 2 seconds)
    const now = Date.now();
    if (isNewBar || (now - (wrapper._lastLiveIndUpdate || 0) > 2000)) {
      wrapper._lastLiveIndUpdate = now;
      this.updateLiveIndicators(wrapper, isNewBar);
    }

    // Update header ticker using aggregated barToUpdate
    this.updateHeaderTicker(wrapper.id, barToUpdate);

    // Coalesce AMT overlays + scale labels if active
    if (wrapper.config.indicators.some((i) => (i.id === 'vpvr' || i.id === 'tpo') && i.enabled)) {
      this.scheduleOverlayRender(wrapper);
    }
  }

  updateLiveIndicators(wrapper, isNewBar = false) {
    if (!wrapper || wrapper.destroyed || !wrapper.candles || wrapper.candles.length < 2 || this.hideAllIndicators) return;
    this._computeAndApplyStdIndicators(wrapper, wrapper.candles, isNewBar);
    this.updateSubPaneScaleLabels(wrapper);
  }

  updateHeaderTicker(id, candle) {
    const wrapper = this.charts.get(id);
    const tickerEl = wrapper?.tickerEl || document.getElementById(`ticker-${id}`);
    if (!tickerEl || !candle || !Number.isFinite(candle.close)) return;

    const priceEl = wrapper?.tickerPriceEl || tickerEl.querySelector('.price-val');
    const changeEl = wrapper?.tickerChangeEl || tickerEl.querySelector('.change-val');
    if (!priceEl || !changeEl) return;

    const formattedPrice = candle.close >= 1
      ? candle.close.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })
      : candle.close.toFixed(6);

    const changePct = candle.open > 0 ? ((candle.close - candle.open) / candle.open) * 100 : 0;
    const isUp = candle.close >= candle.open;

    priceEl.textContent = `$${formattedPrice}`;
    priceEl.className = `price-val ${isUp ? 'up' : 'down'}`;

    changeEl.textContent = `${isUp ? '+' : ''}${changePct.toFixed(2)}%`;
    changeEl.className = `change-val ${isUp ? 'up' : 'down'}`;

    if (id === this.activeChartId && window.mobileManager) {
      window.mobileManager.updateHeaderPrice(formattedPrice, isUp);
    }
  }

  /**
   * Add a custom Pine Script indicator to chart (async Worker execution)
   */
  async addCustomPineIndicator(chartId, compiledScript) {
    const wrapper = this.charts.get(chartId);
    if (!wrapper || wrapper.destroyed || !wrapper.candles) return;

    const execResult = await window.pineEngine.execute(compiledScript, wrapper.candles);
    if (!execResult || wrapper.destroyed) return;

    if (!wrapper.customPineSeries) wrapper.customPineSeries = [];
    if (!wrapper.pineMarkersMap) wrapper.pineMarkersMap = new Map();

    const scriptKey = compiledScript.id || `pine_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const createdHlines = [];

    // Apply horizontal lines if any
    if (execResult.hlines && execResult.hlines.length > 0) {
      execResult.hlines.forEach((hl) => {
        try {
          const lineRef = wrapper.mainSeries.createPriceLine({
            price: hl.price,
            color: hl.color || '#787B86',
            lineWidth: 1,
            lineStyle: 2,
            axisLabelVisible: true,
            title: hl.title
          });
          createdHlines.push(lineRef);
        } catch (e) {}
      });
    }

    // Create line series for each plot
    execResult.plots.forEach((p, plotIdx) => {
      const isOverlay = execResult.overlay !== false;
      const seriesOpts = {
        color: p.color || '#2962FF',
        lineWidth: p.linewidth || 2,
        title: p.title
      };
      if (!isOverlay) {
        seriesOpts.priceScaleId = 'pine_osc_' + scriptKey;
        seriesOpts.scaleMargins = { top: 0.75, bottom: 0.02 };
      }
      const line = wrapper.chart.addLineSeries(seriesOpts);
      line.setData(p.data);
      wrapper.customPineSeries.push({
        scriptKey,
        series: line,
        plotIndex: plotIdx,
        title: p.title,
        compiledScript,
        hlines: plotIdx === 0 ? createdHlines : []
      });
    });

    // Merge markers per scriptKey
    wrapper.pineMarkersMap.set(scriptKey, execResult.markers || []);
    this.syncChartMarkers(wrapper);
  }

  async reapplyCustomPineScripts(wrapper) {
    if (!wrapper || wrapper.destroyed || !wrapper.customPineSeries || wrapper.customPineSeries.length === 0) return;

    // Group plots by scriptKey so each unique script executes ONCE per refresh
    const groups = new Map();
    wrapper.customPineSeries.forEach((item) => {
      if (!item.compiledScript) return;
      const key = item.scriptKey || 'default';
      if (!groups.has(key)) {
        groups.set(key, { compiledScript: item.compiledScript, items: [] });
      }
      groups.get(key).items.push(item);
    });

    if (!wrapper.pineMarkersMap) wrapper.pineMarkersMap = new Map();

    for (const [key, group] of groups.entries()) {
      const exec = await window.pineEngine.execute(group.compiledScript, wrapper.candles);
      if (wrapper.destroyed) return;
      group.items.forEach((item) => {
        const pIdx = item.plotIndex || 0;
        if (exec && exec.plots && exec.plots[pIdx]) {
          item.series.setData(exec.plots[pIdx].data);
        } else {
          item.series.setData([]);
        }
      });
      wrapper.pineMarkersMap.set(key, (exec && exec.markers) ? exec.markers : []);
    }
    this.syncChartMarkers(wrapper);
  }

  syncChartMarkers(wrapper) {
    if (!wrapper || !wrapper.mainSeries) return;
    const stdMarkers = wrapper.stdMarkers || [];
    const pineMarkers = [];
    if (wrapper.pineMarkersMap && wrapper.pineMarkersMap.size > 0) {
      wrapper.pineMarkersMap.forEach((arr) => {
        if (Array.isArray(arr) && arr.length > 0) pineMarkers.push(...arr);
      });
    } else if (wrapper.pineMarkers) {
      pineMarkers.push(...wrapper.pineMarkers);
    }
    const combined = [...stdMarkers, ...pineMarkers];
    if (combined.length > 0) {
      combined.sort((a, b) => a.time - b.time);
      wrapper.mainSeries.setMarkers(combined);
    } else {
      wrapper.mainSeries.setMarkers([]);
    }
  }

  /**
   * Layout Grid Switching (1x1, 2x2, 2x4, 4x2, 3x3, 4x4)
   */
  setLayout(layoutKey) {
    this.activeLayout = layoutKey;
    this.soloChartId = null;
    this.container.className = `grid-layout layout-${layoutKey}`;
    this.updateVisibilityByLayout();
    this.ensureVisibleChartsLoaded();
    this.reflowAllCharts();
  }

  setScreenMode(mode, layoutKey = '2x4') {
    this.screenMode = mode; // 'all', 'screen1', 'screen2'
    this.activeLayout = layoutKey;
    this.soloChartId = null;
    this.container.className = `grid-layout layout-${layoutKey}`;
    this.updateVisibilityByLayout();
    this.ensureVisibleChartsLoaded();
    this.reflowAllCharts();
  }

  updateVisibilityByLayout() {
    for (let i = 0; i < 16; i++) {
      const wrapper = this.charts.get(i);
      const cell = wrapper?.cellEl || document.getElementById(`chart-cell-${i}`);
      if (!cell) continue;

      const visible = this.isChartVisible(i);
      cell.style.display = visible ? 'flex' : 'none';
      cell.classList.toggle('solo-expanded', this.soloChartId !== null && i === this.soloChartId);
    }
  }

  toggleSoloView(id) {
    if (this.soloChartId === id) {
      // Exit solo view back to current grid
      this.soloChartId = null;
    } else {
      // Enter solo view
      this.soloChartId = id;
    }
    this.updateVisibilityByLayout();
    this.ensureVisibleChartsLoaded();
    this.reflowAllCharts();
  }

  /**
   * Reset time scale positions on all charts to uniform rightOffset
   */
  resetAllTimeScales(offset = this.defaultRightOffset) {
    this.defaultRightOffset = offset || 12;
    this.charts.forEach((wrapper) => {
      if (wrapper.chart) {
        try {
          wrapper.chart.timeScale().applyOptions({ rightOffset: this.defaultRightOffset });
          wrapper.chart.timeScale().resetTimeScale();
        } catch (e) {}
      }
    });
  }

  /**
   * Synchronize crosshair from external monitor / window
   */
  syncExternalCrosshair(time) {
    if (this.isSyncingCrosshair) return;
    this.isSyncingCrosshair = true;
    try {
      this.charts.forEach((wrapper) => {
        if (!wrapper.chart || wrapper.destroyed || !wrapper.candles || wrapper.candles.length === 0) return;
        try {
          if (!time) {
            wrapper.chart.clearCrosshairPosition();
          } else {
            const candle = this.findCandleByTime(wrapper.candles, time);
            const price = candle ? candle.close : wrapper.candles[wrapper.candles.length - 1].close;
            wrapper.chart.setCrosshairPosition(price, time, wrapper.mainSeries);
          }
        } catch (e) {}
      });
    } finally {
      this.isSyncingCrosshair = false;
    }
  }

  /**
   * Set global timeframe across all 16 charts (preserves distinct MTF setup)
   */
  async setGlobalInterval(interval, persist = true) {
    // If not already in global override mode, save the current distinct MTF intervals
    if (!this.savedMtfIntervals) {
      this.savedMtfIntervals = new Map();
      this.charts.forEach((wrapper, id) => {
        this.savedMtfIntervals.set(id, wrapper.config.interval);
      });
    }
    this.activeGlobalInterval = interval;

    const promises = [];
    this.charts.forEach((wrapper, id) => {
      promises.push(this.changeChartInterval(id, interval, false, false));
    });
    await Promise.all(promises);

    if (persist && window.app && window.app.saveCurrentState) {
      window.app.saveCurrentState();
    }
  }

  /**
   * Restore distinct multi-timeframe distribution across all 16 charts
   */
  async restoreMultiTimeframeIntervals() {
    this.activeGlobalInterval = null;

    const defaultIntervals = [
      '1m', '3m', '5m', '15m',
      '30m', '1h', '2h', '4h',
      '6h', '8h', '12h', '1d',
      '3d', '1w', '1M', '3M'
    ];

    // Priority 1: Check if saved intervals from previous setGlobalInterval exist
    let getTargetTf = (id) => defaultIntervals[id % defaultIntervals.length];

    if (this.savedMtfIntervals && this.savedMtfIntervals.size > 0) {
      const vals = [...this.savedMtfIntervals.values()];
      if (!vals.every((v) => v === vals[0])) {
        getTargetTf = (id) => this.savedMtfIntervals.get(id) || defaultIntervals[id % defaultIntervals.length];
      }
    } else if (window.app && window.app.currentWorkspace && Array.isArray(window.app.currentWorkspace.charts)) {
      // Priority 2: Use current workspace's saved original intervals
      getTargetTf = (id) => {
        const c = window.app.currentWorkspace.charts[id];
        return (c && c.interval) ? c.interval : defaultIntervals[id % defaultIntervals.length];
      };
    }

    const promises = [];
    this.charts.forEach((wrapper, id) => {
      const targetTf = getTargetTf(id);
      promises.push(this.changeChartInterval(id, targetTf, false, false));
    });
    await Promise.all(promises);

    this.savedMtfIntervals = null;
    document.querySelectorAll('.btn-global-tf').forEach((b) => b.classList.remove('active'));

    if (window.app && window.app.saveActiveSession) {
      window.app.saveActiveSession();
    }
  }

  /**
   * Cycle color link group: none -> red -> blue -> green -> none
   */
  cycleLinkGroup(id) {
    const wrapper = this.charts.get(id);
    if (!wrapper) return;
    const groups = ['none', 'red', 'blue', 'green'];
    const current = wrapper.config.linkGroup || 'none';
    const nextIdx = (groups.indexOf(current) + 1) % groups.length;
    const nextGroup = groups[nextIdx];
    wrapper.config.linkGroup = nextGroup;
    this.updateLinkGroupUI(id, nextGroup);

    if (window.showToast) {
      const label = nextGroup === 'none' ? 'გამორთულია' : `${nextGroup.toUpperCase()} ჯგუფი`;
      window.showToast('ჯგუფური ბმული', `ჩარტი #${id + 1}: ${label}`, 'info');
    }

    if (window.app && window.app.saveCurrentState) {
      window.app.saveCurrentState();
    }
  }

  updateLinkGroupUI(id, group) {
    const btn = document.getElementById(`link-group-btn-${id}`);
    if (!btn) return;
    btn.dataset.group = group;
    btn.className = `btn-link-group group-${group}`;
    const titles = {
      none: 'ჯგუფური ბმული: გამორთულია (დააჭირეთ ფერის ასარჩევად)',
      red: 'ჯგუფური ბმული: წითელი ჯგუფი (სიმბოლო და TF სინქრონიზდება)',
      blue: 'ჯგუფური ბმული: ლურჯი ჯგუფი (სიმბოლო და TF სინქრონიზდება)',
      green: 'ჯგუფური ბმული: მწვანე ჯგუფი (სიმბოლო და TF სინქრონიზდება)'
    };
    btn.title = titles[group] || titles.none;
  }

  /**
   * Change interval for a specific chart
   */
  async changeChartInterval(id, interval, saveState = true, syncGroup = true) {
    const wrapper = this.charts.get(id);
    if (!wrapper) return;

    wrapper.config.interval = interval;
    const btn = document.getElementById(`interval-btn-${id}`);
    if (btn) {
      btn.querySelector('span').textContent = interval;
    }

    const menu = document.getElementById(`interval-menu-${id}`);
    if (menu) menu.classList.remove('open');

    // Update timeVisible / secondsVisible & preserve uniform rightOffset
    wrapper.chart.applyOptions({
      timeScale: {
        secondsVisible: interval === '1s',
        rightOffset: this.defaultRightOffset || 12
      }
    });

    // If an individual chart changes manually, deselect the global timeframe buttons
    if (this.activeGlobalInterval && interval !== this.activeGlobalInterval) {
      this.activeGlobalInterval = null;
      document.querySelectorAll('.btn-global-tf').forEach((b) => b.classList.remove('active'));
    }

    if (this.isChartVisible(id)) {
      await this.loadChartData(wrapper);
    } else {
      if (wrapper.unsubscribeWs) {
        wrapper.unsubscribeWs();
        wrapper.unsubscribeWs = null;
      }
      wrapper._isLoaded = false;
    }

    // Propagate to other charts in the same color link group
    if (syncGroup && wrapper.config.linkGroup && wrapper.config.linkGroup !== 'none') {
      const grp = wrapper.config.linkGroup;
      const groupPromises = [];
      this.charts.forEach((otherWrapper, otherId) => {
        if (otherId !== id && otherWrapper.config?.linkGroup === grp) {
          groupPromises.push(this.changeChartInterval(otherId, interval, false, false));
        }
      });
      if (groupPromises.length > 0) {
        await Promise.all(groupPromises);
      }
    }

    if (saveState && window.app && window.app.saveCurrentState) {
      window.app.saveCurrentState();
    }
  }

  /**
   * Change symbol for a specific chart
   */
  async changeChartSymbol(id, symbol, exchange = 'binance', marketType = 'spot', syncGroup = true) {
    const wrapper = this.charts.get(id);
    if (!wrapper) return;

    const { sym, exchange: targetEx } = ChartManager.resolveExchange(symbol, exchange);
    const targetMarket = (marketType || 'spot').toLowerCase();

    wrapper.config.symbol = sym;
    wrapper.config.exchange = targetEx;
    wrapper.config.marketType = targetMarket;

    const symEl = wrapper.symbolEl || document.querySelector(`#chart-cell-${id} .symbol-text`);
    const badgeEl = wrapper.exchangeBadgeEl || document.querySelector(`#chart-cell-${id} .exchange-badge`);
    if (symEl) symEl.textContent = sym;
    if (badgeEl) badgeEl.textContent = targetEx === 'gateio' ? 'GATE.IO' : targetEx.toUpperCase();

    if (this.isChartVisible(id)) {
      await this.loadChartData(wrapper);
      try {
        wrapper.chart.priceScale('right').applyOptions({ autoScale: true });
        wrapper.chart.timeScale().fitContent();
      } catch (e) {}

      if (window.drawingEngine) {
        window.drawingEngine.renderChartDrawings(wrapper);
      }
    } else {
      if (wrapper.unsubscribeWs) {
        wrapper.unsubscribeWs();
        wrapper.unsubscribeWs = null;
      }
      wrapper._isLoaded = false;
    }

    if (id === this.activeChartId && window.mobileManager) {
      window.mobileManager.updateActiveChartUI(id);
    }

    // Propagate to other charts in the same color link group
    if (syncGroup && wrapper.config.linkGroup && wrapper.config.linkGroup !== 'none') {
      const grp = wrapper.config.linkGroup;
      const groupPromises = [];
      this.charts.forEach((otherWrapper, otherId) => {
        if (otherId !== id && otherWrapper.config?.linkGroup === grp) {
          groupPromises.push(this.changeChartSymbol(otherId, symbol, exchange, marketType, false));
        }
      });
      if (groupPromises.length > 0) {
        await Promise.all(groupPromises);
      }
    }

    if (syncGroup && window.app && window.app.saveCurrentState) {
      window.app.saveCurrentState();
    }
  }

  /**
   * Change symbol across all charts with concurrent fetching and scale synchronization
   */
  async changeAllChartsSymbol(symbol, exchange = 'binance', marketType = 'spot') {
    const { sym, exchange: targetEx } = ChartManager.resolveExchange(symbol, exchange);
    const targetMarket = (marketType || 'spot').toLowerCase();

    const loadPromises = [];
    this.charts.forEach((wrapper, id) => {
      wrapper.config.symbol = sym;
      wrapper.config.exchange = targetEx;
      wrapper.config.marketType = targetMarket;

      const symEl = wrapper.symbolEl || document.querySelector(`#chart-cell-${id} .symbol-text`);
      const badgeEl = wrapper.exchangeBadgeEl || document.querySelector(`#chart-cell-${id} .exchange-badge`);
      if (symEl) symEl.textContent = sym;
      if (badgeEl) badgeEl.textContent = targetEx === 'gateio' ? 'GATE.IO' : targetEx.toUpperCase();

      if (this.isChartVisible(id)) {
        loadPromises.push(this.loadChartData(wrapper));
      } else {
        if (wrapper.unsubscribeWs) {
          wrapper.unsubscribeWs();
          wrapper.unsubscribeWs = null;
        }
        wrapper._isLoaded = false;
      }
    });

    await Promise.all(loadPromises);

    // After visible data is loaded, ensure priceScale autoScale and fitContent are enforced
    this.charts.forEach((wrapper) => {
      if (!this.isChartVisible(wrapper.id)) return;
      try {
        wrapper.chart.priceScale('right').applyOptions({ autoScale: true });
        wrapper.chart.timeScale().fitContent();
      } catch (e) {}
    });

    if (window.drawingEngine) {
      window.drawingEngine.renderAllCharts();
    }

    if (window.mobileManager) {
      window.mobileManager.updateActiveChartUI(this.activeChartId);
    }

    if (window.app && window.app.saveCurrentState) {
      window.app.saveCurrentState();
    }
  }

  /**
   * Toggle clean mode (hide/show indicators)
   */
  toggleCleanMode(broadcast = true) {
    this.hideAllIndicators = !this.hideAllIndicators;
    this.charts.forEach((wrapper) => {
      if (wrapper._isLoaded && wrapper.candles && wrapper.candles.length > 0) {
        this.applyDataToChart(wrapper, wrapper.candles, false);
      } else {
        this.updateIndicatorBarDOM(wrapper);
      }
    });
    if (broadcast && window.dualScreenManager && typeof window.dualScreenManager.broadcastCleanMode === 'function') {
      window.dualScreenManager.broadcastCleanMode(this.hideAllIndicators);
    }
    return this.hideAllIndicators;
  }

  /**
   * Drawing: Add Support & Resistance horizontal line
   */
  addSupportLineAtCurrentPrice(id) {
    const wrapper = this.charts.get(id);
    if (!wrapper || !wrapper.candles || wrapper.candles.length === 0) return;

    const lastCandle = wrapper.candles[wrapper.candles.length - 1];
    const price = lastCandle.close;

    // Prefer drawingEngine so it supports selection, dragging, delete button, MTF sync
    if (window.drawingEngine) {
      const sym = wrapper.config.symbol.toUpperCase().replace('/', '');
      const validTime = lastCandle.time || Math.floor(Date.now() / 1000);
      const newId = `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const list = window.drawingEngine.getDrawingsForSymbol(sym);
      const hDrawing = {
        id: newId,
        type: 'horizontal',
        symbol: sym,
        color: window.drawingEngine.selectedColor || '#00E5FF',
        lineWidth: window.drawingEngine.lineWidth || 2,
        points: [{ time: validTime, price: price }]
      };
      list.push(hDrawing);
      window.drawingEngine.selectedDrawingId = newId;
      window.drawingEngine.saveToStorage();
      window.drawingEngine.broadcastDrawingUpdate();
      window.drawingEngine.renderAllCharts();
      window.drawingEngine.updateFloatingToolbar(wrapper);
      if (window.showToast) {
        window.showToast('ხაზი დამატებულია', `${wrapper.config.symbol} $${price.toLocaleString()} (წასაშლელად დააჭირეთ Delete ან 🗑️)`, 'success');
      }
      return;
    }

    const line = wrapper.mainSeries.createPriceLine({
      price: price,
      color: '#00E5FF',
      lineWidth: 2,
      lineStyle: 0,
      axisLabelVisible: true,
      title: 'S/R Level'
    });

    wrapper.horizontalLines.push(line);
    if (window.showToast) {
      window.showToast('ხაზი დამატებულია', `${wrapper.config.symbol} $${price.toLocaleString()}`, 'success');
    }
  }

  /**
   * Clear all drawings and horizontal price lines on a specific chart
   */
  clearDrawingsForChart(id) {
    const wrapper = this.charts.get(id);
    if (!wrapper) return;

    // 1. Remove any priceLines created on mainSeries
    if (wrapper.horizontalLines && wrapper.horizontalLines.length > 0) {
      wrapper.horizontalLines.forEach((line) => {
        try {
          wrapper.mainSeries.removePriceLine(line);
        } catch (e) {}
      });
      wrapper.horizontalLines = [];
    }

    // 2. Clear drawings from drawingEngine
    if (window.drawingEngine) {
      if (typeof window.drawingEngine.clearDrawingsForChart === 'function') {
        window.drawingEngine.clearDrawingsForChart(wrapper);
      } else {
        window.drawingEngine.clearDrawingsForSymbol(wrapper.config.symbol);
      }
    }

    if (window.showToast) {
      window.showToast('ნახაზები გასუფთავდა', `${wrapper.config.symbol}-ის ნახაზები და ხაზები წაიშალა 🗑️`, 'info');
    }
  }

  renderChartAlerts(wrapper) {
    if (!wrapper || !wrapper.mainSeries || !window.alertsManager) return;
    if (wrapper.alertPriceLines && Array.isArray(wrapper.alertPriceLines)) {
      wrapper.alertPriceLines.forEach((pl) => {
        try { wrapper.mainSeries.removePriceLine(pl); } catch (e) {}
      });
    }
    wrapper.alertPriceLines = [];

    const activeAlerts = window.alertsManager.getAlertsForChart(wrapper.id, wrapper.config?.symbol);
    if (!activeAlerts || activeAlerts.length === 0) return;

    activeAlerts.forEach((alert) => {
      try {
        const pl = wrapper.mainSeries.createPriceLine({
          price: alert.price,
          color: alert.triggered ? '#888888' : '#FFD600',
          lineWidth: 1.5,
          lineStyle: 2,
          axisLabelVisible: true,
          title: `🚨 Alert $${alert.price}`
        });
        wrapper.alertPriceLines.push(pl);
      } catch (e) {
        console.warn('[ChartManager] Failed to create price line for alert:', e);
      }
    });
  }

  promptAddAlert(id) {
    const wrapper = this.charts.get(id);
    if (!wrapper || !wrapper.candles || wrapper.candles.length === 0) return;

    const last = wrapper.candles[wrapper.candles.length - 1];
    const targetPriceStr = prompt(`შეიყვანეთ ალერტის ფასი (${wrapper.config.symbol}):`, last.close);
    if (!targetPriceStr) return;

    const price = parseFloat(targetPriceStr);
    if (isNaN(price)) return;

    const alert = window.alertsManager.addAlert(id, wrapper.config.symbol, price, last.close);
    this.renderChartAlerts(wrapper);

    if (window.showToast) {
      window.showToast('ალერტი გააქტიურდა', `${wrapper.config.symbol} ფასზე: $${alert.price}`, 'alert');
    }
  }

  setupResizeObserver() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }

    this.resizeObserver = new ResizeObserver(() => {
      this.reflowAllCharts();
    });

    this.resizeObserver.observe(this.container);
  }

  reflowAllCharts() {
    // A ResizeObserver can fire many times per frame; queue at most one reflow.
    if (this._reflowQueued) return;
    this._reflowQueued = true;
    requestAnimationFrame(() => {
      this._reflowQueued = false;
      this.charts.forEach((wrapper, id) => {
        const cell = document.getElementById(`chart-cell-${id}`);
        if (!cell || cell.style.display === 'none') return;

        const canvasEl = document.getElementById(`canvas-container-${id}`);
        if (canvasEl && wrapper.chart) {
          const w = canvasEl.clientWidth;
          const h = canvasEl.clientHeight;
          if (w > 0 && h > 0) {
            wrapper.chart.applyOptions({ width: w, height: h });
            this.renderSubPaneOverlays(wrapper);
          }
        }
      });
      if (window.drawingEngine) {
        window.drawingEngine.renderAllCharts();
      }
      this.renderAllAuctionMarketTheory();
    });
  }

  /**
   * Render Auction Market Theory (AMT) overlays across all active charts
   */
  renderAllAuctionMarketTheory() {
    this.charts.forEach((wrapper) => {
      this.renderAuctionMarketTheory(wrapper);
    });
  }

  /**
   * Render Auction Market Theory (AMT) overlays for a single chart wrapper:
   * 1. Visible Range Volume Profile (VPVR) with Buy/Sell Delta and Value Area (70%)
   * 2. Institutional Session TPO (Market Profile) with 30-min letters (A-Z) and Naked POCs
   */
  renderAuctionMarketTheory(wrapper) {
    if (!wrapper || !wrapper.chart || wrapper.destroyed) return;
    const canvas = wrapper.amtCanvas || document.getElementById(`amt-canvas-${wrapper.id}`);
    const clearAmtCanvas = () => {
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    if (this.hideAllIndicators || !this.isChartVisible(wrapper.id)) {
      clearAmtCanvas();
      return;
    }

    const hasVPVR = wrapper.config?.indicators?.some((i) => i.id === 'vpvr' && i.enabled);
    const hasTPO = wrapper.config?.indicators?.some((i) => i.id === 'tpo' && i.enabled);
    if (!hasVPVR && !hasTPO) {
      clearAmtCanvas();
      return;
    }

    if (!wrapper.candles || wrapper.candles.length === 0 || !window.VolumeProfileEngine) return;
    if (!canvas) return;
    const container = wrapper.canvasContainerEl || document.getElementById(`canvas-container-${wrapper.id}`);
    if (!container) return;

    const rect = container.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const expectedW = Math.round(rect.width * dpr);
    const expectedH = Math.round(rect.height * dpr);
    if (canvas.width !== expectedW || canvas.height !== expectedH) {
      canvas.width = expectedW;
      canvas.height = expectedH;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);

    const timeScale = wrapper.chart.timeScale();
    const visibleRange = timeScale.getVisibleRange();

    // 1. Render Visible Range Volume Profile (VPVR)
    if (hasVPVR) {
      const vpvrConfig = wrapper.config.indicators.find((i) => i.id === 'vpvr');
      const rowCount = vpvrConfig?.params?.rowCount || 70;
      const vaPercent = vpvrConfig?.params?.vaPercent || 0.70;
      const position = vpvrConfig?.params?.position || 'right';

      const profile = window.VolumeProfileEngine.calculateVPVR(wrapper.candles, visibleRange, { rowCount, vaPercent });
      if (profile && profile.bins && profile.bins.length > 0 && profile.maxBinVolume > 0) {
        const maxProfileWidth = Math.min(rect.width * 0.30, 190);
        const marginRight = 56; // clearance for right price scale
        const marginLeft = 6;

        profile.bins.forEach((bin) => {
          if (bin.totalVol <= 0) return;
          const yHigh = wrapper.mainSeries.priceToCoordinate(bin.priceHigh);
          const yLow = wrapper.mainSeries.priceToCoordinate(bin.priceLow);
          if (yHigh === null || yLow === null || isNaN(yHigh) || isNaN(yLow)) return;

          const binTop = Math.min(yHigh, yLow);
          const binHeight = Math.max(1.5, Math.abs(yHigh - yLow) - 0.5);

          if (binTop + binHeight < 0 || binTop > rect.height) return;

          const barWidth = (bin.totalVol / profile.maxBinVolume) * maxProfileWidth;
          const buyWidth = (bin.buyVol / bin.totalVol) * barWidth;
          const sellWidth = Math.max(0, barWidth - buyWidth);

          const startX = position === 'right' ? (rect.width - marginRight - barWidth) : marginLeft;

          // Value Area contrast styling
          const buyColor = bin.isInVA ? 'rgba(8, 153, 129, 0.85)' : 'rgba(8, 153, 129, 0.28)';
          const sellColor = bin.isInVA ? 'rgba(242, 54, 69, 0.85)' : 'rgba(242, 54, 69, 0.28)';

          ctx.fillStyle = buyColor;
          ctx.fillRect(startX, binTop, buyWidth, binHeight);

          ctx.fillStyle = sellColor;
          ctx.fillRect(startX + buyWidth, binTop, sellWidth, binHeight);
        });

        // POC Line & Price Badge
        const yPoc = wrapper.mainSeries.priceToCoordinate(profile.poc.price);
        if (yPoc !== null && !isNaN(yPoc) && yPoc >= 0 && yPoc <= rect.height) {
          ctx.save();
          ctx.strokeStyle = '#FF9800'; // Amber/Gold POC
          ctx.lineWidth = 1.8;
          ctx.setLineDash([6, 3]);
          ctx.beginPath();
          ctx.moveTo(0, yPoc);
          ctx.lineTo(rect.width - marginRight, yPoc);
          ctx.stroke();

          const pocText = `POC: $${profile.poc.price >= 100 ? profile.poc.price.toFixed(2) : profile.poc.price.toFixed(4)}`;
          ctx.font = 'bold 9px monospace';
          const txtW = ctx.measureText(pocText).width;
          const badgeX = position === 'right' ? (rect.width - marginRight - txtW - 10) : (marginLeft + 6);
          ctx.fillStyle = '#FF9800';
          ctx.fillRect(badgeX, yPoc - 7, txtW + 8, 14);
          ctx.fillStyle = '#000000';
          ctx.fillText(pocText, badgeX + 4, yPoc + 3.5);
          ctx.restore();
        }

        // VAH Line & Price Badge
        const yVah = wrapper.mainSeries.priceToCoordinate(profile.vah.price);
        if (yVah !== null && !isNaN(yVah) && yVah >= 0 && yVah <= rect.height) {
          ctx.save();
          ctx.strokeStyle = '#00E5FF'; // Cyan
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(0, yVah);
          ctx.lineTo(rect.width - marginRight, yVah);
          ctx.stroke();

          const vahText = `VAH: $${profile.vah.price >= 100 ? profile.vah.price.toFixed(2) : profile.vah.price.toFixed(4)}`;
          ctx.font = 'bold 8.5px monospace';
          const txtW = ctx.measureText(vahText).width;
          const badgeX = position === 'right' ? (rect.width - marginRight - txtW - 8) : (marginLeft + 6);
          ctx.fillStyle = 'rgba(0, 229, 255, 0.9)';
          ctx.fillRect(badgeX, yVah - 6.5, txtW + 6, 13);
          ctx.fillStyle = '#000000';
          ctx.fillText(vahText, badgeX + 3, yVah + 3);
          ctx.restore();
        }

        // VAL Line & Price Badge
        const yVal = wrapper.mainSeries.priceToCoordinate(profile.val.price);
        if (yVal !== null && !isNaN(yVal) && yVal >= 0 && yVal <= rect.height) {
          ctx.save();
          ctx.strokeStyle = '#00E5FF'; // Cyan
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(0, yVal);
          ctx.lineTo(rect.width - marginRight, yVal);
          ctx.stroke();

          const valText = `VAL: $${profile.val.price >= 100 ? profile.val.price.toFixed(2) : profile.val.price.toFixed(4)}`;
          ctx.font = 'bold 8.5px monospace';
          const txtW = ctx.measureText(valText).width;
          const badgeX = position === 'right' ? (rect.width - marginRight - txtW - 8) : (marginLeft + 6);
          ctx.fillStyle = 'rgba(0, 229, 255, 0.9)';
          ctx.fillRect(badgeX, yVal - 6.5, txtW + 6, 13);
          ctx.fillStyle = '#000000';
          ctx.fillText(valText, badgeX + 3, yVal + 3);
          ctx.restore();
        }
      }
    }

    // 2. Render Session TPO (Market Profile)
    if (hasTPO) {
      const tpoConfig = wrapper.config.indicators.find((i) => i.id === 'tpo');
      const tpoRowCount = tpoConfig?.params?.rowCount || 45;
      const lastCandle = wrapper.candles[wrapper.candles.length - 1];
      const cacheKey = `${wrapper.candles.length}_${lastCandle?.time}_${lastCandle?.close}_${tpoRowCount}`;
      let tpoSessions = wrapper._tpoCacheKey === cacheKey ? wrapper._tpoCache : null;
      if (!tpoSessions) {
        tpoSessions = window.VolumeProfileEngine.calculateTPO(wrapper.candles, { rowCount: tpoRowCount, vaPercent: 0.70 });
        wrapper._tpoCache = tpoSessions;
        wrapper._tpoCacheKey = cacheKey;
      }

      if (tpoSessions && tpoSessions.length > 0) {
        tpoSessions.forEach((sess) => {
          if (visibleRange && (sess.sessionEnd < visibleRange.from || sess.sessionStart > visibleRange.to)) {
            return;
          }

          const startX = timeScale.timeToCoordinate(sess.sessionStart);
          if (startX === null || isNaN(startX) || startX < -100 || startX > rect.width) return;

          // Initial Balance (IB bracket for A + B on left of session)
          if (sess.ib.high !== null && sess.ib.low !== null) {
            const yIbHigh = wrapper.mainSeries.priceToCoordinate(sess.ib.high);
            const yIbLow = wrapper.mainSeries.priceToCoordinate(sess.ib.low);
            if (yIbHigh !== null && yIbLow !== null) {
              ctx.save();
              ctx.strokeStyle = '#FFD600';
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.moveTo(startX - 4, yIbHigh);
              ctx.lineTo(startX - 4, yIbLow);
              ctx.stroke();
              ctx.restore();
            }
          }

          // TPO Letter Strings
          ctx.save();
          ctx.font = 'bold 8.5px monospace';
          sess.rows.forEach((row) => {
            if (row.tpoCount === 0) return;
            const yMid = wrapper.mainSeries.priceToCoordinate(row.priceMid);
            if (yMid === null || isNaN(yMid) || yMid < 0 || yMid > rect.height) return;

            if (row.isPOC) {
              ctx.fillStyle = '#FF9800'; // Gold POC
            } else if (row.isSinglePrint) {
              ctx.fillStyle = '#E040FB'; // Magenta Single Print
            } else if (row.isInVA) {
              ctx.fillStyle = '#00E5FF'; // Cyan Value Area
            } else {
              ctx.fillStyle = 'rgba(155, 163, 175, 0.65)'; // Dim outside VA
            }

            ctx.fillText(row.letterString, startX + 2, yMid + 3);
          });
          ctx.restore();

          // Naked POC (NPOC) ray
          if (sess.isNakedPOC) {
            const yPoc = wrapper.mainSeries.priceToCoordinate(sess.poc.price);
            if (yPoc !== null && !isNaN(yPoc) && yPoc >= 0 && yPoc <= rect.height) {
              ctx.save();
              ctx.strokeStyle = 'rgba(255, 82, 82, 0.85)';
              ctx.lineWidth = 1.2;
              ctx.setLineDash([5, 3]);
              ctx.beginPath();
              ctx.moveTo(startX, yPoc);
              ctx.lineTo(rect.width - 50, yPoc);
              ctx.stroke();

              ctx.font = 'bold 8px monospace';
              ctx.fillStyle = '#FF5252';
              ctx.fillText('NPOC', rect.width - 46, yPoc + 3);
              ctx.restore();
            }
          }
        });
      }
    }
  }

  setTheme(themeName) {
    this.currentTheme = themeName;
    const colors = this.getThemeColors(themeName);

    this.charts.forEach((wrapper) => {
      if (wrapper.chart) {
        wrapper.chart.applyOptions({
          layout: {
            background: { type: 'solid', color: colors.bg },
            textColor: colors.text
          },
          grid: {
            vertLines: { color: colors.grid },
            horzLines: { color: colors.grid }
          },
          rightPriceScale: { borderColor: colors.border },
          timeScale: { borderColor: colors.border }
        });
        try {
          wrapper.chart.priceScale('macd_scale').applyOptions({ borderColor: colors.border });
          wrapper.chart.priceScale('rsi_scale').applyOptions({ borderColor: colors.border });
          wrapper.chart.priceScale('stochrsi_scale').applyOptions({ borderColor: colors.border });
          wrapper.chart.priceScale('fractal_scale').applyOptions({ borderColor: colors.border });
          wrapper.chart.priceScale('adptefv_scale').applyOptions({ borderColor: colors.border });
          wrapper.chart.priceScale('picycle_scale').applyOptions({ borderColor: colors.border });
        } catch (e) {}
      }
    });
  }

  destroyAll() {
    this.charts.forEach((wrapper) => {
      wrapper.destroyed = true;
      wrapper._loadToken = -1;
      if (wrapper._activeDragCleanup) {
        try { wrapper._activeDragCleanup(true); } catch (e) {}
      }
      if (wrapper._drawingResizeObserver) {
        try { wrapper._drawingResizeObserver.disconnect(); } catch (e) {}
        wrapper._drawingResizeObserver = null;
      }
      if (wrapper.unsubscribeWs) wrapper.unsubscribeWs();
      if (wrapper.chart) wrapper.chart.remove();
    });
    this.charts.clear();
  }
}

window.chartManager = new ChartManager();
