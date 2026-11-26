/**
 * Professional Drawing Tools Engine & Multi-Timeframe (MTF) Synchronization.
 * Supports:
 * - Trendline (T)
 * - Horizontal S/R Line (H)
 * - Fibonacci Retracement (F)
 * - Rectangle / Supply-Demand Box (B)
 * - Measure Ruler (% & Bars) (M)
 * - Parallel Channel (C)
 * - Cursor / Chart Pan (V / Esc)
 *
 * Features:
 * - Robust MTF coordinate mapping with automatic interpolation & whitespace extrapolation
 * - True 2D translation (dragging along both time and price axes)
 * - Dual-mode drawing: Click-and-Drag OR Two-Click point placement
 * - 4-corner interactive rectangle handles
 * - True price-based parallel channel with draggable offset
 * - Comprehensive measure ruler with % change, price delta, bar count, and elapsed time
 * - Full Undo / Redo history (Cmd+Z / Ctrl+Z, Cmd+Shift+Z / Ctrl+Y)
 * - Duplicate / Clone drawing (Cmd+D / Ctrl+D)
 * - Real-time synchronization across all 16 charts and dual monitors via BroadcastChannel
 */

class DrawingEngine {
  constructor() {
    this.activeTool = 'cursor'; // 'cursor', 'trendline', 'horizontal', 'fibonacci', 'rectangle', 'ruler', 'channel'
    this.selectedColor = '#00E5FF'; // Default Cyan
    this.lineWidth = 2;
    this.syncMTF = true; // Auto-sync across timeframes of matching symbol
    this.isVisible = true;

    // Drawings storage: Map of symbol -> Array of drawing objects
    this.drawings = new Map();
    this.selectedDrawingId = null;

    // In-progress drawing state
    this.currentDrawing = null;
    this.isPendingSecondClick = false;
    this.drawStartScreen = null;
    this.activeDrawingWrapper = null;
    this.dragHandle = null; // { drawing, pointIndex, handleType, startCoord, _historyPushed }
    this._renderAllRafPending = false;
    this._renderAllSymbolFilter = null;

    // History stack for Undo / Redo
    this.undoStack = [];
    this.redoStack = [];

    // Palette colors
    this.palette = ['#00E5FF', '#FFD600', '#00E676', '#FF5252', '#E040FB', '#FFFFFF'];

    this.floatingToolbarEl = null;
    this.contextMenuEl = null;

    this.loadFromStorage();
    this.initGlobalListeners();
  }

  /* -------------------------------------------------------------
     Coordinate Mapping & Interpolation (Essential for MTF)
     ------------------------------------------------------------- */

