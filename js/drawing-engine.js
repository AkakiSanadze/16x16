/**
 * Professional Drawing Tools Engine & Multi-Timeframe Synchronization.
 * Supports: Trendline, Horizontal Line, Fibonacci Retracement, Rectangle (Supply/Demand),
 * Price Range (Measure Ruler), and Parallel Channel.
 * Canonical coordinate storage: { symbol, time, price }.
 * Real-time synchronization across all 16 charts and across dual monitors via BroadcastChannel.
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

    // Active in-progress drawing state
    this.currentDrawing = null;
    this.dragHandle = null; // { drawing, pointIndex }

    // Palette colors
    this.palette = ['#00E5FF', '#FFD600', '#00E676', '#FF5252', '#E040FB', '#FFFFFF'];

    this.floatingToolbarEl = null;
    this.contextMenuEl = null;

    this.loadFromStorage();
    this.initGlobalListeners();
  }

  /**
   * Set active tool
   */
  setTool(toolName, keepSelection = false) {
    this.activeTool = toolName;
    if (!keepSelection) {
      this.selectedDrawingId = null;
      this.hideFloatingToolbar();
    }
    this.currentDrawing = null;
    this.dragHandle = null;

    // Update toolbar active states
    document.querySelectorAll('.btn-draw-tool').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tool === toolName);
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
      swatch.classList.toggle('active', swatch.dataset.color === color);
    });

    // If a drawing is currently selected, update its color
    if (this.selectedDrawingId) {
      const d = this.findDrawingById(this.selectedDrawingId);
      if (d) {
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
      btn.title = `MTF სინქრონიზაცია: ${this.syncMTF ? 'ჩართულია (ყველა ტაიმფრეიმზე)' : 'გამორთულია'}`;
    }
    if (window.showToast) {
      window.showToast('ნახაზების სინქრონიზაცია', this.syncMTF ? 'MTF სინქრონიზაცია ჩაირთო ✅' : 'სინქრონიზაცია გაითიშა ❌', 'info');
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
    }
    if (!this.isVisible) {
      this.hideFloatingToolbar();
      this.hideContextMenu();
    }
    this.renderAllCharts();
    if (window.showToast) {
      window.showToast('ნახაზები', this.isVisible ? 'ნახაზები გამოჩნდა' : 'ნახაზები დაიმალა', 'info');
    }
  }

  /**
   * Clear all drawings for all symbols & remove all chart S/R lines
   */
  clearAllDrawings() {
    this.drawings.clear();
    this.selectedDrawingId = null;
    this.currentDrawing = null;
    this.hideFloatingToolbar();
    this.hideContextMenu();

    // Also remove any price lines from chartManager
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
      window.showToast('ნახაზები გასუფთავდა', 'ყველა ნახაზი და ხაზი წაიშალა 🗑️', 'info');
    }
  }

  /**
   * Clear all drawings for a specific symbol
   */
  clearDrawingsForSymbol(symbol) {
    if (!symbol) return;
    const sym = symbol.toUpperCase().replace('/', '');
    if (this.drawings.has(sym)) {
      this.drawings.set(sym, []);
    }
    this.selectedDrawingId = null;
    this.hideFloatingToolbar();
    this.hideContextMenu();

    // Clear price lines on charts with matching symbol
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
      window.showToast('ნახაზები გასუფთავდა', `${sym}-ის ნახაზები წაიშალა 🗑️`, 'info');
    }
  }

  /**
   * Delete selected drawing
   */
  deleteSelected() {
    if (!this.selectedDrawingId) return;

    let deleted = false;
    let deletedSym = null;
    this.drawings.forEach((list, sym) => {
      const idx = list.findIndex((d) => d.id === this.selectedDrawingId);
      if (idx !== -1) {
        list.splice(idx, 1);
        deleted = true;
        deletedSym = sym;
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

  /**
   * Attach Drawing Canvas overlay to a chart instance
   */
  attachToChart(wrapper) {
    const container = document.getElementById(`canvas-container-${wrapper.id}`);
    if (!container) return;

    let canvas = document.getElementById(`drawing-canvas-${wrapper.id}`);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = `drawing-canvas-${wrapper.id}`;
      canvas.className = 'chart-drawing-overlay';
      container.appendChild(canvas);
    }

    // Set pixel size based on container rect
    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
      this.renderChartDrawings(wrapper);
      if (this.selectedDrawingId) {
        this.updateFloatingToolbar(wrapper);
      }
    };

    // Initial size
    setTimeout(resizeCanvas, 50);

    // Subscribe to chart zoom / scroll
    wrapper.chart.timeScale().subscribeVisibleTimeRangeChange(() => {
      requestAnimationFrame(() => {
        this.renderChartDrawings(wrapper);
        if (this.selectedDrawingId) {
          this.updateFloatingToolbar(wrapper);
        }
      });
    });
    wrapper.chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      requestAnimationFrame(() => {
        this.renderChartDrawings(wrapper);
        if (this.selectedDrawingId) {
          this.updateFloatingToolbar(wrapper);
        }
      });
    });

    // Detect hover over drawings in cursor mode so pointer-events toggle automatically
    container.addEventListener('mousemove', (e) => {
      if (this.activeTool !== 'cursor') return;
      if (this.dragHandle) return;

      const coord = this.getEventTimeAndPrice(wrapper, e);
      if (!coord) {
        canvas.style.pointerEvents = 'none';
        canvas.style.cursor = 'default';
        return;
      }

      const handleHit = this.hitTestHandles(wrapper, coord.x, coord.y);
      const drawingHit = this.hitTestDrawings(wrapper, coord.x, coord.y);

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

    // Clicking empty space on chart deselects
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

    // Pointer / Touch events on canvas
    canvas.addEventListener('mousedown', (e) => this.onPointerDown(wrapper, e));
    canvas.addEventListener('touchstart', (e) => {
      if (this.activeTool !== 'cursor' || this.dragHandle) {
        if (e.cancelable) e.preventDefault();
      }
      this.onPointerDown(wrapper, e);
    }, { passive: false });

    // Right-click context menu on canvas drawings
    canvas.addEventListener('contextmenu', (e) => {
      const coord = this.getEventTimeAndPrice(wrapper, e);
      if (!coord) return;
      const hit = this.hitTestDrawings(wrapper, coord.x, coord.y);
      if (hit) {
        e.preventDefault();
        e.stopPropagation();
        this.selectedDrawingId = hit.id;
        this.renderAllCharts();
        this.showContextMenu(wrapper, hit, e.clientX, e.clientY);
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.currentDrawing || this.dragHandle) {
        this.onPointerMove(wrapper, e);
      }
    });
    window.addEventListener('touchmove', (e) => {
      if (this.currentDrawing || this.dragHandle) {
        if (e.cancelable) e.preventDefault();
        this.onPointerMove(wrapper, e);
      }
    }, { passive: false });

    window.addEventListener('mouseup', (e) => {
      if (this.currentDrawing || this.dragHandle) {
        this.onPointerUp(wrapper, e);
      }
    });
    window.addEventListener('touchend', (e) => {
      if (this.currentDrawing || this.dragHandle) {
        if (e.cancelable) e.preventDefault();
        this.onPointerUp(wrapper, e);
      }
    }, { passive: false });

    // Window resize observer
    const ro = new ResizeObserver(() => {
      resizeCanvas();
    });
    ro.observe(container);
  }

  /**
   * Convert Pointer Event coordinates to Chart Time & Price
   */
  getEventTimeAndPrice(wrapper, e) {
    const canvas = document.getElementById(`drawing-canvas-${wrapper.id}`);
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();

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

    const time = wrapper.chart.timeScale().coordinateToTime(x);
    const price = wrapper.mainSeries.coordinateToPrice(y);

    return { x, y, time, price };
  }

  /**
   * Pointer Down Event
   */
  onPointerDown(wrapper, e) {
    if (!this.isVisible) return;
    const coord = this.getEventTimeAndPrice(wrapper, e);
    if (!coord || coord.price === null) return;

    const sym = wrapper.config.symbol.toUpperCase().replace('/', '');
    const list = this.getDrawingsForSymbol(sym);

    // 1. Check if clicking on an existing drawing handle to drag
    const handleHit = this.hitTestHandles(wrapper, coord.x, coord.y);
    if (handleHit) {
      this.dragHandle = handleHit;
      this.selectedDrawingId = handleHit.drawing.id;
      this.updateFloatingToolbar(wrapper);
      this.renderAllCharts();
      return;
    }

    // 2. Check if selecting an existing drawing
    const drawingHit = this.hitTestDrawings(wrapper, coord.x, coord.y);
    if (drawingHit) {
      this.selectedDrawingId = drawingHit.id;
      this.dragHandle = { drawing: drawingHit, pointIndex: 0, isTranslating: true, startCoord: coord };
      this.updateFloatingToolbar(wrapper);
      this.renderAllCharts();
      return;
    }

    // 3. If in cursor mode, clicking empty space deselects
    if (this.activeTool === 'cursor') {
      this.selectedDrawingId = null;
      this.hideFloatingToolbar();
      this.hideContextMenu();
      this.renderAllCharts();
      return;
    }

    // 4. Create new drawing
    const newId = `draw_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;

    // Time fallback if coordinateToTime returns null (e.g. right whitespace)
    const validTime = coord.time || (wrapper.candles[wrapper.candles.length - 1]?.time || Math.floor(Date.now() / 1000));

    if (this.activeTool === 'horizontal') {
      // 1-point instant placement
      const hDrawing = {
        id: newId,
        type: 'horizontal',
        symbol: sym,
        color: this.selectedColor,
        lineWidth: this.lineWidth,
        points: [{ time: validTime, price: coord.price }]
      };
      list.push(hDrawing);
      this.selectedDrawingId = newId;
      this.saveToStorage();
      this.broadcastDrawingUpdate();
      this.setTool('cursor', true); // Reset to cursor but keep drawing selected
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
      color: this.selectedColor,
      lineWidth: this.lineWidth,
      points: [
        { time: validTime, price: coord.price },
        { time: validTime, price: coord.price }
      ],
      channelWidthPrice: 0
    };

    list.push(this.currentDrawing);
    this.selectedDrawingId = newId;
    this.renderAllCharts();
  }

  /**
   * Pointer Move Event
   */
  onPointerMove(wrapper, e) {
    if (!this.currentDrawing && !this.dragHandle) return;
    const coord = this.getEventTimeAndPrice(wrapper, e);
    if (!coord || coord.price === null) return;

    const validTime = coord.time || (wrapper.candles[wrapper.candles.length - 1]?.time || Math.floor(Date.now() / 1000));

    if (this.currentDrawing) {
      // Update endpoint of currently forming drawing
      this.currentDrawing.points[1] = { time: validTime, price: coord.price };
      this.renderAllCharts();
    } else if (this.dragHandle) {
      // Dragging an existing point or translating
      const { drawing, pointIndex, isTranslating, startCoord } = this.dragHandle;
      if (isTranslating) {
        const deltaPrice = coord.price - startCoord.price;
        drawing.points.forEach((pt) => {
          pt.price += deltaPrice;
        });
        this.dragHandle.startCoord = coord;
      } else {
        drawing.points[pointIndex] = { time: validTime, price: coord.price };
      }
      this.renderAllCharts();
      this.updateFloatingToolbar(wrapper);
    }
  }

  /**
   * Pointer Up Event
   */
  onPointerUp(wrapper, e) {
    if (this.currentDrawing) {
      const newId = this.currentDrawing.id;
      this.saveToStorage();
      this.broadcastDrawingUpdate();
      this.currentDrawing = null;
      // Switch back to cursor mode, keeping newly created drawing selected!
      this.setTool('cursor', true);
      this.selectedDrawingId = newId;
      this.updateFloatingToolbar(wrapper);
    }

    if (this.dragHandle) {
      this.dragHandle = null;
      this.saveToStorage();
      this.broadcastDrawingUpdate();
      this.updateFloatingToolbar(wrapper);
    }

    this.renderAllCharts();
  }

  /**
   * Render all drawings on a specific chart instance
   */
  renderChartDrawings(wrapper) {
    const canvas = document.getElementById(`drawing-canvas-${wrapper.id}`);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();

    // Bulletproof clear of entire physical canvas bitmap
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    if (!this.isVisible) return;

    const sym = wrapper.config.symbol.toUpperCase().replace('/', '');
    const list = this.getDrawingsForSymbol(sym);
    if (!list || list.length === 0) return;

    list.forEach((drawing) => {
      this.drawShape(ctx, wrapper, drawing, drawing.id === this.selectedDrawingId, rect);
    });
  }

  /**
   * Draw individual shape
   */
  drawShape(ctx, wrapper, d, isSelected, canvasRect) {
    const timeScale = wrapper.chart.timeScale();
    const series = wrapper.mainSeries;
    const rect = canvasRect || (document.getElementById(`drawing-canvas-${wrapper.id}`)?.getBoundingClientRect() || { width: 500, height: 300 });

    // Convert canonical time/price to canvas pixels
    const p1 = d.points[0];
    const x1 = timeScale.timeToCoordinate(p1.time);
    const y1 = series.priceToCoordinate(p1.price);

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

          // Price label tag
          const priceText = `$${d.points[0].price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
          ctx.font = 'bold 10px monospace';
          const textWidth = ctx.measureText(priceText).width;
          ctx.fillStyle = d.color;
          ctx.fillRect(rect.width - textWidth - 14, y1 - 9, textWidth + 10, 18);
          ctx.fillStyle = '#000000';
          ctx.fillText(priceText, rect.width - textWidth - 9, y1 + 3);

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
        const x2 = timeScale.timeToCoordinate(p2.time);
        const y2 = series.priceToCoordinate(p2.price);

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
        const x2 = timeScale.timeToCoordinate(p2.time);
        const y2 = series.priceToCoordinate(p2.price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const rx = Math.min(x1, x2);
          const ry = Math.min(y1, y2);
          const rw = Math.abs(x2 - x1);
          const rh = Math.abs(y2 - y1);

          // Transparent background fill
          ctx.fillStyle = this.hexToRgba(d.color, 0.15);
          ctx.fillRect(rx, ry, rw, rh);

          // Border
          if (isSelected) {
            ctx.lineWidth = (d.lineWidth || 2) + 1;
            ctx.shadowColor = d.color || '#00E5FF';
            ctx.shadowBlur = 6;
          }
          ctx.strokeRect(rx, ry, rw, rh);
          ctx.shadowBlur = 0;

          if (isSelected) {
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
        const x2 = timeScale.timeToCoordinate(p2.time);
        const y2 = series.priceToCoordinate(p2.price);

        if (y1 !== null && y2 !== null) {
          const levels = [
            { ratio: 0.0, color: 'rgba(120, 123, 134, 0.6)' },
            { ratio: 0.236, color: 'rgba(242, 54, 69, 0.6)' },
            { ratio: 0.382, color: 'rgba(255, 152, 0, 0.6)' },
            { ratio: 0.5, color: 'rgba(76, 175, 80, 0.7)' },
            { ratio: 0.618, color: 'rgba(0, 229, 255, 0.8)' }, // Golden pocket
            { ratio: 0.786, color: 'rgba(156, 39, 176, 0.6)' },
            { ratio: 1.0, color: 'rgba(120, 123, 134, 0.6)' }
          ];

          const startX = Math.min(x1 || 0, x2 || rect.width);
          const endX = Math.max(x1 || 0, x2 || rect.width) + 150;
          const priceDiff = p2.price - p1.price;

          levels.forEach((lvl) => {
            const lvlPrice = p1.price + priceDiff * lvl.ratio;
            const lvlY = series.priceToCoordinate(lvlPrice);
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
              ctx.fillText(`${lvl.ratio} ($${lvlPrice.toFixed(2)})`, endX - 110, lvlY - 3);
            }
          });

          // Connect diagonal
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
        const x2 = timeScale.timeToCoordinate(p2.time);
        const y2 = series.priceToCoordinate(p2.price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const deltaPrice = p2.price - p1.price;
          const pctChange = ((deltaPrice / p1.price) * 100).toFixed(2);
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

          // Info badge in center
          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2;
          const text = `${isUp ? '+' : ''}${pctChange}% ($${deltaPrice.toFixed(2)})`;

          ctx.font = 'bold 11px sans-serif';
          const tW = ctx.measureText(text).width;
          ctx.fillStyle = strokeColor;
          ctx.fillRect(midX - (tW / 2) - 6, midY - 11, tW + 12, 20);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(text, midX - (tW / 2), midY + 3);

          if (isSelected) {
            this.drawHandle(ctx, x1, y1);
            this.drawHandle(ctx, x2, y2);
          }
        }
        break;
      }

      case 'channel': {
        const p2 = d.points[1];
        const x2 = timeScale.timeToCoordinate(p2.time);
        const y2 = series.priceToCoordinate(p2.price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          // Parallel line shifted by default offset
          const offsetY = -40;
          ctx.beginPath();
          ctx.moveTo(x1, y1 + offsetY);
          ctx.lineTo(x2, y2 + offsetY);
          ctx.stroke();

          // Shaded band
          ctx.fillStyle = this.hexToRgba(d.color, 0.1);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.lineTo(x2, y2 + offsetY);
          ctx.lineTo(x1, y1 + offsetY);
          ctx.closePath();
          ctx.fill();

          if (isSelected) {
            this.drawHandle(ctx, x1, y1);
            this.drawHandle(ctx, x2, y2);
            this.drawHandle(ctx, x1, y1 + offsetY);
            this.drawHandle(ctx, x2, y2 + offsetY);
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

  hitTestHandles(wrapper, mx, my) {
    const sym = wrapper.config.symbol.toUpperCase().replace('/', '');
    const list = this.getDrawingsForSymbol(sym);
    const timeScale = wrapper.chart.timeScale();
    const series = wrapper.mainSeries;
    const canvas = document.getElementById(`drawing-canvas-${wrapper.id}`);
    const rect = canvas ? canvas.getBoundingClientRect() : { width: 500 };

    for (const d of list) {
      if (d.id !== this.selectedDrawingId) continue;

      if (d.type === 'horizontal') {
        const y = series.priceToCoordinate(d.points[0].price);
        if (y !== null) {
          const midX = rect.width / 2;
          if (Math.hypot(mx - midX, my - y) <= 12 || Math.hypot(mx - 40, my - y) <= 12 || Math.hypot(mx - (rect.width - 60), my - y) <= 12) {
            return { drawing: d, pointIndex: 0 };
          }
        }
      } else {
        for (let i = 0; i < d.points.length; i++) {
          const pt = d.points[i];
          const x = timeScale.timeToCoordinate(pt.time);
          const y = series.priceToCoordinate(pt.price);
          if (x !== null && y !== null) {
            const dist = Math.hypot(mx - x, my - y);
            if (dist <= 12) {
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

    const timeScale = wrapper.chart.timeScale();
    const series = wrapper.mainSeries;
    const threshold = 10;

    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i];

      if (d.type === 'horizontal') {
        const y = series.priceToCoordinate(d.points[0].price);
        if (y !== null && Math.abs(my - y) <= threshold) {
          return d;
        }
      } else if (d.type === 'trendline' && d.points.length >= 2) {
        const x1 = timeScale.timeToCoordinate(d.points[0].time);
        const y1 = series.priceToCoordinate(d.points[0].price);
        const x2 = timeScale.timeToCoordinate(d.points[1].time);
        const y2 = series.priceToCoordinate(d.points[1].price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const dist = this.distToSegment({ x: mx, y: my }, { x: x1, y: y1 }, { x: x2, y: y2 });
          if (dist <= threshold) return d;
        }
      } else if (d.type === 'rectangle' && d.points.length >= 2) {
        const x1 = timeScale.timeToCoordinate(d.points[0].time);
        const y1 = series.priceToCoordinate(d.points[0].price);
        const x2 = timeScale.timeToCoordinate(d.points[1].time);
        const y2 = series.priceToCoordinate(d.points[1].price);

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
        const x1 = timeScale.timeToCoordinate(p1.time);
        const y1 = series.priceToCoordinate(p1.price);
        const x2 = timeScale.timeToCoordinate(p2.time);
        const y2 = series.priceToCoordinate(p2.price);

        if (y1 !== null && y2 !== null) {
          const startX = Math.min(x1 || 0, x2 || 1000) - 10;
          const endX = Math.max(x1 || 0, x2 || 1000) + 160;
          if (mx >= startX && mx <= endX) {
            const ratios = [0.0, 0.236, 0.382, 0.5, 0.618, 0.786, 1.0];
            const priceDiff = p2.price - p1.price;
            for (const r of ratios) {
              const lvlPrice = p1.price + priceDiff * r;
              const lvlY = series.priceToCoordinate(lvlPrice);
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
        const x1 = timeScale.timeToCoordinate(d.points[0].time);
        const y1 = series.priceToCoordinate(d.points[0].price);
        const x2 = timeScale.timeToCoordinate(d.points[1].time);
        const y2 = series.priceToCoordinate(d.points[1].price);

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
        const x1 = timeScale.timeToCoordinate(d.points[0].time);
        const y1 = series.priceToCoordinate(d.points[0].price);
        const x2 = timeScale.timeToCoordinate(d.points[1].time);
        const y2 = series.priceToCoordinate(d.points[1].price);

        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const dist1 = this.distToSegment({ x: mx, y: my }, { x: x1, y: y1 }, { x: x2, y: y2 });
          const dist2 = this.distToSegment({ x: mx, y: my }, { x: x1, y: y1 - 40 }, { x: x2, y: y2 - 40 });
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
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map((x) => x + x).join('');
    const num = parseInt(c, 16);
    return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
  }

  renderAllCharts() {
    if (!window.chartManager) return;
    window.chartManager.charts.forEach((wrapper) => {
      this.renderChartDrawings(wrapper);
    });
  }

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

  initGlobalListeners() {
    // Global hotkeys for delete
    window.addEventListener('keydown', (e) => {
      const isInput = ['input', 'textarea', 'select'].includes(document.activeElement?.tagName?.toLowerCase());
      if (isInput) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (this.selectedDrawingId) {
          e.preventDefault();
          this.deleteSelected();
        }
      } else if (e.key === 'Escape') {
        if (this.selectedDrawingId) {
          this.selectedDrawingId = null;
          this.hideFloatingToolbar();
          this.hideContextMenu();
          this.renderAllCharts();
        }
        if (this.activeTool !== 'cursor') {
          this.setTool('cursor');
        }
      }
    });

    // Close context menu on outside mousedown
    window.addEventListener('mousedown', (e) => {
      if (this.contextMenuEl && !this.contextMenuEl.contains(e.target)) {
        this.hideContextMenu();
      }
    });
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
      <button class="dft-btn dft-width-btn" id="dft-width-btn" title="სისქე (1px-4px)">
        <span id="dft-width-text">2px</span>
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
      this.updateFloatingToolbar();
    });

    el.querySelector('#dft-width-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.selectedDrawingId) return;
      const d = this.findDrawingById(this.selectedDrawingId);
      if (!d) return;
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
    const series = targetWrapper.mainSeries;
    const timeScale = targetWrapper.chart.timeScale();

    let posX = containerRect.left + containerRect.width / 2 - 100;
    let posY = containerRect.top + 16;

    if (d.points && d.points.length > 0) {
      const p1 = d.points[0];
      const cy = series?.priceToCoordinate(p1.price);
      const cx = timeScale?.timeToCoordinate(p1.time);
      if (cx !== null && !isNaN(cx) && cx > 0 && cx < containerRect.width) {
        posX = containerRect.left + cx - 80;
      }
      if (cy !== null && !isNaN(cy) && cy > 40 && cy < containerRect.height) {
        posY = containerRect.top + cy - 42;
      }
    }

    posX = Math.max(containerRect.left + 8, Math.min(posX, containerRect.right - 220));
    posY = Math.max(containerRect.top + 8, Math.min(posY, containerRect.bottom - 45));

    el.style.left = `${Math.round(posX)}px`;
    el.style.top = `${Math.round(posY)}px`;
    el.style.display = 'flex';
  }

  hideFloatingToolbar() {
    if (this.floatingToolbarEl) {
      this.floatingToolbarEl.style.display = 'none';
    }
  }

  showContextMenu(wrapper, drawing, clientX, clientY) {
    this.hideContextMenu();

    const menu = document.createElement('div');
    menu.className = 'drawing-context-menu';
    menu.innerHTML = `
      <div class="drawing-context-menu-item danger" id="dc-delete">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
        <span>ნახაზის წაშლა (Delete)</span>
      </div>
      <div class="drawing-context-menu-item" id="dc-color">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24"/><path d="m14.83 9.17 4.24-4.24"/><path d="m14.83 14.83 4.24 4.24"/><path d="m9.17 14.83-4.24 4.24"/></svg>
        <span>ფერის შეცვლა</span>
      </div>
      <div class="drawing-context-menu-item" id="dc-clear-symbol">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h18v18H3z"/><path d="m9 9 6 6"/><path d="m15 9-6 6"/></svg>
        <span>ამ ჩარტის გასუფთავება</span>
      </div>
    `;

    document.body.appendChild(menu);
    this.contextMenuEl = menu;

    const menuWidth = 180;
    const menuHeight = 110;
    let x = clientX;
    let y = clientY;
    if (x + menuWidth > window.innerWidth) x = window.innerWidth - menuWidth - 10;
    if (y + menuHeight > window.innerHeight) y = window.innerHeight - menuHeight - 10;

    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;

    menu.querySelector('#dc-delete').addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedDrawingId = drawing.id;
      this.deleteSelected();
      this.hideContextMenu();
    });

    menu.querySelector('#dc-color').addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedDrawingId = drawing.id;
      const curIdx = this.palette.indexOf(drawing.color);
      const nextColor = this.palette[(curIdx + 1) % this.palette.length];
      this.setColor(nextColor);
      this.hideContextMenu();
    });

    menu.querySelector('#dc-clear-symbol').addEventListener('click', (e) => {
      e.stopPropagation();
      this.clearDrawingsForSymbol(drawing.symbol);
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
