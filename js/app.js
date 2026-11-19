/**
 * Main Application Controller (16x16 Multi-Chart Pro Terminal).
 * Ties together UI, Hotkeys, Modals, Pine Script Editor, Watchlist, and PWA.
 */
class AppController {
  constructor() {
    this.currentWorkspace = null;
    this.allWorkspaces = [];
    this.targetChartForSearch = 0;
    this.targetChartForIndicators = 0;
    this.isZenMode = false;
    this.watchlistApplyMode = localStorage.getItem('16x16_wl_mode') || localStorage.getItem('mc16_wl_mode') || 'active';
    this.currentThemePreference = localStorage.getItem('16x16_theme_preference') || 'system';
    this.currentCandlePalette = localStorage.getItem('16x16_candle_palette') || 'classic';
  }

  async init() {
    console.log('[App] Initializing 16x16 Multi-Chart Terminal...');

    // 1. Register PWA Service Worker (cache lifecycle managed in sw.js)
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js?v=38').then((reg) => {
        console.log('[PWA] Service Worker registered with scope:', reg.scope);
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('[PWA] New version ready, activating...');
                newWorker.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          }
        });
      }).catch((err) => {
        console.warn('[PWA] Service Worker registration failed:', err);
      });

      let isRefreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!isRefreshing) {
          isRefreshing = true;
          window.location.reload();
        }
      });
    }

    // 2. Initialize Top Controls & Events immediately
    this.setupNavbarEvents();
    this.setupHotkeys();
    this.setupModals();
    this.setupWatchlist();
    this.setupConfluenceRadar();
    this.setupDualScreen();
    this.setupDrawingToolbar();
    this.initThemeSystem();

    // 3. Load Workspaces & Charts
    await this.loadWorkspaces();

    // 4. Request Notifications
    window.alertsManager.requestPermission();

    // 5. Apply Initial Dual Screen Mode (if secondary or solo window)
    if (window.dualScreenManager) {
      window.dualScreenManager.applyInitialScreenMode();
    }

    console.log('[App] Multi-Chart Terminal Ready.');
  }

  async loadWorkspaces() {
    const saved = await window.storageManager.getAll('workspaces');
    const defaultWorkspaces = window.storageManager.getDefaultWorkspaces();

    if (!saved || saved.length === 0) {
      this.allWorkspaces = defaultWorkspaces;
      for (const ws of defaultWorkspaces) {
        await window.storageManager.set('workspaces', ws.id, ws);
      }
    } else {
      this.allWorkspaces = saved;
    }

    // Automatic Migration: Upgrade built-in workspaces & replace old coins
    const deprecatedCoins = {
      'AVAXUSDT': { sym: 'PAXGUSDT', ex: 'binance' },
      'PEPEUSDT': { sym: 'VVVUSDT', ex: 'bybit' },
      'WIFUSDT': { sym: 'DIEMUSDT', ex: 'dex' },
      'APTUSDT': { sym: 'ATOMUSDT', ex: 'binance' },
      'INJUSDT': { sym: 'NIGHTUSDT', ex: 'binance' }
    };

    let needsSave = false;

    // Ensure built-in workspaces always have pristine default definitions
    defaultWorkspaces.forEach((defWs) => {
      const idx = this.allWorkspaces.findIndex((w) => w.id === defWs.id);
      if (idx === -1) {
        this.allWorkspaces.push(JSON.parse(JSON.stringify(defWs)));
        needsSave = true;
      } else {
        const schemaVer = localStorage.getItem('16x16_preset_schema_v');
        if (schemaVer !== '32') {
          const existing = this.allWorkspaces[idx];
          let shouldReset = false;

          if (defWs.id === 'top-16-crypto') {
            const distinct = new Set(existing.charts?.map((c) => c.symbol));
            const hasOld = existing.charts && existing.charts.some((c) => deprecatedCoins[c.symbol]);
            const wrongIntervals = existing.charts && existing.charts.some((c) => c.interval !== '15m');
            if (distinct.size < 14 || hasOld || wrongIntervals) {
              shouldReset = true;
            }
          } else if (defWs.id === 'btc-big-tf') {
            const nonBtc = existing.charts?.some((c) => c.symbol !== 'BTCUSDT');
            const missingGaussian = existing.charts?.some((c) => !c.indicators?.some((ind) => ind.id === 'gaussian' && ind.enabled));
            const wrongLayout = existing.layout !== '2x4';
            if (wrongLayout) {
              existing.layout = '2x4';
              needsSave = true;
            }
            if (nonBtc || missingGaussian) shouldReset = true;
          } else if (defWs.id === 'btc-macro-longest') {
            const nonGate = existing.charts?.some((c) => c.symbol !== 'BTC_USDT' || c.exchange !== 'gateio');
            if (nonGate || existing.layout !== '2x4') shouldReset = true;
          } else if (defWs.id === 'btc-bitstamp-macro') {
            const nonBitstamp = existing.charts?.some((c) => c.symbol !== 'BTCUSD' || c.exchange !== 'bitstamp');
            if (nonBitstamp || existing.layout !== '2x4') shouldReset = true;
          } else if (defWs.id === 'btc-16-tf' || defWs.id === 'btc-swing-confluence') {
            const nonBtc = existing.charts?.some((c) => c.symbol !== 'BTCUSDT');
            const missingGaussian = existing.charts?.some((c) => !c.indicators?.some((ind) => ind.id === 'gaussian' && ind.enabled));
            if (nonBtc || missingGaussian) shouldReset = true;
          } else if (defWs.id === 'scalper-2x2') {
            if (!existing.charts || existing.charts.length < 4) shouldReset = true;
          } else if (defWs.id === 'xlm-16-tf') {
            const nonXlm = existing.charts?.some((c) => c.symbol !== 'XLMUSDT');
            if (nonXlm || !existing.charts || existing.charts.length < 16) shouldReset = true;
          } else if (defWs.id === 'zec-16-tf') {
            const nonZec = existing.charts?.some((c) => c.symbol !== 'ZECUSDT');
            if (nonZec || !existing.charts || existing.charts.length < 16) shouldReset = true;
          } else if (defWs.id === 'ltc-16-tf') {
            const nonLtc = existing.charts?.some((c) => c.symbol !== 'LTCUSDT');
            if (nonLtc || !existing.charts || existing.charts.length < 16) shouldReset = true;
          }

          if (shouldReset) {
            console.log(`[Workspaces] Restoring built-in workspace "${defWs.name}" to factory configuration...`);
            this.allWorkspaces[idx] = JSON.parse(JSON.stringify(defWs));
            if (defWs.id === 'top-16-crypto') {
              this.recoveredTop16 = true;
            }
            needsSave = true;
          }
        }
      }
    });

    localStorage.setItem('16x16_preset_schema_v', '32');

    // Also migrate any custom or other workspaces that still reference old coins
    this.allWorkspaces.forEach((ws) => {
      if (ws.charts) {
        ws.charts.forEach((c) => {
          if (deprecatedCoins[c.symbol]) {
            const repl = deprecatedCoins[c.symbol];
            console.log(`[Workspaces] Migrating ${c.symbol} -> ${repl.sym} in workspace ${ws.id}`);
            c.symbol = repl.sym;
            c.exchange = repl.ex;
            needsSave = true;
          }
        });
      }
    });

    if (needsSave) {
      for (const ws of this.allWorkspaces) {
        await window.storageManager.set('workspaces', ws.id, ws);
      }
    }

    // Default workspace: respect user preference, fallback to btc-big-tf (BTC Big timeframes)
    let lastActiveId = localStorage.getItem('16x16_active_workspace_id');
    // If previously saved to legacy top-16-crypto, automatically transition to btc-big-tf
    if (lastActiveId === 'top-16-crypto') {
      lastActiveId = 'btc-big-tf';
      localStorage.setItem('16x16_active_workspace_id', 'btc-big-tf');
    }
    this.currentWorkspace = (lastActiveId && this.allWorkspaces.find((w) => w.id === lastActiveId))
      || this.allWorkspaces.find((w) => w.id === 'btc-big-tf')
      || this.allWorkspaces.find((w) => w.id === 'btc-16-tf')
      || this.allWorkspaces[0];

    // Check for saved active session on startup to restore working state seamlessly
    let startupConfig = this.currentWorkspace;
    try {
      const rawSession = localStorage.getItem('16x16_active_session');
      if (rawSession) {
        const session = JSON.parse(rawSession);
        const isCorruptedTop16Session = session && session.activeWorkspaceId === 'top-16-crypto' && new Set(session.charts?.map((c) => c.symbol)).size < 14;
        const isLegacyTop16Session = session && session.activeWorkspaceId === 'top-16-crypto';
        if (isCorruptedTop16Session || isLegacyTop16Session || this.recoveredTop16) {
          localStorage.removeItem('16x16_active_session');
          startupConfig = this.currentWorkspace;
        } else if (session && session.activeWorkspaceId === this.currentWorkspace.id && Array.isArray(session.charts) && session.charts.length > 0) {
          const isDesktopViewport = window.innerWidth > 768 && !(window.innerHeight <= 520 && window.innerWidth <= 950);
          if (session.layout === '1x1' && isDesktopViewport) {
            session.layout = '2x4';
          }
          if (session.activeWorkspaceId === 'btc-big-tf' && session.layout === '4x4') {
            session.layout = '2x4';
            try {
              localStorage.setItem('16x16_active_session', JSON.stringify(session));
            } catch (e) {}
          }
          startupConfig = session;
        }
      }
    } catch (e) {
      console.warn('[Session] Could not read active session:', e);
    }

    this.renderWorkspaceSelect();
    await window.chartManager.initLayout(startupConfig);

    // mobile.js runs on the same DOMContentLoaded event, but chartManager is still
    // empty at that moment, so the restored desktop layout would win. Re-apply the
    // mobile layout after the grid really exists.
    if (window.mobileManager && typeof window.mobileManager.checkMobile === 'function') {
      if (window.mobileManager.checkMobile()) {
        window.mobileManager.enableMobileMode();
      }
    }

    // Synchronize grid layout navbar buttons with active layout
    document.querySelectorAll('.btn-grid-layout').forEach((b) => {
      b.classList.toggle('active', b.dataset.layout === window.chartManager.activeLayout);
    });

    if (this.recoveredBtcAll) {
      setTimeout(() => {
        this.showToast('აღდგენა', '«BTC ALL Timeframes»-ის მაღალი ტაიმფრეიმები (1D, 3D, 5D, 1W...) წარმატებით აღდგა! ✅', 'success');
      }, 900);
    }

    if (this.recoveredTop16) {
      setTimeout(() => {
        this.showToast('აღდგენა', '«Top 16 Altcoins»-ის 16 განსხვავებული მონეტა წარმატებით აღდგა! ✅', 'success');
      }, 1200);
    }
  }

  renderWorkspaceSelect() {
    const select = document.getElementById('select-workspace');
    if (!select) return;

    select.innerHTML = '';
    this.allWorkspaces.forEach((ws) => {
      const opt = document.createElement('option');
      opt.value = ws.id;
      opt.textContent = ws.name;
      if (this.currentWorkspace && ws.id === this.currentWorkspace.id) opt.selected = true;
      select.appendChild(opt);
    });

    // Quick direct management action at the end of the dropdown
    const optDivider = document.createElement('option');
    optDivider.disabled = true;
    optDivider.textContent = '──────────';
    select.appendChild(optDivider);

    const optManage = document.createElement('option');
    optManage.value = '__MANAGE__';
    optManage.textContent = '⚙️ სივრცეების მართვა / წაშლა...';
    select.appendChild(optManage);
  }

  async switchWorkspace(selectedId) {
    const target = this.allWorkspaces.find((w) => w.id === selectedId);
    if (!target) return false;

    // Persist what is actually on screen before leaving. Switching used to rebuild
    // the grid from the last explicit save, so edits made in a workspace silently
    // disappeared the moment you navigated away and back.
    if (this.currentWorkspace && this.currentWorkspace.id !== target.id && window.chartManager && window.chartManager.charts.size > 0) {
      await this.overwriteWorkspace(this.currentWorkspace.id, false, true);
    }

    this.currentWorkspace = target;
    localStorage.setItem('16x16_active_workspace_id', target.id);
    await window.chartManager.initLayout(this.currentWorkspace);
    this.saveActiveSession();
    this.renderWorkspaceSelect();
    document.querySelectorAll('.btn-grid-layout').forEach((b) => {
      b.classList.toggle('active', b.dataset.layout === this.currentWorkspace.layout);
    });
    return true;
  }

  setupNavbarEvents() {
    // Grid layout switcher
    document.querySelectorAll('.btn-grid-layout').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const layout = btn.dataset.layout;
        document.querySelectorAll('.btn-grid-layout').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        window.chartManager.setLayout(layout);
        this.saveCurrentState();
      });
    });

    // Workspace change
    const wsSelect = document.getElementById('select-workspace');
    if (wsSelect) {
      wsSelect.addEventListener('change', async (e) => {
        const selectedId = e.target.value;
        if (selectedId === '__MANAGE__') {
          this.renderWorkspaceSelect();
          this.openWorkspaceModal();
          return;
        }
        const ok = await this.switchWorkspace(selectedId);
        if (ok) {
          this.showToast('სივრცე ჩაიტვირთა', `გააქტიურდა: "${this.currentWorkspace.name}"`, 'info');
        }
      });
    }

    // Save Workspace button (handles update vs save as new)
    const btnSaveWs = document.getElementById('btn-save-workspace');
    if (btnSaveWs) {
      btnSaveWs.addEventListener('click', () => this.handleSaveWorkspaceButtonClick());
    }

    // Manage Workspaces button
    const btnManageWs = document.getElementById('btn-manage-workspaces');
    if (btnManageWs) {
      btnManageWs.addEventListener('click', () => this.openWorkspaceModal());
    }

    // Crosshair Sync toggle
    const chkSync = document.getElementById('chk-crosshair-sync');
    if (chkSync) {
      chkSync.checked = window.chartManager.crosshairSync;
      chkSync.addEventListener('change', (e) => {
        window.chartManager.crosshairSync = e.target.checked;
        this.showToast('Crosshair Sync', e.target.checked ? 'კურსორის სინქრონიზაცია ჩართულია' : 'გამორთულია', 'info');
      });
    }

    // Clean Mode toggle (hide all indicators)
    const btnClean = document.getElementById('btn-clean-mode');
    if (btnClean) {
      btnClean.addEventListener('click', () => {
        const isHidden = window.chartManager.toggleCleanMode();
        btnClean.classList.toggle('active', isHidden);
        this.showToast('Clean Mode', isHidden ? 'ინდიკატორები დამალულია (სუფთა ჩარტი)' : 'ინდიკატორები გამოჩნდა', 'info');
      });
    }

    // Zen Mode / Fullscreen
    const btnZen = document.getElementById('btn-zen-mode');
    if (btnZen) {
      btnZen.addEventListener('click', () => this.toggleZenMode());
    }

    // Watchlist Sidebar toggle
    const btnWatchlist = document.getElementById('btn-toggle-watchlist');
    if (btnWatchlist) {
      btnWatchlist.addEventListener('click', () => {
        const sidebar = document.getElementById('watchlist-sidebar');
        if (sidebar) {
          sidebar.classList.toggle('open');
          window.chartManager.reflowAllCharts();
        }
      });
    }

    // Global Timeframe Quickbar
    document.querySelectorAll('.btn-global-tf[data-tf]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tf = btn.dataset.tf;
        const wasActive = btn.classList.contains('active');

        // Close extra timeframe menu if open
        const menuTf = document.getElementById('global-tf-menu');
        if (menuTf) menuTf.classList.remove('open');

        if (wasActive) {
          // Deselect / Toggle off -> Restore previous MTF intervals!
          btn.classList.remove('active');
          await window.chartManager.restoreMultiTimeframeIntervals();
          if (window.dualScreenManager) window.dualScreenManager.broadcastRestoreMtf();
          this.showToast('ტაიმფრეიმი', 'მოიხსნა: აღდგა მრავალ-ტაიმფრეიმიანი (MTF) განაწილება', 'info');
        } else {
          // Select this timeframe for all
          document.querySelectorAll('.btn-global-tf').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          await window.chartManager.setGlobalInterval(tf);
          if (window.dualScreenManager) window.dualScreenManager.broadcastGlobalTimeframe(tf);
          this.showToast('ტაიმფრეიმი', `ყველა ჩარტი: ${tf} (განმეორებით დაჭერა მოხსნის)`, 'info');
        }
      });
    });

    // MTF Reset Button & Label Click
    const btnMtf = document.getElementById('btn-global-mtf');
    if (btnMtf) {
      btnMtf.addEventListener('click', async () => {
        const menuTf = document.getElementById('global-tf-menu');
        if (menuTf) menuTf.classList.remove('open');
        document.querySelectorAll('.btn-global-tf').forEach((b) => b.classList.remove('active'));
        await window.chartManager.restoreMultiTimeframeIntervals();
        if (window.dualScreenManager) window.dualScreenManager.broadcastRestoreMtf();
        this.showToast('ტაიმფრეიმი', 'აღდგა მრავალ-ტაიმფრეიმიანი (MTF) განაწილება', 'success');
      });
    }

    const lblTf = document.getElementById('lbl-global-tf');
    if (lblTf) {
      lblTf.addEventListener('click', async () => {
        const menuTf = document.getElementById('global-tf-menu');
        if (menuTf) menuTf.classList.remove('open');
        document.querySelectorAll('.btn-global-tf').forEach((b) => b.classList.remove('active'));
        await window.chartManager.restoreMultiTimeframeIntervals();
        if (window.dualScreenManager) window.dualScreenManager.broadcastRestoreMtf();
        this.showToast('ტაიმფრეიმი', 'აღდგა მრავალ-ტაიმფრეიმიანი (MTF) განაწილება', 'success');
      });
    }

    // Dropdown for extra global timeframes
    const btnTfMore = document.getElementById('btn-global-tf-more');
    const menuTf = document.getElementById('global-tf-menu');
    if (btnTfMore && menuTf) {
      btnTfMore.addEventListener('click', (e) => {
        e.stopPropagation();
        menuTf.classList.toggle('open');
      });

      document.addEventListener('click', (e) => {
        if (menuTf.classList.contains('open') && !menuTf.contains(e.target) && e.target !== btnTfMore && !btnTfMore.contains(e.target)) {
          menuTf.classList.remove('open');
        }
      });
    }

    // Quick Theme Switcher Button (1-Click)
    const btnQuickTheme = document.getElementById('btn-quick-theme');
    if (btnQuickTheme) {
      btnQuickTheme.addEventListener('click', () => {
        this.cycleTheme();
      });
    }

    // Sandwich / Settings Dropdown Menu
    const btnSandwich = document.getElementById('btn-app-sandwich');
    const menuSandwich = document.getElementById('sandwich-menu');
    if (btnSandwich && menuSandwich) {
      btnSandwich.addEventListener('click', (e) => {
        e.stopPropagation();
        menuSandwich.classList.toggle('open');
        if (menuSandwich.classList.contains('open')) {
          menuSandwich.style.right = '0px';
          const rect = menuSandwich.getBoundingClientRect();
          if (rect.right > window.innerWidth - 10) {
            const overflow = rect.right - (window.innerWidth - 10);
            menuSandwich.style.right = `${overflow}px`;
          }
        }
      });
    }

    // Sandwich theme options
    document.querySelectorAll('.theme-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        const theme = btn.dataset.theme;
        this.applyTheme(theme, true);
        if (menuSandwich) menuSandwich.classList.remove('open');
      });
    });

    // Sandwich candle palette options
    document.querySelectorAll('.candle-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        const palette = btn.dataset.candlePalette;
        this.applyCandlePalette(palette, true);
        const paletteNames = {
          classic: 'Classic Green / Red',
          neon: 'Neon Cyberpunk',
          colorblind: 'Colorblind Blue / Orange',
          monochrome: 'Monochrome White / Slate'
        };
        this.showToast('სანთლების პალიტრა', `გააქტიურდა: ${paletteNames[palette] || palette}`, 'success');
        if (menuSandwich) menuSandwich.classList.remove('open');
      });
    });

    // Close sandwich menu when any item is chosen
    if (menuSandwich) {
      menuSandwich.querySelectorAll('.sandwich-item').forEach((item) => {
        item.addEventListener('click', () => {
          menuSandwich.classList.remove('open');
        });
      });
    }

    // Close open menus when clicking outside
    document.addEventListener('click', (e) => {
      if (menuSandwich && !menuSandwich.contains(e.target) && !btnSandwich.contains(e.target)) {
        menuSandwich.classList.remove('open');
      }
      if (menuTf && !menuTf.contains(e.target) && !btnTfMore.contains(e.target)) {
        menuTf.classList.remove('open');
      }
    });

    // Reset All Time Scales Right Offsets (Uniform Standard)
    const btnResetOffsets = document.getElementById('btn-reset-offsets');
    if (btnResetOffsets) {
      btnResetOffsets.addEventListener('click', () => {
        window.chartManager.resetAllTimeScales(12);
        this.showToast('ჩარტის პოზიცია', 'ყველა ჩარტის მარჯვენა კიდე გასწორდა სტანდარტულ პოზიციაზე (12 სანთლის დაშორება)', 'success');
        if (menuSandwich) menuSandwich.classList.remove('open');
      });
    }

    // Native theme selector fallback
    const themeSelect = document.getElementById('select-theme');
    if (themeSelect) {
      themeSelect.addEventListener('change', (e) => {
        const theme = e.target.value;
        this.applyTheme(theme, true);
      });
    }

    // JSON Export & Import
    const btnExport = document.getElementById('btn-export-config');
    if (btnExport) {
      btnExport.addEventListener('click', () => this.exportConfigJSON());
    }
    const fileImport = document.getElementById('input-import-config');
    if (fileImport) {
      fileImport.addEventListener('change', (e) => this.importConfigJSON(e));
    }

    // Pine Script Editor button
    const btnPine = document.getElementById('btn-open-pine');
    if (btnPine) {
      btnPine.addEventListener('click', () => this.openPineModal());
    }
  }

  setupDualScreen() {
    const btnDs = document.getElementById('btn-dual-screen');
    if (btnDs) {
      btnDs.addEventListener('click', () => {
        if (window.dualScreenManager) window.dualScreenManager.openModal();
      });
    }

    const btnOpen88 = document.getElementById('btn-ds-open-88');
    if (btnOpen88) {
      btnOpen88.addEventListener('click', () => {
        if (window.dualScreenManager) window.dualScreenManager.openDualScreen('split_8_8');
      });
    }

    const btnOpen16 = document.getElementById('btn-ds-open-16');
    if (btnOpen16) {
      btnOpen16.addEventListener('click', () => {
        if (window.dualScreenManager) window.dualScreenManager.openDualScreen('independent');
      });
    }

    const btnDisable = document.getElementById('btn-ds-disable');
    if (btnDisable) {
      btnDisable.addEventListener('click', () => {
        if (window.dualScreenManager) window.dualScreenManager.disableDualScreen();
      });
    }

    const btnOrient2x4 = document.getElementById('btn-ds-orient-2x4');
    if (btnOrient2x4) {
      btnOrient2x4.addEventListener('click', () => {
        if (window.dualScreenManager) window.dualScreenManager.setOrientation('2x4');
      });
    }

    const btnOrient4x2 = document.getElementById('btn-ds-orient-4x2');
    if (btnOrient4x2) {
      btnOrient4x2.addEventListener('click', () => {
        if (window.dualScreenManager) window.dualScreenManager.setOrientation('4x2');
      });
    }
  }

  setupDrawingToolbar() {
    // Tool selection buttons
    document.querySelectorAll('.btn-draw-tool').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tool = btn.dataset.tool;
        if (window.drawingEngine) {
          window.drawingEngine.setTool(tool);
        }
      });
    });

    // Color swatches
    document.querySelectorAll('.color-swatch').forEach((swatch) => {
      swatch.addEventListener('click', () => {
        const color = swatch.dataset.color;
        if (window.drawingEngine) {
          window.drawingEngine.setColor(color);
        }
      });
    });

    // MTF Sync toggle
    const btnSync = document.getElementById('btn-draw-sync');
    if (btnSync) {
      btnSync.addEventListener('click', () => {
        if (window.drawingEngine) {
          window.drawingEngine.toggleSyncMTF();
        }
      });
    }

    // Hide / Show drawings
    const btnVis = document.getElementById('btn-draw-visibility');
    if (btnVis) {
      btnVis.addEventListener('click', () => {
        if (window.drawingEngine) {
          window.drawingEngine.toggleVisibility();
        }
      });
    }

    // Clear / Delete drawing
    const btnClear = document.getElementById('btn-draw-clear');
    if (btnClear) {
      btnClear.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!window.drawingEngine) return;

        // If a drawing is currently selected, delete it immediately!
        if (window.drawingEngine.selectedDrawingId) {
          window.drawingEngine.deleteSelected();
          return;
        }

        // Otherwise show clean dropdown options
        this.toggleClearDrawingsMenu(btnClear);
      });

      btnClear.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (window.drawingEngine) {
          window.drawingEngine.clearAllDrawings();
        }
      });
    }
  }

  toggleClearDrawingsMenu(anchorBtn) {
    const existing = document.getElementById('draw-clear-dropdown');
    if (existing) {
      existing.remove();
      return;
    }

    const menu = document.createElement('div');
    menu.id = 'draw-clear-dropdown';
    menu.className = 'draw-clear-menu';

    const activeChart = window.chartManager?.charts.get(window.chartManager.activeChartId);
    const activeSymbol = activeChart ? activeChart.config.symbol : 'აქტიური';

    menu.innerHTML = `
      <div class="draw-clear-menu-header">ნახაზების წაშლა</div>
      <div class="draw-clear-menu-item" id="dc-item-current">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
        <span>${activeSymbol}-ის ნახაზების წაშლა</span>
      </div>
      <div class="draw-clear-menu-item danger" id="dc-item-all">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
        <span>ყველა ნახაზის გასუფთავება (16 ჩარტი)</span>
      </div>
    `;

    document.body.appendChild(menu);

    const rect = anchorBtn.getBoundingClientRect();
    menu.style.position = 'fixed';
    menu.style.left = `${rect.right + 6}px`;
    menu.style.top = `${rect.top}px`;

    menu.querySelector('#dc-item-current').addEventListener('click', () => {
      if (activeChart && window.chartManager) {
        window.chartManager.clearDrawingsForChart(activeChart.id);
      } else if (window.drawingEngine) {
        window.drawingEngine.clearDrawingsForSymbol(activeSymbol);
      }
      menu.remove();
    });

    menu.querySelector('#dc-item-all').addEventListener('click', () => {
      if (window.drawingEngine) {
        window.drawingEngine.clearAllDrawings();
      }
      menu.remove();
    });

    const closeHandler = (e) => {
      if (!menu.contains(e.target) && e.target !== anchorBtn) {
        menu.remove();
        window.removeEventListener('mousedown', closeHandler);
      }
    };
    setTimeout(() => window.addEventListener('mousedown', closeHandler), 10);
  }

  initThemeSystem() {
    // 1. Setup OS color scheme change listener
    if (window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleSystemThemeChange = () => {
        if (this.currentThemePreference === 'system') {
          this.applyTheme('system', false);
        }
      };
      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener('change', handleSystemThemeChange);
      } else if (mediaQuery.addListener) {
        mediaQuery.addListener(handleSystemThemeChange);
      }
    }

    // 2. Apply initial theme preference and candle palette
    this.applyTheme(this.currentThemePreference, false);
    this.applyCandlePalette(this.currentCandlePalette, false);
  }

  applyTheme(theme, broadcast = true) {
    this.currentThemePreference = theme;
    localStorage.setItem('16x16_theme_preference', theme);

    let effectiveTheme = theme;
    let isOsDark = false;
    if (theme === 'system') {
      isOsDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      effectiveTheme = isOsDark ? 'dark' : 'light';
    }

    document.body.classList.remove('theme-dark', 'theme-light', 'theme-oled', 'theme-navy', 'theme-amber');
    document.body.classList.add(`theme-${effectiveTheme}`);
    window.chartManager.setTheme(effectiveTheme);
    const sel = document.getElementById('select-theme');
    if (sel) sel.value = theme;

    const lblQuick = document.getElementById('lbl-current-theme');
    const icoQuick = document.getElementById('ico-current-theme');
    if (lblQuick) {
      if (theme === 'system') {
        lblQuick.textContent = isOsDark ? 'Auto (Dark)' : 'Auto (Light)';
        if (icoQuick) icoQuick.textContent = '💻';
      } else if (theme === 'dark') {
        lblQuick.textContent = 'Dark';
        if (icoQuick) icoQuick.textContent = '🌙';
      } else if (theme === 'oled') {
        lblQuick.textContent = 'OLED';
        if (icoQuick) icoQuick.textContent = '⬛';
      } else if (theme === 'navy') {
        lblQuick.textContent = 'Navy';
        if (icoQuick) icoQuick.textContent = '🌌';
      } else if (theme === 'amber') {
        lblQuick.textContent = 'Amber';
        if (icoQuick) icoQuick.textContent = '⚡';
      } else if (theme === 'light') {
        lblQuick.textContent = 'Light';
        if (icoQuick) icoQuick.textContent = '☀️';
      }
    }

    document.querySelectorAll('.theme-opt').forEach((btn) => {
      if (btn.dataset.theme === theme) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    if (broadcast && window.dualScreenManager) {
      window.dualScreenManager.broadcastTheme(theme);
    }
  }

  cycleTheme() {
    const order = ['system', 'dark', 'oled', 'navy', 'amber', 'light'];
    const current = this.currentThemePreference || 'system';
    const next = order[(order.indexOf(current) + 1) % order.length];
    this.applyTheme(next, true);

    const labels = {
      system: 'SYSTEM AUTO (OS)',
      dark: 'DARK SLATE',
      oled: 'OLED BLACK',
      navy: 'MIDNIGHT NAVY',
      amber: 'BLOOMBERG AMBER',
      light: 'LIGHT MODE'
    };
    this.showToast('თემა', `გააქტიურდა: ${labels[next] || next.toUpperCase()}`, 'info');
  }

  applyCandlePalette(palette, broadcast = true) {
    this.currentCandlePalette = palette;
    localStorage.setItem('16x16_candle_palette', palette);

    if (window.chartManager) {
      window.chartManager.setCandlePalette(palette);
    }

    document.querySelectorAll('.candle-opt').forEach((btn) => {
      if (btn.dataset.candlePalette === palette) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    if (broadcast && window.dualScreenManager) {
      window.dualScreenManager.broadcastCandlePalette(palette);
    }
  }

  setupHotkeys() {
    window.addEventListener('keydown', (e) => {
      if (!e.key) return;
      const isInput = ['input', 'textarea', 'select'].includes(document.activeElement?.tagName?.toLowerCase());

      // Alt + T (or Option + T on Mac): Quick Cycle Theme
      if (e.altKey && (e.code === 'KeyT' || e.key.toLowerCase() === 't' || e.key === '†')) {
        e.preventDefault();
        this.cycleTheme();
        return;
      }

      // Delete or Backspace deletes active selected drawing
      if ((e.key === 'Delete' || e.key === 'Backspace') && !isInput) {
        if (window.drawingEngine && window.drawingEngine.selectedDrawingId) {
          e.preventDefault();
          window.drawingEngine.deleteSelected();
          return;
        }
      }

      // Drawing tool shortcuts (when not typing in form field)
      if (!isInput && !e.metaKey && !e.ctrlKey) {
        const key = e.key.toLowerCase();
        if (key === 'v') {
          window.drawingEngine?.setTool('cursor');
        } else if (key === 't') {
          window.drawingEngine?.setTool('trendline');
        } else if (key === 'h') {
          window.drawingEngine?.setTool('horizontal');
        } else if (key === 'f') {
          window.drawingEngine?.setTool('fibonacci');
        } else if (key === 'b') {
          window.drawingEngine?.setTool('rectangle');
        } else if (key === 'm') {
          window.drawingEngine?.setTool('ruler');
        } else if (key === 'c') {
          window.drawingEngine?.setTool('channel');
        } else if (key === 'p') {
          window.drawingEngine?.setTool('fixed_vp');
        }
      }

      // Cmd+K or Ctrl+K for Symbol Search
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.openSymbolSearch(window.chartManager.activeChartId);
      }

      // F11 for Zen Mode
      if (e.key === 'F11') {
        e.preventDefault();
        this.toggleZenMode();
      }

      // R for Refresh All (TradingView style shortcut)
      if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && !isInput) {
        e.preventDefault();
        window.chartManager.refreshAllCharts();
      }

      // Esc closes open modals or menus, or resets drawing tool to cursor
      if (e.key === 'Escape') {
        if (window.drawingEngine && window.drawingEngine.activeTool !== 'cursor') {
          window.drawingEngine.setTool('cursor');
        }
        this.closeAllModals();
        if (window.chartManager.soloChartId !== null) {
          window.chartManager.toggleSoloView(window.chartManager.soloChartId);
        }
      }
    });

    // Close dropdowns on window click
    window.addEventListener('click', (e) => {
      if (!e.target.closest('.dropdown')) {
        document.querySelectorAll('.dropdown-menu').forEach((m) => m.classList.remove('open'));
      }
    });
  }

  toggleZenMode() {
    this.isZenMode = !this.isZenMode;
    document.body.classList.toggle('zen-mode', this.isZenMode);

    if (this.isZenMode) {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } else {
      if (document.exitFullscreen && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    }

    window.chartManager.reflowAllCharts();
  }

  setupModals() {
    // Symbol Search Modal
    const searchInput = document.getElementById('symbol-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', async (e) => {
        const results = await window.dataFeedManager.searchSymbols(e.target.value);
        this.renderSearchResults(results);
      });
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const firstItem = document.querySelector('#symbol-search-results .search-item');
          if (firstItem) {
            firstItem.click();
          }
        }
      });
    }

    // Modal Close buttons
    document.querySelectorAll('.modal-backdrop, .btn-modal-close').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target === el) this.closeAllModals();
      });
    });
  }

  openSymbolSearch(chartId = 0) {
    this.targetChartForSearch = chartId;
    const modal = document.getElementById('modal-symbol-search');
    const input = document.getElementById('symbol-search-input');
    if (modal && input) {
      modal.classList.add('open');
      input.value = '';
      input.focus();
      window.dataFeedManager.searchSymbols('').then((res) => this.renderSearchResults(res));
    }
  }

  renderSearchResults(results) {
    const list = document.getElementById('symbol-search-results');
    if (!list) return;

    list.innerHTML = '';
    results.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'search-item';
      row.innerHTML = `
        <div class="search-item-left">
          <span class="search-symbol">${item.symbol}</span>
          <span class="search-name">${item.name}</span>
        </div>
        <div class="search-item-right">
          <span class="badge">${item.exchange}</span>
          <span class="badge ${item.market.toLowerCase()}">${item.market}</span>
          <button class="btn-xs btn-apply-all" title="ყველა 16 ჩარტზე გავრცელება">All</button>
        </div>
      `;

      row.addEventListener('click', (e) => {
        if (e.target.classList.contains('btn-apply-all')) {
          e.stopPropagation();
          // Apply to all charts
          window.chartManager.changeAllChartsSymbol(item.symbol, item.exchange.toLowerCase(), item.market.toLowerCase());
          this.closeAllModals();
          this.showToast('სიმბოლო', `${item.symbol} გავრცელდა ყველა ჩარტზე`, 'success');
        } else {
          // Apply to active chart
          window.chartManager.changeChartSymbol(this.targetChartForSearch, item.symbol, item.exchange.toLowerCase(), item.market.toLowerCase());
          this.closeAllModals();
        }
      });

      list.appendChild(row);
    });
  }

  openIndicatorModal(chartId) {
    this.targetChartForIndicators = chartId;
    const wrapper = window.chartManager.charts.get(chartId);
    if (!wrapper) return;

    const modal = document.getElementById('modal-indicators');
    if (!modal) return;

    // Set checkboxes based on current indicators
    const hasBB = wrapper.config.indicators.some((ind) => ind.id === 'bb' && ind.enabled);
    const hasGauss = wrapper.config.indicators.some((ind) => ind.id === 'gaussian' && ind.enabled);
    const hasRSI = wrapper.config.indicators.some((ind) => ind.id === 'rsi' && ind.enabled);
    const hasStochRSI = wrapper.config.indicators.some((ind) => ind.id === 'stochrsi' && ind.enabled);
    const hasMACD = wrapper.config.indicators.some((ind) => ind.id === 'macd' && ind.enabled);
    const hasFractal = wrapper.config.indicators.some((ind) => ind.id === 'fractal' && ind.enabled);
    const hasAdaptEFV = wrapper.config.indicators.some((ind) => ind.id === 'adptefv' && ind.enabled);
    const hasPiCycle = wrapper.config.indicators.some((ind) => ind.id === 'picycle' && ind.enabled);
    const hasVol = wrapper.config.indicators.some((ind) => ind.id === 'volume' && ind.enabled);
    const hasVPVR = wrapper.config.indicators.some((ind) => ind.id === 'vpvr' && ind.enabled);
    const hasTPO = wrapper.config.indicators.some((ind) => ind.id === 'tpo' && ind.enabled);

    document.getElementById('ind-bb-chk').checked = hasBB;
    const gaussChk = document.getElementById('ind-gaussian-chk');
    if (gaussChk) gaussChk.checked = hasGauss;
    document.getElementById('ind-rsi-chk').checked = hasRSI;
    const stochChk = document.getElementById('ind-stochrsi-chk');
    if (stochChk) stochChk.checked = hasStochRSI;
    document.getElementById('ind-macd-chk').checked = hasMACD;
    const fractalChk = document.getElementById('ind-fractal-chk');
    if (fractalChk) fractalChk.checked = hasFractal;
    const adptefvChk = document.getElementById('ind-adptefv-chk');
    if (adptefvChk) adptefvChk.checked = hasAdaptEFV;
    const picycleChk = document.getElementById('ind-picycle-chk');
    if (picycleChk) picycleChk.checked = hasPiCycle;
    document.getElementById('ind-vol-chk').checked = hasVol;
    const vpvrChk = document.getElementById('ind-vpvr-chk');
    if (vpvrChk) vpvrChk.checked = hasVPVR;
    const tpoChk = document.getElementById('ind-tpo-chk');
    if (tpoChk) tpoChk.checked = hasTPO;

    modal.classList.add('open');
  }

  saveIndicatorsModal(applyToAll = false) {
    const hasBB = document.getElementById('ind-bb-chk').checked;
    const hasGauss = document.getElementById('ind-gaussian-chk')?.checked || false;
    const hasRSI = document.getElementById('ind-rsi-chk').checked;
    const hasStochRSI = document.getElementById('ind-stochrsi-chk')?.checked || false;
    const hasMACD = document.getElementById('ind-macd-chk').checked;
    const hasFractal = document.getElementById('ind-fractal-chk')?.checked || false;
    const hasAdaptEFV = document.getElementById('ind-adptefv-chk')?.checked || false;
    const hasPiCycle = document.getElementById('ind-picycle-chk')?.checked || false;
    const hasVol = document.getElementById('ind-vol-chk').checked;
    const hasVPVR = document.getElementById('ind-vpvr-chk')?.checked || false;
    const hasTPO = document.getElementById('ind-tpo-chk')?.checked || false;

    const newIndicators = [
      { id: 'bb', enabled: hasBB, params: { length: 20, mult: 2.0 } },
      { id: 'gaussian', enabled: hasGauss, params: { period: 20, poles: 4, mult: 1.414 } },
      { id: 'rsi', enabled: hasRSI, params: { length: 14 } },
      { id: 'stochrsi', enabled: hasStochRSI, params: { rsiPeriod: 14, stochPeriod: 14, smoothK: 3, smoothD: 3 } },
      { id: 'macd', enabled: hasMACD, params: { fast: 12, slow: 26, signal: 9 } },
      { id: 'fractal', enabled: hasFractal, params: {} },
      { id: 'adptefv', enabled: hasAdaptEFV, params: {} },
      { id: 'picycle', enabled: hasPiCycle, params: {} },
      { id: 'volume', enabled: hasVol, params: {} },
      { id: 'vpvr', enabled: hasVPVR, params: { rowCount: 70, vaPercent: 0.70, position: 'right' } },
      { id: 'tpo', enabled: hasTPO, params: { rowCount: 45, vaPercent: 0.70, bracketMinutes: 30 } }
    ];

    if (applyToAll) {
      window.chartManager.charts.forEach((wrapper) => {
        wrapper.config.indicators = JSON.parse(JSON.stringify(newIndicators));
        window.chartManager.applyDataToChart(wrapper, wrapper.candles);
      });
      this.showToast('ინდიკატორები', `ყველა 16 ჩარტზე შენახულია`, 'success');
    } else {
      const wrapper = window.chartManager.charts.get(this.targetChartForIndicators);
      if (wrapper) {
        wrapper.config.indicators = newIndicators;
        window.chartManager.applyDataToChart(wrapper, wrapper.candles);
      }
      this.showToast('ინდიკატორები', `ჩარტ ${this.targetChartForIndicators + 1}-ზე განახლდა`, 'success');
    }

    this.saveCurrentState();
    this.closeAllModals();
  }

  /**
   * Pine Script Editor Modal
   */
  async openPineModal() {
    const modal = document.getElementById('modal-pine-editor');
    if (!modal) return;

    // Load templates
    const templates = window.storageManager.getDefaultPineScripts();
    const select = document.getElementById('pine-template-select');
    select.innerHTML = '<option value="">-- აირჩიეთ მზა შაბლონი --</option>';
    templates.forEach((t) => {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = `${t.name} (${t.author})`;
      select.appendChild(opt);
    });

    select.onchange = () => {
      const chosen = templates.find((t) => t.id === select.value);
      if (chosen) {
        document.getElementById('pine-code-editor').value = chosen.code;
      }
    };

    if (!document.getElementById('pine-code-editor').value) {
      document.getElementById('pine-code-editor').value = templates[0].code;
    }

    modal.classList.add('open');
  }

  runPineScript(applyToAll = false) {
    const code = document.getElementById('pine-code-editor').value;
    const compileResult = window.pineEngine.compile(code);

    const logEl = document.getElementById('pine-compile-log');

    if (!compileResult.success) {
      logEl.className = 'compile-log error';
      logEl.textContent = `❌ შეცდომა კომპილაციაში: ${compileResult.error}`;
      return;
    }

    logEl.className = 'compile-log success';
    logEl.textContent = `✅ წარმატებით დაკომპილირდა: "${compileResult.title}" (Overlay: ${compileResult.overlay})`;

    if (applyToAll) {
      window.chartManager.charts.forEach((w, id) => {
        window.chartManager.addCustomPineIndicator(id, compileResult);
      });
      this.showToast('Pine Script', `"${compileResult.title}" დაემატა 16-ვე ჩარტზე!`, 'success');
    } else {
      window.chartManager.addCustomPineIndicator(window.chartManager.activeChartId, compileResult);
      this.showToast('Pine Script', `"${compileResult.title}" დაემატა აქტიურ ჩარტზე`, 'success');
    }

    setTimeout(() => this.closeAllModals(), 1200);
  }

  /**
   * Watchlist Sidebar with Multi-Mode (Single Chart vs All 16 Charts)
   */
  setupWatchlist() {
    const listEl = document.getElementById('watchlist-items');
    if (!listEl) return;

    // 1. Setup Mode Toggle (1 ჩარტი vs ყველა ჩარტი)
    const btnModeSingle = document.getElementById('wl-mode-single');
    const btnModeAll = document.getElementById('wl-mode-all');

    const updateModeUI = () => {
      if (btnModeSingle && btnModeAll) {
        if (this.watchlistApplyMode === 'all') {
          btnModeAll.classList.add('active');
          btnModeSingle.classList.remove('active');
        } else {
          btnModeSingle.classList.add('active');
          btnModeAll.classList.remove('active');
        }
      }
    };

    if (btnModeSingle) {
      btnModeSingle.addEventListener('click', () => {
        this.watchlistApplyMode = 'active';
        localStorage.setItem('16x16_wl_mode', 'active');
        updateModeUI();
        this.showToast('Watchlist', 'რეჟიმი: დაჭერით მხოლოდ 1 (აქტიურ) ჩარტზე გადართვა', 'info');
      });
    }

    if (btnModeAll) {
      btnModeAll.addEventListener('click', () => {
        this.watchlistApplyMode = 'all';
        localStorage.setItem('16x16_wl_mode', 'all');
        updateModeUI();
        this.showToast('Watchlist', 'რეჟიმი: დაჭერით ყველა 16 ჩარტზე ერთდროულად გადართვა', 'info');
      });
    }

    updateModeUI();

    const defaultWatchlist = [
      { sym: 'BTC_USDT', price: '81,850', chg: '+2.8%', ex: 'gateio' },
      { sym: 'BTCUSD', price: '81,640', chg: '+2.8%', ex: 'bitstamp' },
      { sym: 'BTCUSDT', price: '81,650', chg: '+2.8%', ex: 'binance' },
      { sym: 'ETHUSDT', price: '3,480', chg: '+1.9%', ex: 'binance' },
      { sym: 'SOLUSDT', price: '158.40', chg: '+4.5%', ex: 'binance' },
      { sym: 'BNBUSDT', price: '585.10', chg: '+0.6%', ex: 'binance' },
      { sym: 'XRPUSDT', price: '0.6120', chg: '+3.1%', ex: 'binance' },
      { sym: 'DOGEUSDT', price: '0.1280', chg: '+5.4%', ex: 'binance' },
      { sym: 'ADAUSDT', price: '0.2252', chg: '+4.5%', ex: 'binance' },
      { sym: 'TRXUSDT', price: '0.3308', chg: '-0.5%', ex: 'binance' },
      { sym: 'LTCUSDT', price: '61.59', chg: '+4.2%', ex: 'binance' },
      { sym: 'ZECUSDT', price: '1,268.99', chg: '+12.0%', ex: 'binance' },
      { sym: 'DOTUSDT', price: '1.154', chg: '+1.6%', ex: 'binance' },
      { sym: 'XLMUSDT', price: '0.1850', chg: '+5.5%', ex: 'binance' },
      { sym: 'XLMUSDC', price: '0.1849', chg: '+5.5%', ex: 'binance' },
      { sym: 'PAXGUSDT', price: '4,165.80', chg: '+0.5%', ex: 'binance' },
      { sym: 'LINKUSDT', price: '12.80', chg: '+2.2%', ex: 'binance' },
      { sym: 'SUIUSDT', price: '1.740', chg: '+8.9%', ex: 'binance' },
      { sym: 'VVVUSDT', price: '27.85', chg: '+12.4%', ex: 'bybit' },
      { sym: 'DIEMUSDT', price: '1,959.30', chg: '+5.7%', ex: 'dex' },
      { sym: 'ATOMUSDT', price: '1.758', chg: '+3.2%', ex: 'binance' },
      { sym: 'NEARUSDT', price: '5.20', chg: '+3.4%', ex: 'binance' },
      { sym: 'NIGHTUSDT', price: '0.02598', chg: '+14.8%', ex: 'binance' }
    ];

    listEl.innerHTML = '';
    defaultWatchlist.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'watchlist-item';
      row.draggable = true;
      row.dataset.symbol = item.sym;
      const isUp = item.chg.startsWith('+');
      const exDisplay = (item.ex || 'binance').toUpperCase();

      row.innerHTML = `
        <div class="wl-left">
          <span class="wl-symbol">${item.sym}</span>
          <span class="badge wl-badge">${exDisplay}</span>
        </div>
        <div class="wl-actions">
          <button class="btn-xs wl-btn-all" title="ყველა ჩარტზე გავრცელება">All</button>
        </div>
        <div class="wl-right">
          <span class="wl-price" id="wl-price-${item.sym}">$${item.price}</span>
          <span class="wl-change ${isUp ? 'up' : 'down'}">${item.chg}</span>
        </div>
      `;

      // Click on "All" button
      const btnAll = row.querySelector('.wl-btn-all');
      if (btnAll) {
        btnAll.addEventListener('click', (e) => {
          e.stopPropagation();
          window.chartManager.changeAllChartsSymbol(item.sym, item.ex || 'binance', 'spot');
          this.showToast('Watchlist', `${item.sym} გავრცელდა ყველა ჩარტზე`, 'success');
        });
      }

      // Single Click on row: respects current mode (active chart vs all)
      row.addEventListener('click', (e) => {
        if (e.target.closest('.wl-btn-all')) return;
        if (this.watchlistApplyMode === 'all') {
          window.chartManager.changeAllChartsSymbol(item.sym, item.ex || 'binance', 'spot');
          this.showToast('Watchlist', `${item.sym} გავრცელდა ყველა ჩარტზე`, 'success');
        } else {
          window.chartManager.changeChartSymbol(window.chartManager.activeChartId, item.sym, item.ex || 'binance', 'spot');
          this.showToast('Watchlist', `${item.sym} დაყენდა აქტიურ ჩარტზე`, 'info');
        }
      });

      // Double Click on row: always applies to ALL charts (Pro shortcut)
      row.addEventListener('dblclick', (e) => {
        if (e.target.closest('.wl-btn-all')) return;
        window.chartManager.changeAllChartsSymbol(item.sym, item.ex || 'binance', 'spot');
        this.showToast('Watchlist', `${item.sym} გავრცელდა ყველა ჩარტზე`, 'success');
      });

      row.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', item.sym);
      });

      listEl.appendChild(row);
    });

    // Automatically update Watchlist prices from Binance 24h ticker for spot-on accuracy
    fetch('https://api.binance.com/api/v3/ticker/24hr')
      .then((res) => res.json())
      .then((tickers) => {
        if (!Array.isArray(tickers)) return;
        const tickerMap = new Map();
        for (const t of tickers) {
          tickerMap.set(t.symbol, t);
        }
        defaultWatchlist.forEach((item) => {
          const t = tickerMap.get(item.sym);
          if (t) {
            const p = parseFloat(t.lastPrice);
            const chg = parseFloat(t.priceChangePercent);
            const priceEl = document.getElementById(`wl-price-${item.sym}`);
            const row = priceEl?.closest('.watchlist-item');
            const chgEl = row?.querySelector('.wl-change');
            if (priceEl && !isNaN(p)) {
              const formattedPrice = p >= 1
                ? p.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                : (p >= 0.01 ? p.toFixed(4) : p.toFixed(6));
              priceEl.textContent = `$${formattedPrice}`;
            }
            if (chgEl && !isNaN(chg)) {
              const isUp = chg >= 0;
              chgEl.textContent = `${isUp ? '+' : ''}${chg.toFixed(2)}%`;
              chgEl.className = `wl-change ${isUp ? 'up' : 'down'}`;
            }
          }
        });
      })
      .catch((err) => console.warn('[Watchlist] Live 24hr ticker fetch error:', err));

    // Make charts drag-and-drop targets using event delegation
    const gridContainer = document.getElementById('charts-grid');
    if (gridContainer && !gridContainer._wlDropDelegated) {
      gridContainer._wlDropDelegated = true;
      gridContainer.addEventListener('dragover', (e) => {
        const cell = e.target.closest('.chart-cell');
        if (cell) e.preventDefault();
      });
      gridContainer.addEventListener('drop', (e) => {
        const cell = e.target.closest('.chart-cell');
        if (!cell) return;
        e.preventDefault();
        const sym = e.dataTransfer.getData('text/plain');
        const chartId = parseInt(cell.dataset.chartId !== undefined ? cell.dataset.chartId : cell.id?.replace('chart-cell-', ''));
        if (sym && !isNaN(chartId)) {
          const ex = (sym === 'BTC_USDT') ? 'gateio' : ((sym === 'BTCUSD') ? 'bitstamp' : ((sym === 'VVVUSDT' || sym === 'VVV') ? 'bybit' : ((sym === 'DIEMUSDT' || sym === 'DIEM') ? 'dex' : 'binance')));
          window.chartManager.changeChartSymbol(chartId, sym, ex, 'spot');
          this.showToast('ჩარტი ' + (chartId + 1), `${sym} დაყენდა ჩარტზე`, 'info');
        }
      });
    }
  }

  /**
   * Update Watchlist ticker price in real-time
   */
  updateWatchlistTicker(symbol, price) {
    if (!symbol || !price) return;
    const priceEl = document.getElementById(`wl-price-${symbol}`);
    if (!priceEl) return;

    const formattedPrice = price >= 1
      ? price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })
      : (price >= 0.01 ? price.toFixed(4) : price.toFixed(6));

    const oldText = priceEl.textContent.replace('$', '').replace(/,/g, '');
    const oldPrice = parseFloat(oldText);
    const newPriceText = `$${formattedPrice}`;

    if (priceEl.textContent !== newPriceText) {
      priceEl.textContent = newPriceText;
      if (!isNaN(oldPrice)) {
        const isUp = price >= oldPrice;
        priceEl.classList.remove('flash-up', 'flash-down');
        void priceEl.offsetWidth; // Trigger reflow for animation
        priceEl.classList.add(isUp ? 'flash-up' : 'flash-down');
        setTimeout(() => priceEl.classList.remove('flash-up', 'flash-down'), 600);
      }
    }
  }

  closeAllModals() {
    document.querySelectorAll('.modal').forEach((m) => m.classList.remove('open'));
  }

  showToast(title, body, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const safeTitle = this.escapeHtml ? this.escapeHtml(title) : title;
    const safeBody = this.escapeHtml ? this.escapeHtml(body) : body;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <div class="toast-title">${safeTitle}</div>
      <div class="toast-body">${safeBody}</div>
    `;

    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('fade-out');
      setTimeout(() => toast.remove(), 400);
    }, 3500);
  }

  async handleSaveWorkspaceButtonClick() {
    if (!this.currentWorkspace) {
      return this.promptSaveNewWorkspace();
    }

    const isCustom = this.currentWorkspace.id && this.currentWorkspace.id.startsWith('ws_');
    if (!isCustom) {
      // Built-in preset is protected: save as a new custom workspace
      return this.promptSaveNewWorkspace();
    }

    // Custom user workspace: give option to update current or save as new
    const choice = confirm(
      `გსურთ მიმდინარე სივრცის "${this.currentWorkspace.name}" განახლება?\n\n` +
      `• [OK] -> "${this.currentWorkspace.name}" განახლდება მიმდინარე ჩარტებით (გადაწერა)\n` +
      `• [Cancel] -> ახალ სივრცედ შენახვა (Save As New)`
    );

    if (choice) {
      await this.overwriteWorkspace(this.currentWorkspace.id, false);
    } else {
      await this.promptSaveNewWorkspace();
    }
  }

  async promptSaveNewWorkspace() {
    const defaultName = this.currentWorkspace ? `${this.currentWorkspace.name} (ახალი)` : 'ჩემი სტრატეგია 4x4';
    const name = prompt('შეიყვანეთ ახალი სამუშაო სივრცის სახელი:', defaultName);
    if (!name || !name.trim()) return;

    const chartsState = [];
    window.chartManager.charts.forEach((w, id) => {
      const copy = {
        id,
        symbol: w.config.symbol,
        exchange: w.config.exchange,
        marketType: w.config.marketType,
        interval: w.config.interval,
        chartType: w.config.chartType,
        linkGroup: w.config.linkGroup || 'none',
        indicators: JSON.parse(JSON.stringify(w.config.indicators || [])),
        subPaneHeights: JSON.parse(JSON.stringify(w.config.subPaneHeights || {})),
        subPaneZooms: JSON.parse(JSON.stringify(w.config.subPaneZooms || {}))
      };
      if (window.chartManager.activeGlobalInterval && window.chartManager.savedMtfIntervals && window.chartManager.savedMtfIntervals.has(id)) {
        copy.interval = window.chartManager.savedMtfIntervals.get(id);
      }
      chartsState.push(copy);
    });

    const newWs = {
      id: 'ws_' + Date.now(),
      name: name.trim(),
      description: 'მომხმარებლის შენახული სივრცე',
      layout: window.chartManager.activeLayout,
      crosshairSync: window.chartManager.crosshairSync,
      charts: chartsState,
      createdAt: Date.now()
    };

    await window.storageManager.set('workspaces', newWs.id, newWs);
    this.allWorkspaces.push(newWs);
    this.currentWorkspace = newWs;
    localStorage.setItem('16x16_active_workspace_id', newWs.id);
    this.saveActiveSession();
    this.renderWorkspaceSelect();
    this.renderWorkspaceManagerList();
    this.showToast('შენახვა', `სამუშაო სივრცე "${newWs.name}" წარმატებით შეინახა!`, 'success');
  }

  /* ==========================================================================
     Workspace Manager Suite (Open, Close, Delete, Rename, Overwrite, Backup)
     ========================================================================== */
  openWorkspaceModal() {
    const modal = document.getElementById('modal-workspaces');
    if (!modal) return;
    this.renderWorkspaceManagerList();
    modal.classList.add('open');
  }

  closeWorkspaceModal() {
    const modal = document.getElementById('modal-workspaces');
    if (modal) modal.classList.remove('open');
  }

  renderWorkspaceManagerList() {
    const container = document.getElementById('workspace-list-container');
    const badgeCount = document.getElementById('ws-count-badge');
    if (!container) return;

    if (badgeCount) badgeCount.textContent = this.allWorkspaces.length;
    container.innerHTML = '';

    if (this.allWorkspaces.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; padding: 28px; color: var(--text-muted); font-size: 13px;">
          შენახული სივრცეები არ არის. დააჭირეთ "+ მიმდინარე სივრცის შენახვა"
        </div>
      `;
      return;
    }

    const systemIds = ['btc-16-tf', 'btc-swing-confluence', 'btc-macro-confluence', 'top-16-crypto', 'scalper-2x2', 'scalper-focus'];

    this.allWorkspaces.forEach((ws) => {
      const isActive = this.currentWorkspace && this.currentWorkspace.id === ws.id;
      const isSystem = systemIds.includes(ws.id);
      const chartCount = ws.charts ? ws.charts.length : 16;
      const layout = ws.layout || '4x4';

      const row = document.createElement('div');
      row.className = `workspace-item-row ${isActive ? 'is-active' : ''}`;

      const activeBadgeHtml = isActive ? '<span class="ws-badge ws-badge-active">✓ აქტიური</span>' : '';
      const systemBadgeHtml = isSystem ? '<span class="ws-badge ws-badge-system">ქარხნული</span>' : '';
      const safeName = this.escapeHtml(ws.name);
      const safeDesc = this.escapeHtml(ws.description || (isSystem ? 'სისტემური პრესეტი' : 'მომხმარებლის სივრცე'));

      row.innerHTML = `
        <div class="ws-info-col">
          <div class="ws-title-row">
            <span class="ws-name" title="${safeName}">${safeName}</span>
            ${activeBadgeHtml}
            <span class="ws-badge ws-badge-layout">${this.escapeHtml(layout)}</span>
            ${systemBadgeHtml}
          </div>
          <div class="ws-meta-row">
            <span>📊 ${chartCount} ჩარტი</span>
            <span>•</span>
            <span>${safeDesc}</span>
          </div>
        </div>

        <div class="ws-actions">
          ${!isActive ? `
            <button class="btn-ws-action btn-ws-load" data-ws-action="activate" title="ამ სივრცის გახსნა / ჩატვირთვა">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              <span>გახსნა</span>
            </button>
          ` : ''}
          <button class="btn-ws-action btn-ws-overwrite" data-ws-action="overwrite" title="მიმდინარე ეკრანის ჩარტებით ამ სივრცის გადაწერა">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>
            <span>გადაწერა</span>
          </button>
          <button class="btn-ws-action" data-ws-action="rename" title="სახელის შეცვლა">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
          </button>
          <button class="btn-ws-action btn-ws-danger" data-ws-action="delete" title="სივრცის წაშლა">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
          </button>
        </div>
      `;

      row.querySelectorAll('[data-ws-action]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const action = btn.dataset.wsAction;
          if (action === 'activate') this.activateWorkspaceFromModal(ws.id);
          else if (action === 'overwrite') this.overwriteWorkspace(ws.id);
          else if (action === 'rename') this.renameWorkspace(ws.id);
          else if (action === 'delete') this.deleteWorkspace(ws.id);
        });
      });

      container.appendChild(row);
    });
  }

  async activateWorkspaceFromModal(id) {
    const target = this.allWorkspaces.find((w) => w.id === id);
    if (!target) return;
    this.currentWorkspace = target;
    localStorage.setItem('16x16_active_workspace_id', target.id);
    await window.chartManager.initLayout(this.currentWorkspace);
    this.saveActiveSession();

    document.querySelectorAll('.btn-grid-layout').forEach((b) => {
      b.classList.toggle('active', b.dataset.layout === this.currentWorkspace.layout);
    });

    this.renderWorkspaceSelect();
    this.renderWorkspaceManagerList();
    this.showToast('სივრცე ჩაიტვირთა', `გააქტიურდა: "${target.name}"`, 'success');
  }

  async renameWorkspace(id) {
    const ws = this.allWorkspaces.find((w) => w.id === id);
    if (!ws) return;

    const newName = prompt('შეიყვანეთ ახალი სახელი:', ws.name);
    if (!newName || !newName.trim() || newName.trim() === ws.name) return;

    ws.name = newName.trim();
    await window.storageManager.set('workspaces', ws.id, ws);

    this.renderWorkspaceSelect();
    this.renderWorkspaceManagerList();
    this.showToast('გადარქმევა', `სივრცეს ეწოდა "${ws.name}"`, 'success');
  }

  async overwriteWorkspace(id, needConfirm = true, silent = false) {
    const ws = this.allWorkspaces.find((w) => w.id === id);
    if (!ws) return;

    if (needConfirm && !confirm(`ნამდვილად გსურთ გადააწეროთ სივრცე "${ws.name}" მიმდინარე ეკრანის ჩარტებით?`)) {
      return;
    }

    const chartsState = [];
    window.chartManager.charts.forEach((w, chartId) => {
      const copy = {
        id: chartId,
        symbol: w.config.symbol,
        exchange: w.config.exchange,
        marketType: w.config.marketType,
        interval: w.config.interval,
        chartType: w.config.chartType,
        linkGroup: w.config.linkGroup || 'none',
        indicators: JSON.parse(JSON.stringify(w.config.indicators || [])),
        subPaneHeights: JSON.parse(JSON.stringify(w.config.subPaneHeights || {})),
        subPaneZooms: JSON.parse(JSON.stringify(w.config.subPaneZooms || {}))
      };
      if (window.chartManager.activeGlobalInterval && window.chartManager.savedMtfIntervals && window.chartManager.savedMtfIntervals.has(chartId)) {
        copy.interval = window.chartManager.savedMtfIntervals.get(chartId);
      }
      chartsState.push(copy);
    });

    ws.charts = chartsState;
    ws.layout = window.chartManager.activeLayout;
    ws.crosshairSync = window.chartManager.crosshairSync;
    ws.updatedAt = Date.now();

    await window.storageManager.set('workspaces', ws.id, ws);
    this.saveActiveSession();

    this.renderWorkspaceSelect();
    this.renderWorkspaceManagerList();
    if (!silent) {
      this.showToast('გადაწერა', `სივრცე "${ws.name}" წარმატებით განახლდა მიმდინარე ჩარტებით!`, 'success');
    }
  }

  async deleteWorkspace(id) {
    const ws = this.allWorkspaces.find((w) => w.id === id);
    if (!ws) return;

    if (!confirm(`ნამდვილად გსურთ წაშალოთ სამუშაო სივრცე "${ws.name}"?\n(მოქმედების გაუქმება შეუძლებელია)`)) {
      return;
    }

    // Remove from IndexedDB & LocalStorage
    await window.storageManager.remove('workspaces', id);

    // Filter out from local array
    this.allWorkspaces = this.allWorkspaces.filter((w) => w.id !== id);

    // If currently active workspace was deleted, fallback safely to first remaining workspace
    if (this.currentWorkspace && this.currentWorkspace.id === id) {
      this.currentWorkspace = this.allWorkspaces[0] || null;
      if (this.currentWorkspace) {
        localStorage.setItem('16x16_active_workspace_id', this.currentWorkspace.id);
        await window.chartManager.initLayout(this.currentWorkspace);
      }
    }

    this.renderWorkspaceSelect();
    this.renderWorkspaceManagerList();
    this.showToast('წაშლა', `სამუშაო სივრცე "${ws.name}" წაიშალა`, 'info');
  }

  async resetDefaultWorkspaces() {
    if (!confirm('ნამდვილად გსურთ ქარხნული სივრცეების აღდგენა?\n(თქვენი შექმნილი პერსონალური სივრცეები არ წაიშლება)')) {
      return;
    }

    const defaultWorkspaces = window.storageManager.getDefaultWorkspaces();
    for (const defWs of defaultWorkspaces) {
      await window.storageManager.set('workspaces', defWs.id, defWs);
      const existingIdx = this.allWorkspaces.findIndex((w) => w.id === defWs.id);
      if (existingIdx >= 0) {
        this.allWorkspaces[existingIdx] = defWs;
      } else {
        this.allWorkspaces.unshift(defWs);
      }
    }

    this.renderWorkspaceSelect();
    this.renderWorkspaceManagerList();
    this.showToast('აღდგენა', 'ქარხნული სივრცეები წარმატებით აღდგა!', 'success');
  }

  exportWorkspacesJSON() {
    const data = {
      app: '16x16 Pro Terminal',
      version: '1.0',
      exportedAt: new Date().toISOString(),
      workspaces: this.allWorkspaces
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `16x16_workspaces_backup_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    this.showToast('Backup', 'სივრცეების სარეზერვო ფაილი ჩამოიტვირთა!', 'success');
  }

  validateWorkspaceSchema(ws) {
    if (!ws || typeof ws !== 'object') return false;
    if (typeof ws.id !== 'string' || !/^[\w-]+$/.test(ws.id)) return false;
    if (typeof ws.name !== 'string' || ws.name.length > 100) return false;
    if (!Array.isArray(ws.charts) || ws.charts.length > 16) return false;
    const allowedExchanges = ['binance', 'bybit', 'gateio', 'bitstamp', 'dex'];
    for (const c of ws.charts) {
      if (!c || typeof c !== 'object') return false;
      if (typeof c.symbol !== 'string' || !/^[A-Za-z0-9_./-]{1,25}$/.test(c.symbol)) return false;
      if (c.exchange && !allowedExchanges.includes(c.exchange)) return false;
    }
    return true;
  }

  async handleWorkspaceFileImport(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const importedWorkspaces = Array.isArray(parsed) ? parsed : (parsed.workspaces || []);

      if (!Array.isArray(importedWorkspaces) || importedWorkspaces.length === 0) {
        alert('არასწორი JSON ფაილი: სამუშაო სივრცეები ვერ მოიძებნა.');
        return;
      }

      let validCount = 0;
      for (const ws of importedWorkspaces) {
        if (!this.validateWorkspaceSchema(ws)) {
          console.warn('[Import] Skipping invalid workspace:', ws?.id);
          continue;
        }
        await window.storageManager.set('workspaces', ws.id, ws);
        const idx = this.allWorkspaces.findIndex((w) => w.id === ws.id);
        if (idx >= 0) {
          this.allWorkspaces[idx] = ws;
        } else {
          this.allWorkspaces.push(ws);
        }
        validCount++;
      }

      if (validCount === 0) {
        alert('არასწორი JSON ფაილი: ვალიდური სამუშაო სივრცეები ვერ მოიძებნა.');
        return;
      }

      // Clear old active session so newly imported workspace data isn't overwritten
      localStorage.removeItem('16x16_active_session');

      if (parsed.theme) {
        this.applyTheme(parsed.theme, true);
      }
      if (parsed.candlePalette) {
        this.applyCandlePalette(parsed.candlePalette, true);
      }

      this.renderWorkspaceSelect();
      this.renderWorkspaceManagerList();
      this.showToast('იმპორტი', `${validCount} სივრცე წარმატებით შემოვიდა!`, 'success');
    } catch (err) {
      console.error('[Import] Failed to parse file:', err);
      alert('ფაილის წაკითხვის შეცდომა: დარწმუნდით, რომ ფაილი ვალიდური JSON-ია.');
    } finally {
      event.target.value = '';
    }
  }

  exportConfigJSON() {
    const data = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      workspaces: this.allWorkspaces,
      activeWorkspaceId: this.currentWorkspace?.id || 'top-16-crypto',
      theme: this.currentThemePreference || 'system',
      candlePalette: this.currentCandlePalette || 'classic'
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `multi-chart-16x16-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.showToast('ექსპორტი', 'კონფიგურაციის JSON ფაილი გადმოწერილია', 'success');
  }

  importConfigJSON(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (parsed.workspaces && Array.isArray(parsed.workspaces)) {
          let count = 0;
          for (const ws of parsed.workspaces) {
            if (!this.validateWorkspaceSchema(ws)) continue;
            await window.storageManager.set('workspaces', ws.id, ws);
            count++;
          }
          if (count > 0) {
            localStorage.removeItem('16x16_active_session');
            this.showToast('იმპორტი', `${count} კონფიგურაცია წარმატებით ჩაიტვირთა!`, 'success');
            setTimeout(() => location.reload(), 800);
          } else {
            alert('ფაილი არ შეიცავს ვალიდურ სამუშაო სივრცეებს!');
          }
        }
      } catch (err) {
        alert('არასწორი JSON ფაილი!');
      }
    };
    reader.readAsText(file);
  }

  saveActiveSession() {
    if (!this.currentWorkspace || !window.chartManager) return;

    const chartConfigs = [];
    window.chartManager.charts.forEach((wrapper, id) => {
      const copy = JSON.parse(JSON.stringify(wrapper.config));
      // If a global sync interval is active, do NOT destroy the underlying MTF distribution in session!
      if (window.chartManager.activeGlobalInterval && window.chartManager.savedMtfIntervals && window.chartManager.savedMtfIntervals.has(id)) {
        copy.interval = window.chartManager.savedMtfIntervals.get(id);
      }
      chartConfigs.push(copy);
    });

    // Mobile mode forces the grid to 1x1. Persisting that would leave a desktop
    // boot showing 1 of 16 cells, so store the desktop layout instead.
    const isMobileNow = Boolean(window.mobileManager && window.mobileManager.isMobile);
    const layoutToSave = isMobileNow
      ? (window.mobileManager.prevDesktopLayout || '2x4')
      : window.chartManager.activeLayout;

    const sessionState = {
      activeWorkspaceId: this.currentWorkspace.id,
      layout: layoutToSave,
      crosshairSync: window.chartManager.crosshairSync,
      charts: chartConfigs,
      updatedAt: Date.now()
    };

    try {
      localStorage.setItem('16x16_active_session', JSON.stringify(sessionState));
    } catch (e) {
      console.warn('[Session] Could not persist active session:', e);
    }
  }

  saveCurrentState() {
    this.saveActiveSession();
  }

  // ---------------- Price alerts ----------------

  openAlertsModal() {
    this.renderAlertsList();
    const modal = document.getElementById('modal-alerts');
    if (modal) modal.classList.add('open');
  }

  closeAlertsModal() {
    const modal = document.getElementById('modal-alerts');
    if (modal) modal.classList.remove('open');
  }

  renderAlertsList() {
    const list = document.getElementById('alerts-list');
    if (!list || !window.alertsManager) return;

    const alerts = (window.alertsManager.alerts || [])
      .slice()
      .sort((a, b) => (a.triggered === b.triggered ? (b.createdAt || 0) - (a.createdAt || 0) : a.triggered ? 1 : -1));

    if (alerts.length === 0) {
      list.innerHTML = '<div class="alerts-empty">ალერტები არ არის. დააჭირე ჩარტის 🔔 ღილაკს ფასის დონის დასამატებლად.</div>';
      return;
    }

    list.innerHTML = alerts
      .map((a) => {
        const price = Number(a.price);
        const priceText = Number.isFinite(price)
          ? price.toLocaleString(undefined, { maximumFractionDigits: 6 })
          : '—';
        return `<div class="alert-row ${a.triggered ? 'is-triggered' : ''}">
          <div class="alert-main">
            <span class="alert-symbol">${this.escapeHtml(a.symbol)}</span>
            <span class="alert-dir">${a.direction === 'above' ? '≥' : '≤'} $${priceText}</span>
          </div>
          <div class="alert-meta">${a.triggered ? 'გავიდა' : 'აქტიური'}${
            Number.isInteger(a.chartId) ? ` · ჩარტი ${a.chartId + 1}` : ''
          }</div>
          <button class="alert-del" data-alert-id="${this.escapeHtml(String(a.id))}" title="წაშლა" aria-label="ალერტის წაშლა">✕</button>
        </div>`;
      })
      .join('');

    list.querySelectorAll('.alert-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.alertsManager.removeAlert(btn.dataset.alertId);
        this.renderAlertsList();
        if (window.chartManager) window.chartManager.charts.forEach((w) => window.chartManager.renderChartAlerts(w));
      });
    });
  }

  clearTriggeredAlerts() {
    if (!window.alertsManager) return;
    const before = window.alertsManager.alerts.length;
    window.alertsManager.clearTriggered();
    this.renderAlertsList();
    if (window.chartManager) window.chartManager.charts.forEach((w) => window.chartManager.renderChartAlerts(w));
    this.showToast('ალერტები', `წაიშალა ${before - window.alertsManager.alerts.length} გამორთული ალერტი`, 'info');
  }

  async hardResetApp() {
    if (confirm('ნამდვილად გსურთ ქეშის გასუფთავება და აპლიკაციის თავიდან ჩატვირთვა?')) {
      try {
        if ('serviceWorker' in navigator) {
          const registrations = await navigator.serviceWorker.getRegistrations();
          for (const reg of registrations) {
            await reg.unregister();
          }
        }
        if ('caches' in window) {
          const keys = await caches.keys();
          for (const key of keys) {
            await caches.delete(key);
          }
        }
        if ('indexedDB' in window) {
          // deleteDatabase stays pending forever while our own connection is open,
          // so close it first and wait for the request (or a 3 s timeout).
          if (window.storageManager && typeof window.storageManager.close === 'function') {
            window.storageManager.close();
          }
          await new Promise((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              resolve();
            };
            try {
              const req = indexedDB.deleteDatabase('MultiChart16x16DB');
              req.onsuccess = finish;
              req.onerror = finish;
              req.onblocked = finish;
            } catch (err) {
              finish();
            }
            setTimeout(finish, 3000);
          });
        }
        localStorage.clear();
        sessionStorage.clear();
        window.location.reload();
      } catch (e) {
        window.location.reload();
      }
    }
  }

  /**
   * Confluence Radar Setup & Realtime Polling
   */
  setupConfluenceRadar() {
    const btnRadar = document.getElementById('btn-open-confluence');
    const modalRadar = document.getElementById('modal-confluence');
    const btnPip = document.getElementById('btn-radar-pip');
    const btnPopout = document.getElementById('btn-radar-popout');
    const selectInd = document.getElementById('radar-indicator-select');
    const selectThresh = document.getElementById('radar-threshold-select');
    const chkAudio = document.getElementById('radar-audio-chk');

    if (btnRadar && modalRadar) {
      btnRadar.addEventListener('click', () => {
        if (window.confluenceRadar.popoutWindow && !window.confluenceRadar.popoutWindow.closed) {
          window.confluenceRadar.popoutWindow.focus();
          this.showToast('რადარი', 'რადარი გახსნილია ცალკე ფანჯარაში ⧉', 'info');
          return;
        }
        this.updateConfluenceModalUI();
        modalRadar.classList.add('open');
      });
    }

    if (btnPip && modalRadar) {
      btnPip.addEventListener('click', () => {
        const isPip = modalRadar.classList.toggle('floating-pip');
        btnPip.textContent = isPip ? '🗖 ცენტრში' : '📌 მცურავი რეჟიმი';
        btnPip.title = isPip ? 'მოდალის ცენტრში დაბრუნება' : 'ჩარტებზე მცურავ რეჟიმში გადაყვანა (Backdrop-ის გარეშე)';
      });
    }

    if (btnPopout) {
      btnPopout.addEventListener('click', () => {
        window.confluenceRadar.openPopoutWindow();
      });
    }

    if (selectInd) {
      selectInd.addEventListener('change', (e) => {
        window.confluenceRadar.targetIndicator = e.target.value;
        this.updateConfluenceModalUI();
      });
    }

    if (selectThresh) {
      selectThresh.addEventListener('change', (e) => {
        window.confluenceRadar.thresholdPct = parseInt(e.target.value);
        this.updateConfluenceModalUI();
      });
    }

    if (chkAudio) {
      chkAudio.addEventListener('change', (e) => {
        window.confluenceRadar.audioAlertEnabled = e.target.checked;
      });
    }

    // Run radar scan every 2 seconds
    setInterval(() => {
      this.pollConfluenceRadar();
    }, 2000);
  }

  pollConfluenceRadar() {
    if (!window.confluenceRadar) return;
    const report = window.confluenceRadar.scanAllCharts();
    if (!report) return;

    // Update Top Navbar Button
    const btnRadar = document.getElementById('btn-open-confluence');
    const summaryText = document.getElementById('radar-summary-text');

    if (btnRadar && summaryText) {
      btnRadar.className = 'radar-pill-btn';
      if (report.consensus === 'full_bullish') {
        btnRadar.classList.add('full-bullish');
        summaryText.textContent = `⚡ ${report.indicator}: ${report.bullishCount}/${report.total} BULL (${report.bullishPct}%) 🔥`;
      } else if (report.consensus === 'full_bearish') {
        btnRadar.classList.add('full-bearish');
        summaryText.textContent = `⚡ ${report.indicator}: ${report.bearishCount}/${report.total} BEAR (${report.bearishPct}%) 🚨`;
      } else if (report.bullishCount > report.bearishCount) {
        btnRadar.classList.add('bullish');
        summaryText.textContent = `Radar: ${report.indicator} ${report.bullishCount}/${report.total} Bull (${report.bullishPct}%)`;
      } else if (report.bearishCount > report.bullishCount) {
        btnRadar.classList.add('bearish');
        summaryText.textContent = `Radar: ${report.indicator} ${report.bearishCount}/${report.total} Bear (${report.bearishPct}%)`;
      } else {
        summaryText.textContent = `Radar: ${report.indicator} Neutral (${report.total})`;
      }
    }

    // If modal is open, update table contents
    const modal = document.getElementById('modal-confluence');
    if (modal && modal.classList.contains('open')) {
      this.updateConfluenceModalUI(report);
    }
  }

  updateConfluenceModalUI(existingReport = null) {
    const report = existingReport || window.confluenceRadar.scanAllCharts();
    if (!report) return;

    const bullScore = document.getElementById('radar-bull-score');
    const bearScore = document.getElementById('radar-bear-score');
    const overallStatus = document.getElementById('radar-overall-status');
    const tableBody = document.getElementById('confluence-table-body');

    if (bullScore) bullScore.textContent = `${report.bullishPct}% (${report.bullishCount}/${report.total})`;
    if (bearScore) bearScore.textContent = `${report.bearishPct}% (${report.bearishCount}/${report.total})`;

    if (overallStatus) {
      if (report.consensus === 'full_bullish') {
        overallStatus.className = 'badge-status bullish';
        overallStatus.textContent = '🔥 100% FULL BULLISH CONSENSUS';
      } else if (report.consensus === 'full_bearish') {
        overallStatus.className = 'badge-status bearish';
        overallStatus.textContent = '🚨 100% FULL BEARISH CONSENSUS';
      } else if (report.bullishPct >= 70) {
        overallStatus.className = 'badge-status bullish';
        overallStatus.textContent = 'STRONG BULLISH MOMENTUM';
      } else if (report.bearishPct >= 70) {
        overallStatus.className = 'badge-status bearish';
        overallStatus.textContent = 'STRONG BEARISH MOMENTUM';
      } else {
        overallStatus.className = 'badge-status neutral';
        overallStatus.textContent = 'MIXED / NEUTRAL CONFLICT';
      }
    }

    if (tableBody) {
      tableBody.innerHTML = '';
      report.details.forEach((row) => {
        const tr = document.createElement('tr');
        const isBull = row.state === 'bullish';
        const isBear = row.state === 'bearish';
        const statusClass = isBull ? 'bullish' : (isBear ? 'bearish' : 'neutral');
        const statusIcon = isBull ? '🟢 Bullish' : (isBear ? '🔴 Bearish' : '⚪ Neutral');

        const safeInterval = this.escapeHtml(row.interval);
        const safeSymbol = this.escapeHtml(row.symbol);
        const safeReason = this.escapeHtml(row.reason);

        tr.innerHTML = `
          <td><strong>${safeInterval}</strong></td>
          <td>${safeSymbol}</td>
          <td><span class="badge-status ${statusClass}">${statusIcon}</span></td>
          <td style="color: var(--text-secondary); font-family: var(--font-mono); font-size: 11px;">${safeReason}</td>
        `;
        tableBody.appendChild(tr);
      });
    }
  }

  escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  toggleCleanMode() {
    if (window.chartManager) {
      window.chartManager.toggleCleanMode();
    }
  }
}

window.app = new AppController();
window.showToast = (title, body, type) => window.app.showToast(title, body, type);

window.addEventListener('DOMContentLoaded', () => {
  window.app.init();
});