  /**
   * Maps a timestamp to canvas X coordinate on a chart wrapper.
   * Handles exact match, interpolation between candles, and whitespace extrapolation.
   */
  timeToX(wrapper, targetTime) {
    if (!wrapper || !wrapper.chart || targetTime === undefined || targetTime === null) return null;
    const timeScale = wrapper.chart.timeScale();

    // 1. Direct try with native timeScale
    const directX = timeScale.timeToCoordinate(targetTime);
    if (directX !== null && !isNaN(directX)) {
      return directX;
    }

    // 2. Interpolate or extrapolate using wrapper.candles
    const candles = wrapper.candles;
    if (!candles || candles.length === 0) return null;

    const firstCandle = candles[0];
    const lastCandle = candles[candles.length - 1];

    const firstX = timeScale.timeToCoordinate(firstCandle.time);
    const lastX = timeScale.timeToCoordinate(lastCandle.time);

    // Approximate pixel and time spacing between candles
    let barSpacingPx = 10;
    let barSpacingTime = 60;
    if (candles.length >= 2 && lastX !== null) {
      const prevCandle = candles[candles.length - 2];
      const prevX = timeScale.timeToCoordinate(prevCandle.time);
      if (prevX !== null && lastX !== prevX) {
        barSpacingPx = Math.abs(lastX - prevX) || 10;
        barSpacingTime = Math.abs(lastCandle.time - prevCandle.time) || 60;
      }
    }

    // Case A: Future / Right whitespace past latest candle
    if (targetTime >= lastCandle.time && lastX !== null) {
      const diff = targetTime - lastCandle.time;
      const extraBars = diff / barSpacingTime;
      return lastX + extraBars * barSpacingPx;
    }

    // Case B: Past / Left whitespace before first candle
    if (targetTime <= firstCandle.time && firstX !== null) {
      const diff = firstCandle.time - targetTime;
      const extraBars = diff / barSpacingTime;
      return firstX - extraBars * barSpacingPx;
    }

    // Case C: Between candles (e.g. drawn on 1m, viewed on 1h or 1D)
    let low = 0;
    let high = candles.length - 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (candles[mid].time === targetTime) {
        const mx = timeScale.timeToCoordinate(candles[mid].time);
        if (mx !== null) return mx;
        break;
      } else if (candles[mid].time < targetTime) {
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    const idxA = Math.max(0, Math.min(candles.length - 2, high));
    const idxB = idxA + 1;
    const cA = candles[idxA];
    const cB = candles[idxB];

    const xA = timeScale.timeToCoordinate(cA.time);
    const xB = timeScale.timeToCoordinate(cB.time);

    if (xA !== null && xB !== null && cB.time > cA.time) {
      const ratio = (targetTime - cA.time) / (cB.time - cA.time);
      return xA + ratio * (xB - xA);
    }

    if (xA !== null) return xA;
    if (xB !== null) return xB;

    return null;
  }

  /**
   * Maps a price to canvas Y coordinate on a chart wrapper.
   */
  priceToY(wrapper, price) {
    if (!wrapper || !wrapper.mainSeries || price === undefined || price === null || isNaN(price)) return null;
    const y = wrapper.mainSeries.priceToCoordinate(price);
    if (y !== null && !isNaN(y)) return y;
    return null;
  }

  /**
   * Converts mouse or touch pointer event to { x, y, time, price }.
   * Includes whitespace extrapolation to the right of candles.
   */
  getEventTimeAndPrice(wrapper, e, cachedRect = null) {
    const canvas = wrapper._drawingCanvas || document.getElementById(`drawing-canvas-${wrapper.id}`);
    if (!canvas) return null;
    const rect = cachedRect || canvas.getBoundingClientRect();

    let clientX = e.clientX;
    let clientY = e.clientY;

    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if (e.changedTouches && e.changedTouches.length > 0) {
      clientX = e.changedTouches[0].clientX;
      clientY = e.changedTouches[0].clientY;
    }

    if (clientX === undefined || clientY === undefined) return null;

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    if (x < 0 || x > rect.width || y < 0 || y > rect.height) return null;

    let time = wrapper.chart.timeScale().coordinateToTime(x);
    const price = wrapper.mainSeries.coordinateToPrice(y);

    // If x is in whitespace (right of latest or left of earliest candle), extrapolate time
    if (time === null && wrapper.candles && wrapper.candles.length >= 2) {
      const candles = wrapper.candles;
      const ts = wrapper.chart.timeScale();
      const firstCandle = candles[0];
      const secondCandle = candles[1];
      const lastCandle = candles[candles.length - 1];
      const prevCandle = candles[candles.length - 2];

      const firstX = ts.timeToCoordinate(firstCandle.time);
      const secondX = ts.timeToCoordinate(secondCandle.time);
      const lastX = ts.timeToCoordinate(lastCandle.time);
      const prevX = ts.timeToCoordinate(prevCandle.time);

      if (lastX !== null && prevX !== null && lastX > prevX && x >= lastX) {
        const barSpacingPx = lastX - prevX;
        const barSpacingTime = lastCandle.time - prevCandle.time;
        const extraBars = (x - lastX) / barSpacingPx;
        time = Math.round(lastCandle.time + extraBars * barSpacingTime);
      } else if (firstX !== null && secondX !== null && secondX > firstX && x <= firstX) {
        const barSpacingPx = secondX - firstX;
        const barSpacingTime = secondCandle.time - firstCandle.time;
        const extraBars = (firstX - x) / barSpacingPx;
        time = Math.round(firstCandle.time - extraBars * barSpacingTime);
      } else if (lastX !== null && x >= lastX) {
        time = lastCandle.time;
      } else if (firstX !== null && x <= firstX) {
        time = firstCandle.time;
      } else {
        time = x < rect.width / 2 ? firstCandle.time : lastCandle.time;
      }
    }

    return { x, y, time, price };
  }

  /* -------------------------------------------------------------
     Toolbar Controls & State
     ------------------------------------------------------------- */

  /**
   * Set active drawing tool
   */
  setTool(toolName, keepSelection = false) {
    this.activeTool = toolName;
    if (!keepSelection) {
      this.selectedDrawingId = null;
      this.hideFloatingToolbar();
      this.hideContextMenu();
    }
    this.cancelCurrentDrawing();
    this.dragHandle = null;

    // Update left toolbar active states
    document.querySelectorAll('.btn-draw-tool').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset?.tool || btn.getAttribute?.('data-tool')) === toolName);
    });

    // Toggle pointer events and touch-action on overlay canvases
    const isDrawing = toolName !== 'cursor';
    document.querySelectorAll('.chart-drawing-overlay').forEach((canvas) => {
      canvas.classList.toggle('drawing-active', isDrawing);
      if (isDrawing) {
        canvas.style.pointerEvents = 'auto';
        canvas.style.touchAction = 'none';
        canvas.style.cursor = 'crosshair';
      } else {
        canvas.style.pointerEvents = 'none';
        canvas.style.touchAction = '';
        canvas.style.cursor = 'default';
      }
    });

    this.renderAllCharts();
  }

  /**
   * Set drawing color
   */
  setColor(color) {
    this.selectedColor = color;
    document.querySelectorAll('.color-swatch').forEach((swatch) => {
      swatch.classList.toggle('active', (swatch.dataset?.color || swatch.getAttribute?.('data-color')) === color);
    });

    // If a drawing is selected, update its color
    if (this.selectedDrawingId) {
      const d = this.findDrawingById(this.selectedDrawingId);
      if (d && d.color !== color) {
        this.pushHistory();
        d.color = color;
        this.saveToStorage();
        this.broadcastDrawingUpdate();
        this.renderAllCharts();
        this.updateFloatingToolbar();
      }
    }
  }

  /**
   * Toggle Multi-Timeframe Sync
   */
  toggleSyncMTF() {
    this.syncMTF = !this.syncMTF;
    const btn = document.getElementById('btn-draw-sync');
    if (btn) {
      btn.classList.toggle('active', this.syncMTF);
      btn.title = `MTF სინქრონიზაცია: ${this.syncMTF ? 'ჩართულია (ყველა ტაიმფრეიმზე)' : 'გამორთულია (მხოლოდ ადგილობრივად)'}`;
    }
    this.renderAllCharts();
    if (window.showToast) {
      window.showToast(
        'ნახაზების სინქრონიზაცია',
        this.syncMTF ? 'MTF სინქრონიზაცია ჩაირთო ✅ (ყველა ტაიმფრეიმზე)' : 'MTF სინქრონიზაცია გაითიშა ❌ (მხოლოდ ადგილობრივად)',
        'info'
      );
    }
  }

  /**
   * Toggle drawings visibility
   */
  toggleVisibility() {
    this.isVisible = !this.isVisible;
    const btn = document.getElementById('btn-draw-visibility');
    if (btn) {
      btn.classList.toggle('active', !this.isVisible);
      btn.title = this.isVisible ? 'ნახაზების დამალვა' : 'ნახაზების გამოჩენა (დამალულია)';
      btn.innerHTML = this.isVisible
        ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`
        : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`;
    }
    if (!this.isVisible) {
      this.hideFloatingToolbar();
      this.hideContextMenu();
      document.querySelectorAll('.chart-drawing-overlay').forEach((c) => {
        c.style.pointerEvents = 'none';
      });
    } else if (this.activeTool !== 'cursor') {
      document.querySelectorAll('.chart-drawing-overlay').forEach((c) => {
        c.style.pointerEvents = 'auto';
      });
    }
    this.renderAllCharts();
    if (window.showToast) {
      window.showToast('ნახაზები', this.isVisible ? 'ნახაზები გამოჩნდა 👁️' : 'ნახაზები დაიმალა 🙈', 'info');
    }
  }

  /* -------------------------------------------------------------
     History Stack (Undo / Redo)
     ------------------------------------------------------------- */

  pushHistory() {
    const snapshot = {};
    this.drawings.forEach((val, key) => {
      snapshot[key] = JSON.parse(JSON.stringify(val));
    });
    this.undoStack.push(snapshot);
    if (this.undoStack.length > 50) this.undoStack.shift();
    this.redoStack = [];
  }

  undo() {
    if (this.undoStack.length === 0) return;
    const current = {};
    this.drawings.forEach((val, key) => {
      current[key] = JSON.parse(JSON.stringify(val));
    });
    this.redoStack.push(current);

    const prev = this.undoStack.pop();
    this.drawings.clear();
    Object.entries(prev).forEach(([k, v]) => {
      this.drawings.set(k, v);
    });

    this.selectedDrawingId = null;
    this.hideFloatingToolbar();
    this.hideContextMenu();
    this.saveToStorage();
    this.broadcastDrawingUpdate();
    this.renderAllCharts();
    if (window.showToast) {
      window.showToast('Undo', 'მოქმედება გაუქმდა ↩️', 'info');
    }
  }

  redo() {
    if (this.redoStack.length === 0) return;
    const current = {};
    this.drawings.forEach((val, key) => {
      current[key] = JSON.parse(JSON.stringify(val));
    });
    this.undoStack.push(current);

    const next = this.redoStack.pop();
    this.drawings.clear();
    Object.entries(next).forEach(([k, v]) => {
      this.drawings.set(k, v);
    });

    this.selectedDrawingId = null;
    this.hideFloatingToolbar();
    this.hideContextMenu();
    this.saveToStorage();
    this.broadcastDrawingUpdate();
    this.renderAllCharts();
    if (window.showToast) {
      window.showToast('Redo', 'მოქმედება დაბრუნდა ↪️', 'info');
    }
  }

  /* -------------------------------------------------------------
     Drawing Operations: Delete, Duplicate, Clear
     ------------------------------------------------------------- */

  deleteSelected() {
    if (!this.selectedDrawingId) return;

    this.pushHistory();
    let deleted = false;
    this.drawings.forEach((list) => {
      const idx = list.findIndex((d) => d.id === this.selectedDrawingId);
      if (idx !== -1) {
        list.splice(idx, 1);
        deleted = true;
      }
    });

    this.selectedDrawingId = null;
    this.hideFloatingToolbar();
    this.hideContextMenu();
    this.saveToStorage();
    this.broadcastDrawingUpdate();
    this.renderAllCharts();
    if (deleted && window.showToast) {
      window.showToast('ნახაზი წაიშალა', 'მონიშნული ნახაზი წარმატებით წაიშალა 🗑️', 'info');
    }
  }

  duplicateSelected() {
    if (!this.selectedDrawingId) return;
    const d = this.findDrawingById(this.selectedDrawingId);
    if (!d) return;

    this.pushHistory();
    const sym = d.symbol;
    const list = this.getDrawingsForSymbol(sym);
    const newId = `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    // Slightly offset cloned points vertically so it stands out
    const clonedPoints = d.points.map((p) => ({
      time: p.time,
      price: p.price * 1.008
    }));

    const clone = {
      ...JSON.parse(JSON.stringify(d)),
      id: newId,
      points: clonedPoints
    };

    list.push(clone);
    this.selectedDrawingId = newId;
    this.saveToStorage();
    this.broadcastDrawingUpdate();
    this.renderAllCharts();
    this.updateFloatingToolbar();
    if (window.showToast) {
      window.showToast('დუბლირება', 'ნახაზი დუბლირებულია 📋', 'success');
    }
  }

  clearAllDrawings() {
    this.pushHistory();
    this.drawings.clear();
    this.selectedDrawingId = null;
    this.cancelCurrentDrawing();
    this.hideFloatingToolbar();
    this.hideContextMenu();

    if (window.chartManager) {
      window.chartManager.charts.forEach((wrapper) => {
        if (wrapper.horizontalLines && wrapper.horizontalLines.length > 0) {
          wrapper.horizontalLines.forEach((line) => {
            try { wrapper.mainSeries.removePriceLine(line); } catch (e) {}
          });
          wrapper.horizontalLines = [];
        }
      });
    }

    this.saveToStorage();
    this.broadcastDrawingUpdate();
    this.renderAllCharts();
    if (window.showToast) {
      window.showToast('ნახაზები გასუფთავდა', 'ყველა ნახაზი და ხაზი წაიშალა 🗑️ (Undo: Ctrl+Z)', 'info');
    }
  }

  clearDrawingsForSymbol(symbol) {
    if (!symbol) return;
    this.pushHistory();
    const sym = symbol.toUpperCase().replace('/', '');
    if (this.drawings.has(sym)) {
      this.drawings.set(sym, []);
    }
    this.selectedDrawingId = null;
    this.cancelCurrentDrawing();
    this.hideFloatingToolbar();
    this.hideContextMenu();

    if (window.chartManager) {
      window.chartManager.charts.forEach((wrapper) => {
        if (wrapper.config.symbol.toUpperCase().replace('/', '') === sym) {
          if (wrapper.horizontalLines && wrapper.horizontalLines.length > 0) {
            wrapper.horizontalLines.forEach((line) => {
              try { wrapper.mainSeries.removePriceLine(line); } catch (e) {}
            });
            wrapper.horizontalLines = [];
          }
        }
      });
    }

    this.saveToStorage();
    this.broadcastDrawingUpdate();
    this.renderAllCharts();
    if (window.showToast) {
      window.showToast('ნახაზები გასუფთავდა', `${sym}-ის ნახაზები წაიშალა 🗑️ (Undo: Ctrl+Z)`, 'info');
    }
  }

  clearDrawingsForChart(wrapper) {
    if (!wrapper) return;
    if (this.syncMTF) {
      this.clearDrawingsForSymbol(wrapper.config.symbol);
    } else {
      this.pushHistory();
      const sym = wrapper.config.symbol.toUpperCase().replace('/', '');
      const list = this.getDrawingsForSymbol(sym);
      const remaining = list.filter((d) => d.interval && d.interval !== wrapper.config.interval);
      this.drawings.set(sym, remaining);

      this.selectedDrawingId = null;
      this.hideFloatingToolbar();
      this.hideContextMenu();
      this.saveToStorage();
      this.broadcastDrawingUpdate();
      this.renderAllCharts();
      if (window.showToast) {
        window.showToast('ნახაზები გასუფთავდა', `${sym} [${wrapper.config.interval}] ნახაზები წაიშალა 🗑️`, 'info');
      }
    }
  }

  findDrawingById(id) {
    for (const list of this.drawings.values()) {
      const found = list.find((d) => d.id === id);
      if (found) return found;
    }
    return null;
  }

  getDrawingsForSymbol(symbol) {
    const sym = symbol.toUpperCase().replace('/', '');
    if (!this.drawings.has(sym)) {
      this.drawings.set(sym, []);
    }
    return this.drawings.get(sym);
  }

  cancelCurrentDrawing() {
    if (this.currentDrawing) {
      const sym = this.currentDrawing.symbol;
      const list = this.getDrawingsForSymbol(sym);
      const idx = list.indexOf(this.currentDrawing);
      if (idx !== -1) {
        list.splice(idx, 1);
      }
      this.currentDrawing = null;
    }
    this.isPendingSecondClick = false;
    this.drawStartScreen = null;
    this.activeDrawingWrapper = null;
  }

  finishCurrentDrawing(wrapper) {
    if (!this.currentDrawing) return;
    const newId = this.currentDrawing.id;

    // Default channel offset price if not set
    if (this.currentDrawing.type === 'channel' && (this.currentDrawing.channelOffsetPrice === undefined || this.currentDrawing.channelOffsetPrice === null || this.currentDrawing.channelOffsetPrice === 0)) {
      const p1 = this.currentDrawing.points[0];
      const p2 = this.currentDrawing.points[1];
      this.currentDrawing.channelOffsetPrice = -(Math.abs(p2.price - p1.price) * 0.5 || p1.price * 0.015);
    }

    this.saveToStorage();
    this.broadcastDrawingUpdate();
    this.currentDrawing = null;
    this.isPendingSecondClick = false;
    this.drawStartScreen = null;
    this.activeDrawingWrapper = null;

    // Switch back to cursor mode with new drawing selected
    this.setTool('cursor', true);
    this.selectedDrawingId = newId;
    this.updateFloatingToolbar(wrapper);
    this.renderAllCharts();
  }

  scheduleChartRender(wrapper, updateToolbar = false) {
    if (!wrapper || wrapper.destroyed) return;
    if (updateToolbar) wrapper._drawingRafToolbar = true;
    if (wrapper._drawingRafPending) return;
    wrapper._drawingRafPending = true;
    requestAnimationFrame(() => {
      wrapper._drawingRafPending = false;
      const doToolbar = wrapper._drawingRafToolbar;
      wrapper._drawingRafToolbar = false;
      if (wrapper.destroyed) return;
      this.renderChartDrawings(wrapper);
      if (doToolbar && this.selectedDrawingId) {
        this.updateFloatingToolbar(wrapper);
      }
    });
  }

  scheduleRenderAll(symbolFilter = null) {
    if (symbolFilter === null) {
      this._renderAllSymbolFilter = null;
    } else if (this._renderAllSymbolFilter === null && !this._renderAllRafPending) {
      this._renderAllSymbolFilter = symbolFilter;
    } else if (this._renderAllSymbolFilter !== symbolFilter) {
      this._renderAllSymbolFilter = null;
    }
    if (this._renderAllRafPending) return;
    this._renderAllRafPending = true;
    requestAnimationFrame(() => {
      this._renderAllRafPending = false;
      const sym = this._renderAllSymbolFilter;
      this._renderAllSymbolFilter = null;
      this.renderAllCharts(sym);
    });
  }

  /* -------------------------------------------------------------
     Chart Attachment & Canvas Rendering
     ------------------------------------------------------------- */

  attachToChart(wrapper) {
    const container = wrapper.canvasContainerEl || document.getElementById(`canvas-container-${wrapper.id}`);
    if (!container) return;

    let canvas = document.getElementById(`drawing-canvas-${wrapper.id}`);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = `drawing-canvas-${wrapper.id}`;
      canvas.className = 'chart-drawing-overlay';
      container.appendChild(canvas);
    }
    wrapper._drawingCanvas = canvas;

    const resizeCanvas = () => {
      if (wrapper.destroyed) return;
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
      this.renderChartDrawings(wrapper);
      if (this.selectedDrawingId) {
        this.updateFloatingToolbar(wrapper);
      }
    };

    if (wrapper._drawingResizeObserver) {
      try { wrapper._drawingResizeObserver.disconnect(); } catch (e) {}
    }
    const ro = new ResizeObserver(() => {
      resizeCanvas();
    });
    ro.observe(container);
    wrapper._drawingResizeObserver = ro;

    if (canvas.dataset.bound === '1') {
      resizeCanvas();
      return;
    }
    canvas.dataset.bound = '1';

    setTimeout(resizeCanvas, 50);

    // Subscribe to chart zoom & scroll (coalesced per frame)
    wrapper.chart.timeScale().subscribeVisibleTimeRangeChange(() => {
      this.scheduleChartRender(wrapper, true);
    });
    wrapper.chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      this.scheduleChartRender(wrapper, true);
    });

    // Listen to wheel & mouse interaction on container for vertical price scale sync
    container.addEventListener('wheel', () => {
      this.scheduleChartRender(wrapper);
    }, { passive: true });

    // Coalesced hover detection in cursor mode
    let hoverRafPending = false;
    let lastMouseEv = null;
    container.addEventListener('mousemove', (e) => {
      if (e.buttons > 0) {
        this.scheduleChartRender(wrapper);
      }

      if (!this.isVisible || this.activeTool !== 'cursor' || this.dragHandle) return;
      lastMouseEv = e;
      if (hoverRafPending) return;
      hoverRafPending = true;
      requestAnimationFrame(() => {
        hoverRafPending = false;
        if (wrapper.destroyed || !lastMouseEv || !this.isVisible || this.activeTool !== 'cursor' || this.dragHandle) return;
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const coord = this.getEventTimeAndPrice(wrapper, lastMouseEv, rect);
        if (!coord) {
          canvas.style.pointerEvents = 'none';
          canvas.style.cursor = 'default';
          return;
        }
        const handleHit = this.hitTestHandles(wrapper, coord.x, coord.y, rect);
        const drawingHit = handleHit ? null : this.hitTestDrawings(wrapper, coord.x, coord.y, rect);

        if (handleHit) {
          canvas.style.pointerEvents = 'auto';
          canvas.style.cursor = 'grab';
        } else if (drawingHit) {
          canvas.style.pointerEvents = 'auto';
          canvas.style.cursor = 'pointer';
        } else {
          canvas.style.pointerEvents = 'none';
          canvas.style.cursor = 'default';
        }
      });
    });

    // Mobile/touch tap-to-select & drag existing drawings in cursor mode (pan/zoom untouched when hitting empty space)
    container.addEventListener('touchstart', (e) => {
      if (!this.isVisible || this.activeTool !== 'cursor' || e.touches.length !== 1 || this.dragHandle || this.currentDrawing) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const coord = this.getEventTimeAndPrice(wrapper, e, rect);
      if (!coord || coord.price === null) return;

      const handleHit = this.hitTestHandles(wrapper, coord.x, coord.y, rect);
      const drawingHit = handleHit ? null : this.hitTestDrawings(wrapper, coord.x, coord.y, rect);
      if (handleHit || drawingHit) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        this.onPointerDown(wrapper, e);
      }
    }, { passive: false });

    // Empty space click deselects
    container.addEventListener('mousedown', (e) => {
      if (this.activeTool === 'cursor' && e.target !== canvas && !e.target.closest('#drawing-floating-toolbar') && !e.target.closest('.drawing-context-menu')) {
        if (this.selectedDrawingId) {
          this.selectedDrawingId = null;
          this.hideFloatingToolbar();
          this.hideContextMenu();
          this.renderAllCharts();
        }
      }
    });

    // Pointer events on canvas
    canvas.addEventListener('mousedown', (e) => this.onPointerDown(wrapper, e));
    canvas.addEventListener('touchstart', (e) => {
      if (this.activeTool !== 'cursor' || this.dragHandle) {
        if (e.cancelable) e.preventDefault();
      }
      this.onPointerDown(wrapper, e);
    }, { passive: false });

    // Right-click context menu
    canvas.addEventListener('contextmenu', (e) => {
      const rect = canvas.getBoundingClientRect();
      const coord = this.getEventTimeAndPrice(wrapper, e, rect);
      if (!coord) return;
      const hit = this.hitTestDrawings(wrapper, coord.x, coord.y, rect);
      if (hit) {
        e.preventDefault();
        e.stopPropagation();
        this.selectedDrawingId = hit.id;
        this.renderAllCharts();
        this.showContextMenu(wrapper, hit, e.clientX, e.clientY);
      }
    });
  }

  /* -------------------------------------------------------------
     Pointer Interaction Handlers
     ------------------------------------------------------------- */

  onPointerDown(wrapper, e) {
    if (!this.isVisible) return;
    this.activeDrawingWrapper = wrapper;
    const clientX = e.clientX !== undefined ? e.clientX : (e.touches ? e.touches[0]?.clientX : 0);
    const clientY = e.clientY !== undefined ? e.clientY : (e.touches ? e.touches[0]?.clientY : 0);
    this.drawStartScreen = { x: clientX, y: clientY };

    const coord = this.getEventTimeAndPrice(wrapper, e);
    if (!coord || coord.price === null) return;

    const sym = wrapper.config.symbol.toUpperCase().replace('/', '');
    const list = this.getDrawingsForSymbol(sym);

    // If currently awaiting second click for a 2-point drawing
    if (this.isPendingSecondClick && this.currentDrawing) {
      const validTime = coord.time || (wrapper.candles[wrapper.candles.length - 1]?.time || Math.floor(Date.now() / 1000));
      this.currentDrawing.points[1] = { time: validTime, price: coord.price };
      this.finishCurrentDrawing(wrapper);
      return;
    }

    // If in cursor mode: handle selection and dragging
    if (this.activeTool === 'cursor') {
      // 1. Check if clicking on an existing drawing handle to drag
      const handleHit = this.hitTestHandles(wrapper, coord.x, coord.y);
      if (handleHit) {
        this.dragHandle = {
          ...handleHit,
          startCoord: coord,
          _historyPushed: false
        };
        this.selectedDrawingId = handleHit.drawing.id;
        this.updateFloatingToolbar(wrapper);
        this.scheduleRenderAll(sym);
        return;
      }

      // 2. Check if clicking on an existing drawing to select / translate
      const drawingHit = this.hitTestDrawings(wrapper, coord.x, coord.y);
      if (drawingHit) {
        this.selectedDrawingId = drawingHit.id;
        this.dragHandle = {
          drawing: drawingHit,
          pointIndex: 0,
          isTranslating: true,
          startCoord: coord,
          _historyPushed: false
        };
        this.updateFloatingToolbar(wrapper);
        this.scheduleRenderAll(sym);
        return;
      }

      // 3. Empty click deselects
      this.selectedDrawingId = null;
      this.hideFloatingToolbar();
      this.hideContextMenu();
      this.scheduleRenderAll(sym);
      return;
    }

    // 4. Create new drawing (Active tool is not cursor)
    const newId = `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const validTime = coord.time || (wrapper.candles[wrapper.candles.length - 1]?.time || Math.floor(Date.now() / 1000));

    if (this.activeTool === 'horizontal') {
      // 1-point instant placement
      this.pushHistory();
      const hDrawing = {
        id: newId,
        type: 'horizontal',
        symbol: sym,
        interval: this.syncMTF ? null : wrapper.config.interval,
        chartId: wrapper.id,
        color: this.selectedColor,
        lineWidth: this.lineWidth,
        points: [{ time: validTime, price: coord.price }]
      };
      list.push(hDrawing);
      this.selectedDrawingId = newId;
      this.saveToStorage();
      this.broadcastDrawingUpdate();
      this.setTool('cursor', true);
      this.selectedDrawingId = newId;
      this.updateFloatingToolbar(wrapper);
      this.renderAllCharts();
      return;
    }

    // 2-point drawings (trendline, fibonacci, rectangle, ruler, channel)
    this.currentDrawing = {
      id: newId,
      type: this.activeTool,
      symbol: sym,
      interval: this.syncMTF ? null : wrapper.config.interval,
      chartId: wrapper.id,
      color: this.selectedColor,
      lineWidth: this.lineWidth,
      points: [
        { time: validTime, price: coord.price },
        { time: validTime, price: coord.price }
      ],
      channelOffsetPrice: null
    };

    this.isPendingSecondClick = false;

    this.pushHistory();
    list.push(this.currentDrawing);
    this.selectedDrawingId = newId;
    this.scheduleRenderAll(sym);
  }

  onPointerMove(wrapper, e) {
    if (!this.currentDrawing && !this.dragHandle) return;
    const coord = this.getEventTimeAndPrice(wrapper, e);
    if (!coord || coord.price === null) return;

    const validTime = coord.time || (wrapper.candles[wrapper.candles.length - 1]?.time || Math.floor(Date.now() / 1000));
    const sym = wrapper.config.symbol.toUpperCase().replace('/', '');

    if (this.currentDrawing) {
      this.currentDrawing.points[1] = { time: validTime, price: coord.price };
      this.scheduleRenderAll(sym);
    } else if (this.dragHandle) {
      const { drawing, pointIndex, isTranslating, handleType, startCoord } = this.dragHandle;
      if (!this.dragHandle._historyPushed) {
        this.pushHistory();
        this.dragHandle._historyPushed = true;
      }

      if (isTranslating) {
        // True 2D translation: price and time!
        const deltaPrice = coord.price - startCoord.price;
        const deltaTime = (coord.time && startCoord.time) ? (coord.time - startCoord.time) : 0;

        drawing.points.forEach((pt) => {
          pt.price += deltaPrice;
          if (deltaTime !== 0) {
            pt.time += deltaTime;
          }
        });
        this.dragHandle.startCoord = coord;
      } else if (handleType === 'rect_corner') {
        // 4-corner rectangle handles
        if (pointIndex === 'tl_br') {
          drawing.points[0].time = validTime;
          drawing.points[1].price = coord.price;
        } else if (pointIndex === 'tr_bl') {
          drawing.points[1].time = validTime;
          drawing.points[0].price = coord.price;
        } else {
          drawing.points[pointIndex] = { time: validTime, price: coord.price };
        }
      } else if (handleType === 'channel_parallel_p1') {
        drawing.channelOffsetPrice = coord.price - drawing.points[0].price;
      } else if (handleType === 'channel_parallel_p2') {
        drawing.channelOffsetPrice = coord.price - drawing.points[1].price;
      } else if (handleType === 'channel_parallel_mid' || handleType === 'channel_parallel') {
        const p1 = drawing.points[0];
        const p2 = drawing.points[1];
        const baseMidPrice = (p1.price + p2.price) / 2;
        drawing.channelOffsetPrice = coord.price - baseMidPrice;
      } else {
        drawing.points[pointIndex] = { time: validTime, price: coord.price };
      }

      this.scheduleRenderAll(drawing.symbol || sym);
      this.updateFloatingToolbar(wrapper);
    }
  }

  onPointerUp(wrapper, e) {
    if (this.currentDrawing && !this.isPendingSecondClick) {
      const clientX = e.clientX !== undefined ? e.clientX : (e.changedTouches ? e.changedTouches[0]?.clientX : 0);
      const clientY = e.clientY !== undefined ? e.clientY : (e.changedTouches ? e.changedTouches[0]?.clientY : 0);
      const dist = (this.drawStartScreen && clientX !== undefined && clientY !== undefined)
        ? Math.hypot(clientX - this.drawStartScreen.x, clientY - this.drawStartScreen.y)
        : 0;

      if (dist > 6) {
        // Click-and-drag finished!
        this.finishCurrentDrawing(wrapper);
      } else {
        // Single click: enter pending second click mode!
        this.isPendingSecondClick = true;
      }
    }

    if (this.dragHandle) {
      const wasMutated = this.dragHandle._historyPushed;
      this.dragHandle = null;
      if (wasMutated) {
        this.saveToStorage();
        this.broadcastDrawingUpdate();
      }
      this.updateFloatingToolbar(wrapper);
    }

    if (!this.currentDrawing && !this.isPendingSecondClick && !this.dragHandle) {
      this.activeDrawingWrapper = null;
      this.drawStartScreen = null;
    }

    this.renderAllCharts();
  }

  /* -------------------------------------------------------------
     Canvas Rendering & Shape Drawing
     ------------------------------------------------------------- */

  renderChartDrawings(wrapper) {
    const canvas = wrapper._drawingCanvas || document.getElementById(`drawing-canvas-${wrapper.id}`);
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const ctx = canvas.getContext('2d');

    // Verify canvas bitmap matches container size & device pixel ratio
    const dpr = window.devicePixelRatio || 1;
    const expectedW = Math.round(rect.width * dpr);
    const expectedH = Math.round(rect.height * dpr);
    if (canvas.width !== expectedW || canvas.height !== expectedH) {
      canvas.width = expectedW;
      canvas.height = expectedH;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
    }

    // Clear entire canvas
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    if (!this.isVisible) return;

    const sym = wrapper.config.symbol.toUpperCase().replace('/', '');
    const list = this.getDrawingsForSymbol(sym);
    if (!list || list.length === 0) return;

    list.forEach((drawing) => {
      // If MTF sync is turned off, only render drawings matching this timeframe
      if (!this.syncMTF && drawing.interval && drawing.interval !== wrapper.config.interval) {
        return;
      }
      this.drawShape(ctx, wrapper, drawing, drawing.id === this.selectedDrawingId, rect);
    });
  }

  drawShape(ctx, wrapper, d, isSelected, canvasRect) {
    const rect = canvasRect || { width: 500, height: 300 };
    const p1 = d.points[0];
    const x1 = this.timeToX(wrapper, p1.time);
    const y1 = this.priceToY(wrapper, p1.price);

    ctx.save();
    ctx.strokeStyle = d.color || '#00E5FF';
    ctx.fillStyle = d.color || '#00E5FF';
    ctx.lineWidth = d.lineWidth || 2;

    switch (d.type) {
      case 'horizontal': {
        if (y1 !== null) {
          ctx.beginPath();
          if (isSelected) {
            ctx.setLineDash([]);
            ctx.lineWidth = (d.lineWidth || 2) + 1;
            ctx.shadowColor = d.color || '#00E5FF';
            ctx.shadowBlur = 8;
          } else {
            ctx.setLineDash([4, 4]);
            ctx.shadowBlur = 0;
          }
          ctx.moveTo(0, y1);
          ctx.lineTo(rect.width, y1);
          ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.setLineDash([]);

          // High-contrast Price Tag Badge on right
          const priceText = `$${d.points[0].price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
          ctx.font = 'bold 10px monospace';
          const textWidth = ctx.measureText(priceText).width;
          const tagX = Math.max(10, rect.width - textWidth - 14);
          ctx.fillStyle = d.color;
          ctx.fillRect(tagX, y1 - 9, textWidth + 10, 18);
          ctx.fillStyle = '#000000';
          ctx.fillText(priceText, tagX + 5, y1 + 3);

          if (isSelected) {
            this.drawHandle(ctx, 40, y1);
            this.drawHandle(ctx, rect.width / 2, y1);
            this.drawHandle(ctx, rect.width - 60, y1);
          }
        }
        break;
      }

      case 'trendline': {
        const p2 = d.points[1];
        const x2 = this.timeToX(wrapper, p2.time);
        const y2 = this.priceToY(wrapper, p2.price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          ctx.beginPath();
          if (isSelected) {
            ctx.lineWidth = (d.lineWidth || 2) + 1;
            ctx.shadowColor = d.color || '#00E5FF';
            ctx.shadowBlur = 6;
          }
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.shadowBlur = 0;

          if (isSelected) {
            this.drawHandle(ctx, x1, y1);
            this.drawHandle(ctx, x2, y2);
          }
        }
        break;
      }

      case 'rectangle': {
        const p2 = d.points[1];
        const x2 = this.timeToX(wrapper, p2.time);
        const y2 = this.priceToY(wrapper, p2.price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const rx = Math.min(x1, x2);
          const ry = Math.min(y1, y2);
          const rw = Math.abs(x2 - x1);
          const rh = Math.abs(y2 - y1);

          // Fill & border
          ctx.fillStyle = this.hexToRgba(d.color, 0.15);
          ctx.fillRect(rx, ry, rw, rh);

          if (isSelected) {
            ctx.lineWidth = (d.lineWidth || 2) + 1;
            ctx.shadowColor = d.color || '#00E5FF';
            ctx.shadowBlur = 6;
          }
          ctx.strokeRect(rx, ry, rw, rh);
          ctx.shadowBlur = 0;

          // Height / Range pill in top-left
          const pMin = Math.min(p1.price, p2.price);
          const pMax = Math.max(p1.price, p2.price);
          const pDiff = pMax - pMin;
          const pPct = pMin > 0 ? ((pDiff / pMin) * 100).toFixed(2) : '0.00';
          const zoneText = `Zone: $${pDiff.toFixed(2)} (${pPct}%)`;
          ctx.font = '9px monospace';
          ctx.fillStyle = this.hexToRgba(d.color, 0.9);
          ctx.fillText(zoneText, rx + 4, ry - 4 > 10 ? ry - 4 : ry + 12);

          if (isSelected) {
            // All 4 interactive corner handles
            this.drawHandle(ctx, x1, y1);
            this.drawHandle(ctx, x2, y2);
            this.drawHandle(ctx, x1, y2);
            this.drawHandle(ctx, x2, y1);
          }
        }
        break;
      }

      case 'fibonacci': {
        const p2 = d.points[1];
        const x2 = this.timeToX(wrapper, p2.time);
        const y2 = this.priceToY(wrapper, p2.price);

        if (y1 !== null && y2 !== null) {
          const levels = [
            { ratio: 0.0, color: 'rgba(120, 123, 134, 0.7)' },
            { ratio: 0.236, color: 'rgba(242, 54, 69, 0.7)' },
            { ratio: 0.382, color: 'rgba(255, 152, 0, 0.7)' },
            { ratio: 0.5, color: 'rgba(76, 175, 80, 0.8)' },
            { ratio: 0.618, color: 'rgba(0, 229, 255, 0.9)' }, // Golden pocket
            { ratio: 0.786, color: 'rgba(156, 39, 176, 0.7)' },
            { ratio: 1.0, color: 'rgba(120, 123, 134, 0.7)' }
          ];

          const anchor1 = x1 ?? 0;
          const anchor2 = x2 ?? rect.width;
          const startX = Math.min(anchor1, anchor2);
          const endX = Math.min(rect.width - 5, Math.max(anchor1, anchor2) + 120);
          const priceDiff = p2.price - p1.price;

          // Golden pocket ribbon highlight (0.5 to 0.618)
          const y05 = this.priceToY(wrapper, p1.price + priceDiff * 0.5);
          const y0618 = this.priceToY(wrapper, p1.price + priceDiff * 0.618);
          if (y05 !== null && y0618 !== null) {
            ctx.fillStyle = 'rgba(0, 229, 255, 0.08)';
            ctx.fillRect(startX, Math.min(y05, y0618), endX - startX, Math.abs(y0618 - y05));
          }

          levels.forEach((lvl) => {
            const lvlPrice = p1.price + priceDiff * lvl.ratio;
            const lvlY = this.priceToY(wrapper, lvlPrice);
            if (lvlY !== null) {
              ctx.beginPath();
              ctx.strokeStyle = lvl.color;
              ctx.lineWidth = isSelected ? 1.5 : 1;
              ctx.moveTo(startX, lvlY);
              ctx.lineTo(endX, lvlY);
              ctx.stroke();

              // Ratio tag
              ctx.font = '10px monospace';
              ctx.fillStyle = lvl.color;
              ctx.fillText(`${lvl.ratio} ($${lvlPrice.toFixed(2)})`, endX - 105, lvlY - 3);
            }
          });

          // Connect diagonal anchor line
          if (x1 !== null && x2 !== null) {
            ctx.setLineDash([3, 3]);
            ctx.strokeStyle = isSelected ? '#00E5FF' : 'rgba(255, 255, 255, 0.4)';
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          if (isSelected && x1 !== null && x2 !== null) {
            this.drawHandle(ctx, x1, y1);
            this.drawHandle(ctx, x2, y2);
          }
        }
        break;
      }

      case 'ruler': {
        const p2 = d.points[1];
        const x2 = this.timeToX(wrapper, p2.time);
        const y2 = this.priceToY(wrapper, p2.price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const deltaPrice = p2.price - p1.price;
          const pctChange = p1.price !== 0 ? ((deltaPrice / p1.price) * 100).toFixed(2) : '0.00';
          const isUp = deltaPrice >= 0;
          const fillColor = isUp ? 'rgba(8, 153, 129, 0.2)' : 'rgba(242, 54, 69, 0.2)';
          const strokeColor = isUp ? '#089981' : '#f23645';

          // Box
          ctx.fillStyle = fillColor;
          ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = isSelected ? 2 : 1;
          ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));

          // Diagonal
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          // Candle & Duration calculation (O(log N) binary search)
          let barCount = 0;
          const candles = wrapper.candles;
          if (candles && candles.length > 0) {
            const minT = Math.min(p1.time, p2.time);
            const maxT = Math.max(p1.time, p2.time);
            let lo = 0, hi = candles.length;
            while (lo < hi) {
              const mid = (lo + hi) >> 1;
              if (candles[mid].time < minT) lo = mid + 1; else hi = mid;
            }
            const startIdx = lo;
            lo = startIdx;
            hi = candles.length;
            while (lo < hi) {
              const mid = (lo + hi) >> 1;
              if (candles[mid].time <= maxT) lo = mid + 1; else hi = mid;
            }
            barCount = Math.max(0, lo - startIdx);
          }

          const timeDiffSeconds = Math.abs(p2.time - p1.time);
          let durationStr = '';
          if (timeDiffSeconds >= 86400) {
            durationStr = `${Math.floor(timeDiffSeconds / 86400)}d ${Math.floor((timeDiffSeconds % 86400) / 3600)}h`;
          } else if (timeDiffSeconds >= 3600) {
            durationStr = `${Math.floor(timeDiffSeconds / 3600)}h ${Math.floor((timeDiffSeconds % 3600) / 60)}m`;
          } else {
            durationStr = `${Math.max(1, Math.floor(timeDiffSeconds / 60))}m`;
          }

          const line1 = `${isUp ? '▲ +' : '▼ '}${pctChange}% ($${deltaPrice.toFixed(2)})`;
          const line2 = `${barCount > 0 ? barCount : '~'} bars (${durationStr})`;

          // Two-line center badge
          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2;

          ctx.font = 'bold 11px sans-serif';
          const tW1 = ctx.measureText(line1).width;
          ctx.font = '10px monospace';
          const tW2 = ctx.measureText(line2).width;
          const badgeW = Math.max(tW1, tW2) + 16;
          const badgeH = 34;

          ctx.fillStyle = strokeColor;
          this.drawRoundedRect(ctx, midX - badgeW / 2, midY - badgeH / 2, badgeW, badgeH, 6);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(line1, midX, midY - 3);

          ctx.font = '10px monospace';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.fillText(line2, midX, midY + 11);
          ctx.textAlign = 'left';

          if (isSelected) {
            this.drawHandle(ctx, x1, y1);
            this.drawHandle(ctx, x2, y2);
          }
        }
        break;
      }

      case 'channel': {
        const p2 = d.points[1];
        const x2 = this.timeToX(wrapper, p2.time);
        const y2 = this.priceToY(wrapper, p2.price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const offsetPrice = d.channelOffsetPrice ?? (p1.price * -0.015);
          const y1_par = this.priceToY(wrapper, p1.price + offsetPrice);
          const y2_par = this.priceToY(wrapper, p2.price + offsetPrice);

          if (y1_par !== null && y2_par !== null) {
            // Base trendline
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            // Parallel line
            ctx.beginPath();
            ctx.moveTo(x1, y1_par);
            ctx.lineTo(x2, y2_par);
            ctx.stroke();

            // Median dashed line
            const midY1 = (y1 + y1_par) / 2;
            const midY2 = (y2 + y2_par) / 2;
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = this.hexToRgba(d.color, 0.6);
            ctx.beginPath();
            ctx.moveTo(x1, midY1);
            ctx.lineTo(x2, midY2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.strokeStyle = d.color;

            // Shaded band
            ctx.fillStyle = this.hexToRgba(d.color, 0.12);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.lineTo(x2, y2_par);
            ctx.lineTo(x1, y1_par);
            ctx.closePath();
            ctx.fill();

            if (isSelected) {
              this.drawHandle(ctx, x1, y1);
              this.drawHandle(ctx, x2, y2);
              this.drawHandle(ctx, x1, y1_par);
              this.drawHandle(ctx, x2, y2_par);
              // Middle handle on parallel line for offset adjustments
              this.drawHandle(ctx, (x1 + x2) / 2, (y1_par + y2_par) / 2);
            }
          }
        }
        break;
      }

      case 'fixed_vp': {
        const p2 = d.points[1];
        const x2 = this.timeToX(wrapper, p2.time);
        const y2 = this.priceToY(wrapper, p2.price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const minX = Math.min(x1, x2);
          const maxX = Math.max(x1, x2);
          const minY = Math.min(y1, y2);
          const maxY = Math.max(y1, y2);
          const boxW = Math.max(8, maxX - minX);
          const boxH = Math.max(8, maxY - minY);

          // Bounding Box
          ctx.fillStyle = this.hexToRgba(d.color || '#00E5FF', 0.07);
          ctx.fillRect(minX, minY, boxW, boxH);

          ctx.strokeStyle = this.hexToRgba(d.color || '#00E5FF', isSelected ? 0.9 : 0.45);
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(minX, minY, boxW, boxH);
          ctx.setLineDash([]);

          // Compute and render Fixed Range Profile (memoized across pan/zoom frames)
          if (wrapper.candles && wrapper.candles.length > 0 && window.VolumeProfileEngine) {
            const t1 = Math.min(p1.time, p2.time);
            const t2 = Math.max(p1.time, p2.time);
            const lastC = wrapper.candles[wrapper.candles.length - 1];
            const cacheKey = `${t1}_${t2}_${wrapper.candles.length}_${lastC?.volume ?? 0}_${lastC?.close ?? 0}`;
            let profile = (d._frvpCache && d._frvpCache.key === cacheKey) ? d._frvpCache.profile : null;
            if (!profile) {
              profile = window.VolumeProfileEngine.calculateFRVP(wrapper.candles, t1, t2, { rowCount: 45, vaPercent: 0.70 });
              Object.defineProperty(d, '_frvpCache', { value: { key: cacheKey, profile }, writable: true, configurable: true });
            }

            if (profile && profile.bins && profile.maxBinVolume > 0) {
              const maxBarW = Math.min(boxW * 0.72, 150);

              profile.bins.forEach((bin) => {
                if (bin.totalVol <= 0) return;
                const bYHigh = wrapper.mainSeries.priceToCoordinate(bin.priceHigh);
                const bYLow = wrapper.mainSeries.priceToCoordinate(bin.priceLow);
                if (bYHigh === null || bYLow === null) return;

                const bTop = Math.min(bYHigh, bYLow);
                const bHeight = Math.max(1.2, Math.abs(bYHigh - bYLow) - 0.5);

                const totalBarW = (bin.totalVol / profile.maxBinVolume) * maxBarW;
                const buyW = (bin.buyVol / bin.totalVol) * totalBarW;
                const sellW = Math.max(0, totalBarW - buyW);

                const barStartX = maxX - totalBarW;

                ctx.fillStyle = bin.isInVA ? 'rgba(8, 153, 129, 0.85)' : 'rgba(8, 153, 129, 0.30)';
                ctx.fillRect(barStartX, bTop, buyW, bHeight);

                ctx.fillStyle = bin.isInVA ? 'rgba(242, 54, 69, 0.85)' : 'rgba(242, 54, 69, 0.30)';
                ctx.fillRect(barStartX + buyW, bTop, sellW, bHeight);
              });

              // FRVP POC Line & Badge
              const yPoc = wrapper.mainSeries.priceToCoordinate(profile.poc.price);
              if (yPoc !== null && !isNaN(yPoc)) {
                ctx.save();
                ctx.strokeStyle = '#FF9800';
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.moveTo(minX, yPoc);
                ctx.lineTo(maxX, yPoc);
                ctx.stroke();

                const pocText = `POC: $${profile.poc.price >= 100 ? profile.poc.price.toFixed(2) : profile.poc.price.toFixed(4)}`;
                ctx.font = 'bold 8.5px monospace';
                const txtW = ctx.measureText(pocText).width;
                ctx.fillStyle = '#FF9800';
                ctx.fillRect(minX + 4, yPoc - 7, txtW + 6, 14);
                ctx.fillStyle = '#000000';
                ctx.fillText(pocText, minX + 7, yPoc + 3.5);
                ctx.restore();
              }

              // FRVP VAH & VAL
              const yVah = wrapper.mainSeries.priceToCoordinate(profile.vah.price);
              const yVal = wrapper.mainSeries.priceToCoordinate(profile.val.price);
              if (yVah !== null && !isNaN(yVah)) {
                ctx.save();
                ctx.strokeStyle = '#00E5FF';
                ctx.lineWidth = 1.2;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(minX, yVah);
                ctx.lineTo(maxX, yVah);
                ctx.stroke();
                ctx.restore();
              }
              if (yVal !== null && !isNaN(yVal)) {
                ctx.save();
                ctx.strokeStyle = '#00E5FF';
                ctx.lineWidth = 1.2;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(minX, yVal);
                ctx.lineTo(maxX, yVal);
                ctx.stroke();
                ctx.restore();
              }
            }
          }

          if (isSelected) {
            this.drawHandle(ctx, x1, y1);
            this.drawHandle(ctx, x2, y2);
            this.drawHandle(ctx, x1, y2);
            this.drawHandle(ctx, x2, y1);
          }
        }
        break;
      }
    }

    ctx.restore();
  }

  drawHandle(ctx, x, y) {
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawRoundedRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  /* -------------------------------------------------------------
     Hit Testing (Handles & Shapes)
     ------------------------------------------------------------- */

  hitTestHandles(wrapper, mx, my) {
    const sym = wrapper.config.symbol.toUpperCase().replace('/', '');
    const list = this.getDrawingsForSymbol(sym);
    const canvas = wrapper._drawingCanvas || document.getElementById(`drawing-canvas-${wrapper.id}`);
    const rect = canvas ? canvas.getBoundingClientRect() : { width: 500 };

    for (const d of list) {
      if (d.id !== this.selectedDrawingId) continue;
      if (!this.syncMTF && d.interval && d.interval !== wrapper.config.interval) continue;

      if (d.type === 'horizontal') {
        const y = this.priceToY(wrapper, d.points[0].price);
        if (y !== null) {
          const midX = rect.width / 2;
          if (Math.hypot(mx - midX, my - y) <= 12 || Math.hypot(mx - 40, my - y) <= 12 || Math.hypot(mx - (rect.width - 60), my - y) <= 12) {
            return { drawing: d, pointIndex: 0, handleType: 'horizontal' };
          }
        }
      } else if ((d.type === 'rectangle' || d.type === 'fixed_vp') && d.points.length >= 2) {
        const x1 = this.timeToX(wrapper, d.points[0].time);
        const y1 = this.priceToY(wrapper, d.points[0].price);
        const x2 = this.timeToX(wrapper, d.points[1].time);
        const y2 = this.priceToY(wrapper, d.points[1].price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          if (Math.hypot(mx - x1, my - y1) <= 12) return { drawing: d, pointIndex: 0, handleType: 'rect_corner' };
          if (Math.hypot(mx - x2, my - y2) <= 12) return { drawing: d, pointIndex: 1, handleType: 'rect_corner' };
          if (Math.hypot(mx - x1, my - y2) <= 12) return { drawing: d, pointIndex: 'tl_br', handleType: 'rect_corner' };
          if (Math.hypot(mx - x2, my - y1) <= 12) return { drawing: d, pointIndex: 'tr_bl', handleType: 'rect_corner' };
        }
      } else if (d.type === 'channel' && d.points.length >= 2) {
        const x1 = this.timeToX(wrapper, d.points[0].time);
        const y1 = this.priceToY(wrapper, d.points[0].price);
        const x2 = this.timeToX(wrapper, d.points[1].time);
        const y2 = this.priceToY(wrapper, d.points[1].price);
        const offsetPrice = d.channelOffsetPrice ?? (d.points[0].price * -0.015);
        const y1_par = this.priceToY(wrapper, d.points[0].price + offsetPrice);
        const y2_par = this.priceToY(wrapper, d.points[1].price + offsetPrice);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null && y1_par !== null && y2_par !== null) {
          if (Math.hypot(mx - x1, my - y1) <= 12) return { drawing: d, pointIndex: 0 };
          if (Math.hypot(mx - x2, my - y2) <= 12) return { drawing: d, pointIndex: 1 };
          if (Math.hypot(mx - x1, my - y1_par) <= 12) {
            return { drawing: d, pointIndex: 2, handleType: 'channel_parallel_p1' };
          }
          if (Math.hypot(mx - x2, my - y2_par) <= 12) {
            return { drawing: d, pointIndex: 2, handleType: 'channel_parallel_p2' };
          }
          if (Math.hypot(mx - (x1 + x2) / 2, my - (y1_par + y2_par) / 2) <= 12) {
            return { drawing: d, pointIndex: 2, handleType: 'channel_parallel_mid' };
          }
        }
      } else {
        for (let i = 0; i < d.points.length; i++) {
          const pt = d.points[i];
          const x = this.timeToX(wrapper, pt.time);
          const y = this.priceToY(wrapper, pt.price);
          if (x !== null && y !== null) {
            if (Math.hypot(mx - x, my - y) <= 12) {
              return { drawing: d, pointIndex: i };
            }
          }
        }
      }
    }
    return null;
  }

  hitTestDrawings(wrapper, mx, my) {
    const sym = wrapper.config.symbol.toUpperCase().replace('/', '');
    const list = this.getDrawingsForSymbol(sym);
    if (!list || list.length === 0) return null;

    const threshold = 10;

    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i];
      if (!this.syncMTF && d.interval && d.interval !== wrapper.config.interval) continue;

      if (d.type === 'horizontal') {
        const y = this.priceToY(wrapper, d.points[0].price);
        if (y !== null && Math.abs(my - y) <= threshold) {
          return d;
        }
      } else if (d.type === 'trendline' && d.points.length >= 2) {
        const x1 = this.timeToX(wrapper, d.points[0].time);
        const y1 = this.priceToY(wrapper, d.points[0].price);
        const x2 = this.timeToX(wrapper, d.points[1].time);
        const y2 = this.priceToY(wrapper, d.points[1].price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const dist = this.distToSegment({ x: mx, y: my }, { x: x1, y: y1 }, { x: x2, y: y2 });
          if (dist <= threshold) return d;
        }
      } else if ((d.type === 'rectangle' || d.type === 'fixed_vp') && d.points.length >= 2) {
        const x1 = this.timeToX(wrapper, d.points[0].time);
        const y1 = this.priceToY(wrapper, d.points[0].price);
        const x2 = this.timeToX(wrapper, d.points[1].time);
        const y2 = this.priceToY(wrapper, d.points[1].price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const minX = Math.min(x1, x2);
          const maxX = Math.max(x1, x2);
          const minY = Math.min(y1, y2);
          const maxY = Math.max(y1, y2);
          if (mx >= minX - threshold && mx <= maxX + threshold &&
              my >= minY - threshold && my <= maxY + threshold) {
            return d;
          }
        }
      } else if (d.type === 'fibonacci' && d.points.length >= 2) {
        const p1 = d.points[0];
        const p2 = d.points[1];
        const x1 = this.timeToX(wrapper, p1.time);
        const y1 = this.priceToY(wrapper, p1.price);
        const x2 = this.timeToX(wrapper, p2.time);
        const y2 = this.priceToY(wrapper, p2.price);

        if (y1 !== null && y2 !== null) {
          const canvas = wrapper._drawingCanvas || document.getElementById(`drawing-canvas-${wrapper.id}`);
          const rectWidth = canvas ? canvas.getBoundingClientRect().width : 500;
          const anchor1 = x1 ?? 0;
          const anchor2 = x2 ?? rectWidth;
          const startX = Math.min(anchor1, anchor2) - 10;
          const endX = Math.min(rectWidth - 5, Math.max(anchor1, anchor2) + 120) + 10;
          if (mx >= startX && mx <= endX) {
            const ratios = [0.0, 0.236, 0.382, 0.5, 0.618, 0.786, 1.0];
            const priceDiff = p2.price - p1.price;
            for (const r of ratios) {
              const lvlPrice = p1.price + priceDiff * r;
              const lvlY = this.priceToY(wrapper, lvlPrice);
              if (lvlY !== null && Math.abs(my - lvlY) <= threshold) {
                return d;
              }
            }
          }
          if (x1 !== null && x2 !== null) {
            const dist = this.distToSegment({ x: mx, y: my }, { x: x1, y: y1 }, { x: x2, y: y2 });
            if (dist <= threshold) return d;
          }
        }
      } else if (d.type === 'ruler' && d.points.length >= 2) {
        const x1 = this.timeToX(wrapper, d.points[0].time);
        const y1 = this.priceToY(wrapper, d.points[0].price);
        const x2 = this.timeToX(wrapper, d.points[1].time);
        const y2 = this.priceToY(wrapper, d.points[1].price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const minX = Math.min(x1, x2);
          const maxX = Math.max(x1, x2);
          const minY = Math.min(y1, y2);
          const maxY = Math.max(y1, y2);
          if (mx >= minX - threshold && mx <= maxX + threshold &&
              my >= minY - threshold && my <= maxY + threshold) {
            return d;
          }
        }
      } else if (d.type === 'channel' && d.points.length >= 2) {
        const x1 = this.timeToX(wrapper, d.points[0].time);
        const y1 = this.priceToY(wrapper, d.points[0].price);
        const x2 = this.timeToX(wrapper, d.points[1].time);
        const y2 = this.priceToY(wrapper, d.points[1].price);
        const offsetPrice = d.channelOffsetPrice ?? (d.points[0].price * -0.015);
        const y1_par = this.priceToY(wrapper, d.points[0].price + offsetPrice);
        const y2_par = this.priceToY(wrapper, d.points[1].price + offsetPrice);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null && y1_par !== null && y2_par !== null) {
          const dist1 = this.distToSegment({ x: mx, y: my }, { x: x1, y: y1 }, { x: x2, y: y2 });
          const dist2 = this.distToSegment({ x: mx, y: my }, { x: x1, y: y1_par }, { x: x2, y: y2_par });
          if (dist1 <= threshold || dist2 <= threshold) return d;
        }
      }
    }
    return null;
  }

  distToSegment(p, v, w) {
    const l2 = (w.x - v.x) ** 2 + (w.y - v.y) ** 2;
    if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
    let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (v.x + t * (w.x - v.x)), p.y - (v.y + t * (w.y - v.y)));
  }

  hexToRgba(hex, alpha = 1) {
    if (typeof hex !== 'string' || !hex) hex = '#00E5FF';
    const trimmed = hex.trim();
    if (!trimmed.startsWith('#')) {
      if (/^rgba?\(/i.test(trimmed)) return trimmed;
      hex = '#00E5FF';
    }
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map((x) => x + x).join('');
    if (c.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(c)) c = '00E5FF';
    const num = parseInt(c, 16);
    return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
  }

  renderAllCharts(symbolFilter = null) {
    if (!window.chartManager) return;
    const filterSym = symbolFilter ? symbolFilter.toUpperCase().replace('/', '') : null;
    window.chartManager.charts.forEach((wrapper) => {
      if (filterSym && wrapper.config.symbol.toUpperCase().replace('/', '') !== filterSym) return;
      this.renderChartDrawings(wrapper);
    });
  }

  /* -------------------------------------------------------------
     Storage & Multi-Monitor Sync
     ------------------------------------------------------------- */

  saveToStorage() {
    try {
      const data = {};
      this.drawings.forEach((v, k) => {
        data[k] = v;
      });
      localStorage.setItem('16x16_drawings_v1', JSON.stringify(data));
    } catch (e) {}
  }

  loadFromStorage() {
    try {
      const raw = localStorage.getItem('16x16_drawings_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        Object.entries(parsed).forEach(([sym, list]) => {
          this.drawings.set(sym, list);
        });
      }
    } catch (e) {}
  }

  broadcastDrawingUpdate() {
    if (window.dualScreenManager) {
      window.dualScreenManager.broadcast({
        type: 'DRAWINGS_UPDATED',
        drawingsData: Object.fromEntries(this.drawings)
      });
    }
  }

  applyRemoteDrawings(drawingsData) {
    if (!drawingsData) return;
    this.drawings.clear();
    Object.entries(drawingsData).forEach(([sym, list]) => {
      this.drawings.set(sym, list);
    });
    this.saveToStorage();
    this.renderAllCharts();
  }

  /* -------------------------------------------------------------
     Floating Toolbar & Context Menu
     ------------------------------------------------------------- */

  initGlobalListeners() {
    window.addEventListener('keydown', (e) => {
      if (!e.key) return;
      const isInput = ['input', 'textarea', 'select'].includes(document.activeElement?.tagName?.toLowerCase());
      if (isInput) return;

      // Undo: Cmd+Z or Ctrl+Z
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        this.undo();
        return;
      }

      // Redo: Cmd+Shift+Z or Ctrl+Shift+Z or Ctrl+Y
      if (((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'z') ||
          ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        this.redo();
        return;
      }

      // Duplicate: Cmd+D or Ctrl+D
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        if (this.selectedDrawingId) {
          e.preventDefault();
          this.duplicateSelected();
          return;
        }
      }

      // Delete: Delete or Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (this.selectedDrawingId) {
          e.preventDefault();
          this.deleteSelected();
          return;
        }
      }

      // Escape: cancel pending drawing or deselect
      if (e.key === 'Escape') {
        let handled = false;
        if (this.isPendingSecondClick || this.currentDrawing) {
          this.cancelCurrentDrawing();
          handled = true;
        } else if (this.selectedDrawingId) {
          this.selectedDrawingId = null;
          this.hideFloatingToolbar();
          this.hideContextMenu();
          this.renderAllCharts();
          handled = true;
        }
        if (this.activeTool !== 'cursor') {
          this.setTool('cursor');
          handled = true;
        }
        if (handled) {
          e.stopImmediatePropagation();
        }
      }
    });

    window.addEventListener('mousedown', (e) => {
      if (this.contextMenuEl && !this.contextMenuEl.contains(e.target)) {
        this.hideContextMenu();
      }
    });

    window.addEventListener('mousemove', (e) => {
      if ((this.currentDrawing || this.dragHandle) && this.activeDrawingWrapper) {
        this.onPointerMove(this.activeDrawingWrapper, e);
      }
    });
    window.addEventListener('touchmove', (e) => {
      if ((this.currentDrawing || this.dragHandle) && this.activeDrawingWrapper) {
        if (e.cancelable) e.preventDefault();
        this.onPointerMove(this.activeDrawingWrapper, e);
      }
    }, { passive: false });

    window.addEventListener('mouseup', (e) => {
      if ((this.currentDrawing || this.dragHandle) && this.activeDrawingWrapper) {
        this.onPointerUp(this.activeDrawingWrapper, e);
      }
    });
    window.addEventListener('touchend', (e) => {
      if ((this.currentDrawing || this.dragHandle) && this.activeDrawingWrapper) {
        if (e.cancelable) e.preventDefault();
        this.onPointerUp(this.activeDrawingWrapper, e);
      }
    }, { passive: false });
  }

  /**
   * Create price alert directly on selected horizontal line or trendline
   */
  createAlertFromSelected() {
    if (!this.selectedDrawingId) return;
    const d = this.findDrawingById(this.selectedDrawingId);
    if (!d || !d.points || d.points.length === 0) return;
    if (d.type !== 'horizontal' && d.type !== 'trendline') return;

    let targetWrapper = null;
    if (window.chartManager) {
      targetWrapper = Array.from(window.chartManager.charts.values()).find(
        (w) => w.config.symbol.toUpperCase().replace('/', '') === d.symbol
      );
      if (!targetWrapper) {
        targetWrapper = window.chartManager.charts.get(window.chartManager.activeChartId);
      }
    }

    const last = targetWrapper?.candles?.[targetWrapper.candles.length - 1];
    const currentPrice = last ? last.close : d.points[0].price;

    let targetPrice = d.points[0].price;
    if (d.type === 'trendline' && d.points.length >= 2) {
      const p1 = d.points[0];
      const p2 = d.points[1];
      const curTime = last ? last.time : p2.time;
      if (p2.time !== p1.time) {
        const slope = (p2.price - p1.price) / (p2.time - p1.time);
        targetPrice = p1.price + slope * (curTime - p1.time);
      } else {
        targetPrice = p2.price;
      }
    }

    if (isNaN(targetPrice) || targetPrice <= 0) {
      targetPrice = d.points[0].price;
    }

    if (!window.alertsManager) {
      if (window.showToast) {
        window.showToast('⚠️ ალერტები მიუწვდომელია', 'ალერტების სისტემა არ არის ხელმისაწვდომი', 'info');
      }
      return;
    }

    const chartId = targetWrapper ? targetWrapper.id : 0;
    const sym = d.symbol || targetWrapper?.config?.symbol || 'BTCUSDT';
    const createdAlert = window.alertsManager.addAlert(chartId, sym, targetPrice, currentPrice);

    if (window.chartManager && targetWrapper) {
      window.chartManager.renderChartAlerts(targetWrapper);
    }

    if (window.showToast && createdAlert) {
      const formattedPrice = createdAlert.price >= 100 ? createdAlert.price.toFixed(2) : createdAlert.price.toFixed(4);
      window.showToast('🔔 ალერტი ხაზზე გააქტიურდა', `${sym} ფასზე: $${formattedPrice} (${d.type === 'trendline' ? 'ტრენდლაინი' : 'ჰორიზონტალური'})`, 'alert');
    }
  }

  ensureFloatingToolbar() {
    if (this.floatingToolbarEl) return this.floatingToolbarEl;
    const el = document.createElement('div');
    el.id = 'drawing-floating-toolbar';
    el.className = 'drawing-floating-toolbar';
    el.style.display = 'none';

    el.innerHTML = `
      <div class="dft-drag-badge" title="მონიშნული ნახაზი">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 3 7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/></svg>
      </div>
      <div class="dft-divider"></div>
      <button class="dft-btn dft-color-btn" id="dft-color-btn" title="ფერის შეცვლა">
        <span class="dft-color-dot" id="dft-color-dot"></span>
      </button>
      <button class="dft-btn dft-width-btn" id="dft-width-btn" title="ხაზის სისქე (1px-4px)">
        <span id="dft-width-text">2px</span>
      </button>
      <button class="dft-btn dft-duplicate-btn" id="dft-duplicate-btn" title="დუბლირება (Cmd+D / Ctrl+D)">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="13" height="13" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
      </button>
      <button class="dft-btn dft-alert-btn" id="dft-alert-btn" title="ალერტის დაყენება ამ ხაზზე (🔔 Alert on Line)" style="display: none;">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
        <span style="font-weight:600;font-size:11px;margin-left:4px;">ალერტი</span>
      </button>
      <div class="dft-divider"></div>
      <button class="dft-btn dft-delete-btn" id="dft-delete-btn" title="ნახაზის წაშლა (Delete / Backspace)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
        <span style="font-weight:600;font-size:11px;margin-left:4px;">წაშლა</span>
      </button>
      <button class="dft-btn dft-close-btn" id="dft-close-btn" title="მონიშვნის მოხსნა (Esc)">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    `;

    document.body.appendChild(el);

    el.querySelector('#dft-delete-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.deleteSelected();
    });

    el.querySelector('#dft-duplicate-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.duplicateSelected();
    });

    el.querySelector('#dft-alert-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.createAlertFromSelected();
    });

    el.querySelector('#dft-close-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedDrawingId = null;
      this.hideFloatingToolbar();
      this.renderAllCharts();
    });

    el.querySelector('#dft-color-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.selectedDrawingId) return;
      const d = this.findDrawingById(this.selectedDrawingId);
      if (!d) return;
      const curIdx = this.palette.indexOf(d.color);
      const nextColor = this.palette[(curIdx + 1) % this.palette.length];
      this.setColor(nextColor);
    });

    el.querySelector('#dft-width-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.selectedDrawingId) return;
      const d = this.findDrawingById(this.selectedDrawingId);
      if (!d) return;
      this.pushHistory();
      const widths = [1, 2, 3, 4];
      const curIdx = widths.indexOf(d.lineWidth || 2);
      d.lineWidth = widths[(curIdx + 1) % widths.length];
      this.saveToStorage();
      this.broadcastDrawingUpdate();
      this.renderAllCharts();
      this.updateFloatingToolbar();
    });

    this.floatingToolbarEl = el;
    return el;
  }

  updateFloatingToolbar(wrapper) {
    if (!this.selectedDrawingId || !this.isVisible) {
      this.hideFloatingToolbar();
      return;
    }
    const d = this.findDrawingById(this.selectedDrawingId);
    if (!d) {
      this.hideFloatingToolbar();
      return;
    }

    const el = this.ensureFloatingToolbar();
    const dot = el.querySelector('#dft-color-dot');
    if (dot) dot.style.backgroundColor = d.color || '#00E5FF';
    const widthText = el.querySelector('#dft-width-text');
    if (widthText) widthText.textContent = `${d.lineWidth || 2}px`;

    const alertBtn = el.querySelector('#dft-alert-btn');
    if (alertBtn) {
      const isLine = d.type === 'horizontal' || d.type === 'trendline';
      alertBtn.style.display = isLine ? 'inline-flex' : 'none';
    }

    let targetWrapper = wrapper;
    if (!targetWrapper || !targetWrapper.chart) {
      if (window.chartManager) {
        targetWrapper = Array.from(window.chartManager.charts.values()).find(
          (w) => w.config.symbol.toUpperCase().replace('/', '') === d.symbol
        );
      }
    }
    if (!targetWrapper) {
      targetWrapper = window.chartManager?.charts.get(window.chartManager?.activeChartId);
    }
    if (!targetWrapper) return;

    const container = document.getElementById(`canvas-container-${targetWrapper.id}`);
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    let posX = containerRect.left + containerRect.width / 2 - 110;
    let posY = containerRect.top + 16;

    if (d.points && d.points.length > 0) {
      const p1 = d.points[0];
      const cx = this.timeToX(targetWrapper, p1.time);
      const cy = this.priceToY(targetWrapper, p1.price);
      if (cx !== null && !isNaN(cx) && cx > 0 && cx < containerRect.width) {
        posX = containerRect.left + cx - 80;
      }
      if (cy !== null && !isNaN(cy) && cy > 40 && cy < containerRect.height) {
        posY = containerRect.top + cy - 44;
      }
    }

    el.style.display = 'flex';
    const toolbarWidth = el.offsetWidth || 260;
    const maxRight = Math.min(containerRect.right, window.innerWidth) - toolbarWidth - 8;
    posX = Math.max(8, Math.min(posX, maxRight));
    posY = Math.max(containerRect.top + 8, Math.min(posY, containerRect.bottom - 45));

    el.style.left = `${Math.round(posX)}px`;
    el.style.top = `${Math.round(posY)}px`;
  }

  hideFloatingToolbar() {
    if (this.floatingToolbarEl) {
      this.floatingToolbarEl.style.display = 'none';
    }
  }

  showContextMenu(wrapper, drawing, clientX, clientY) {
    this.hideContextMenu();

    const isLine = drawing.type === 'horizontal' || drawing.type === 'trendline';
    const alertHtml = isLine ? `
      <div class="drawing-context-menu-item" id="dc-alert" style="color: #ff9800;">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
        <span>ალერტი ხაზზე (🔔 Alert)</span>
      </div>
    ` : '';

    const menu = document.createElement('div');
    menu.className = 'drawing-context-menu';
    menu.innerHTML = `
      <div class="drawing-context-menu-item" id="dc-duplicate">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="13" height="13" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
        <span>დუბლირება (Duplicate)</span>
      </div>
      ${alertHtml}
      <div class="drawing-context-menu-item" id="dc-color">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24"/><path d="m14.83 9.17 4.24-4.24"/><path d="m14.83 14.83 4.24 4.24"/><path d="m9.17 14.83-4.24 4.24"/></svg>
        <span>ფერის შეცვლა</span>
      </div>
      <div class="drawing-context-menu-item danger" id="dc-delete">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
        <span>ნახაზის წაშლა (Delete)</span>
      </div>
      <div class="drawing-context-menu-item" id="dc-clear-symbol">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h18v18H3z"/><path d="m9 9 6 6"/><path d="m15 9-6 6"/></svg>
        <span>ამ ჩარტის გასუფთავება</span>
      </div>
    `;

    document.body.appendChild(menu);
    this.contextMenuEl = menu;

    const menuWidth = 190;
    const menuHeight = isLine ? 175 : 140;
    let x = clientX;
    let y = clientY;
    if (x + menuWidth > window.innerWidth) x = window.innerWidth - menuWidth - 10;
    if (y + menuHeight > window.innerHeight) y = window.innerHeight - menuHeight - 10;

    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;

    menu.querySelector('#dc-duplicate').addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedDrawingId = drawing.id;
      this.duplicateSelected();
      this.hideContextMenu();
    });

    const dcAlert = menu.querySelector('#dc-alert');
    if (dcAlert) {
      dcAlert.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectedDrawingId = drawing.id;
        this.createAlertFromSelected();
        this.hideContextMenu();
      });
    }

    menu.querySelector('#dc-color').addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedDrawingId = drawing.id;
      const curIdx = this.palette.indexOf(drawing.color);
      const nextColor = this.palette[(curIdx + 1) % this.palette.length];
      this.setColor(nextColor);
      this.hideContextMenu();
    });

    menu.querySelector('#dc-delete').addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedDrawingId = drawing.id;
      this.deleteSelected();
      this.hideContextMenu();
    });

    menu.querySelector('#dc-clear-symbol').addEventListener('click', (e) => {
      e.stopPropagation();
      this.clearDrawingsForChart(wrapper);
      this.hideContextMenu();
    });
  }

  hideContextMenu() {
    if (this.contextMenuEl) {
      this.contextMenuEl.remove();
      this.contextMenuEl = null;
    }
  }
}

window.drawingEngine = new DrawingEngine();
