// DOM-Oberfläche (ausschließlich createElement + textContent): Kern mit Kopfleiste, Ansichtswechsel und Layout.
// Weitere Teile: ui-filter-cockpit.js, ui-dialogs.js, ui-manage.js, ui-sidepanel.js, ui-labels.js
import {
  KIND_OPTIONS,
  PRIORITY_LABELS,
  PRIORITY_OPTIONS,
  PROJECT_CATEGORIES,
  PROJECT_PALETTE,
  STATUS_OPTIONS,
  STATUS_SHORT,
  TERM_LABEL,
  classifyLinkUrl,
  createDateInput,
  createEmptyFilter,
  el,
  filterModelAps,
  formatDateDe,
  formatDateTimeDe,
  formatTimeShort,
  getIcsScopeInfo,
  isFilterActive,
  readDateInputIso,
  renderDeadlinesView,
  renderKanbanView,
  renderTimelineView,
  resolveCollisions,
  shorten,
  todayIso,
  updateViewSelection,
} from './ui-common.js';
import { filterCockpitMethods } from './ui-filter-cockpit.js';
import { dialogMethods } from './ui-dialogs.js';
import { manageMethods } from './ui-manage.js';
import { sidePanelMethods } from './ui-sidepanel.js';
import { labelMethods } from './ui-labels.js';

export class InselweltUI {
  constructor(model, scene, actions) {
    this.model = model;
    this.scene = scene;
    this.actions = actions;
    this.legendOpen = false;
    this.manageOpen = false;
    this.manageTab = 'project'; // 'project' | 'phase' | 'ap' | 'route' | 'delete'
    this.selectedNewColor = PROJECT_PALETTE[0].hex;
    this.currentState = { ...scene.state };
    this.activeView = 'inselwelt'; // 'inselwelt' | 'terminliste' | 'kanban' | 'zeitleiste'
    this.timelineZoom = 'quartal';
    this.collapsedProjects = new Set();
    this.collapsedPhases = new Set();
    this._depProjectByAp = new Map();
    this._extrasOpen = false;
    this.elHudTop = document.getElementById('hud-top');
    this.filterOpen = false;
    this.cockpitOpen = false;
    this.icsModalOpen = false;
    this.filter = createEmptyFilter();

    this.elWorldBtn = document.getElementById('btn-world');
    this.elManageBtn = document.getElementById('btn-manage');
    this.elManagePanel = document.getElementById('manage-panel');
    this.elBreadcrumb = document.getElementById('breadcrumb');

    this.elSaveStatus = document.getElementById('save-status');
    this.elBtnSaveFile = document.getElementById('btn-save-file');
    this.elBtnLoadFile = document.getElementById('btn-load-file');
    this.elBtnExportIcs = document.getElementById('btn-export-ics');
    this.elBtnViewWorld = document.getElementById('btn-view-world');
    this.elBtnViewDeadlines = document.getElementById('btn-view-deadlines');
    this.elBtnViewKanban = document.getElementById('btn-view-kanban');
    this.elBtnViewTimeline = document.getElementById('btn-view-timeline');
    this.elBtnCockpit = document.getElementById('btn-cockpit');
    this.elCockpitBadge = document.getElementById('cockpit-badge');
    this.elCockpitPanel = document.getElementById('cockpit-panel');
    this.elIcsBackdrop = document.getElementById('ics-modal-backdrop');
    this.elIcsModal = document.getElementById('ics-modal');
    this.elBtnFilter = document.getElementById('btn-filter');
    this.elFilterBadge = document.getElementById('filter-badge');
    this.elFilterBar = document.getElementById('filter-bar');
    this.elViewOverlay = document.getElementById('view-overlay');
    this.elFileInput = document.getElementById('file-load-input');
    this.elBtnUndo = document.getElementById('btn-undo');
    this.elBtnRedo = document.getElementById('btn-redo');
    this.elBtnBackups = document.getElementById('btn-backups');
    this.elAppModalBackdrop = document.getElementById('app-modal-backdrop');
    this.elAppModal = document.getElementById('app-modal');
    this.appModalOpen = false;

    this.elBtnRoutes = document.getElementById('btn-routes');
    this.elBtnEntfallen = document.getElementById('btn-entfallen');
    this.elBtnPulse = document.getElementById('btn-pulse');
    this.elBtnLegend = document.getElementById('btn-legend');
    this.elLegendPanel = document.getElementById('legend-panel');
    this.elOverlay = document.getElementById('label-overlay');
    this.elTooltip = document.getElementById('hover-tooltip');
    this.elDetailBar = document.getElementById('detail-bar');
    this.elToast = document.getElementById('app-toast');

    this.projectEls = new Map();
    this.phaseEls = new Map();
    this.apEls = new Map();

    this._bindHud();
    this._setupLayoutObservers();
    this.refreshAllFromModel();
  }

  showToast(message, isError = false) {
    // Ein Warnhinweis darf nicht im selben Augenblick von einer Erfolgsmeldung überschrieben werden
    const now = performance.now();
    if (!isError && this._lastErrorToastAt && now - this._lastErrorToastAt < 600) return;
    if (isError) this._lastErrorToastAt = now;
    this.elToast.textContent = message;
    this.elToast.classList.toggle('is-error', isError);
    this.elToast.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.elToast.hidden = true;
    }, 3600);
  }

  setSaveStatus(info) {
    if (!this.elSaveStatus) return;
    if (!info) {
      this.elSaveStatus.textContent = 'Bereit';
      return;
    }
    if (info.backend === 'memory-only') {
      this.elSaveStatus.textContent = 'Speicher gesperrt (Datei nutzen)';
      this.elSaveStatus.classList.add('is-warn');
    } else {
      const t = formatTimeShort(info.at || new Date());
      this.elSaveStatus.textContent = 'Gespeichert ' + t;
      this.elSaveStatus.classList.remove('is-warn');
      // Erinnerung: Browser-Speicher ist kein Backup – regelmäßig als Datei exportieren
      const last = this.actions.getLastFileExport ? this.actions.getLastFileExport() : null;
      const days = last ? Math.floor((Date.now() - last.getTime()) / 86400000) : null;
      const needsHint = info.backend !== 'file' && (days === null || days >= 7);
      this.elSaveStatus.classList.toggle('is-hint', needsHint);
      this.elSaveStatus.title = needsHint
        ? (days === null ? 'Noch nie als Datei exportiert – ⋯ › JSON exportieren (⌘S)' : 'Letzter Datei-Export vor ' + days + ' Tagen – ⋯ › JSON exportieren (⌘S)')
        : '';
      if (needsHint) this.elSaveStatus.textContent = 'Gespeichert ' + t + ' · Datei-Export empfohlen';
    }
  }

  setHistoryState(canUndo, canRedo) {
    if (this.elBtnUndo) this.elBtnUndo.disabled = !canUndo;
    if (this.elBtnRedo) this.elBtnRedo.disabled = !canRedo;
  }

  undo() {
    if (this.actions.undo()) this.showToast('Rückgängig gemacht.');
    else this.showToast('Nichts zum Rückgängigmachen.');
  }

  redo() {
    if (this.actions.redo()) this.showToast('Wiederholt.');
    else this.showToast('Nichts zum Wiederholen.');
  }

  refreshAllFromModel() {
    this._buildLegend();
    this._buildOverlayElements();
    this._renderManagePanel();
    this._renderFilterBar();
    this._renderCockpit();
    this._applyFilterEffects();
    this._renderBreadcrumb(this.currentState);
    this._renderDetailBar(this.currentState);
  }

  _bindHud() {
    this.elWorldBtn.addEventListener('click', () => {
      if (this.activeView !== 'inselwelt') this.switchView('inselwelt');
      this.scene.goToWorld();
    });

    const viewBtns = [this.elBtnViewWorld, this.elBtnViewDeadlines, this.elBtnViewKanban, this.elBtnViewTimeline];
    for (const btn of viewBtns) {
      if (!btn) continue;
      btn.addEventListener('click', () => this.switchView(btn.dataset.view));
    }

    if (this.elBtnFilter) {
      this.elBtnFilter.addEventListener('click', () => {
        this.setFilterOpen(!this.filterOpen);
      });
    }

    if (this.elBtnCockpit) {
      this.elBtnCockpit.addEventListener('click', () => {
        this.setCockpitOpen(!this.cockpitOpen);
      });
    }

    if (this.elBtnExportIcs) {
      this.elBtnExportIcs.addEventListener('click', () => {
        this.openIcsModal();
      });
    }

    if (this.elIcsBackdrop) {
      this.elIcsBackdrop.addEventListener('click', (ev) => {
        if (ev.target === this.elIcsBackdrop) this.closeIcsModal();
      });
    }

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && this._overflowOpen) {
        this._overflowOpen = false;
        const m = document.getElementById('detail-overflow-menu');
        if (m) m.hidden = true;
        const b = document.getElementById('detail-overflow-btn');
        if (b) b.setAttribute('aria-expanded', 'false');
      }
      if (ev.key === 'Escape' && this.icsModalOpen) {
        this.closeIcsModal();
      }
    });

    document.addEventListener('pointerdown', (ev) => {
      if (!this._overflowOpen) return;
      const m = document.getElementById('detail-overflow-menu');
      const b = document.getElementById('detail-overflow-btn');
      if ((m && m.contains(ev.target)) || (b && b.contains(ev.target))) return;
      this._overflowOpen = false;
      if (m) m.hidden = true;
      if (b) b.setAttribute('aria-expanded', 'false');
    }, true);

    this.elManageBtn.addEventListener('click', () => {
      this.setManageOpen(!this.manageOpen);
    });

    // Einträge (Checkliste, Verlauf, Links, Entscheidungen) per Klick auf volle Länge aufklappen
    this._expandedEntries = new Set();
    this.elDetailBar.addEventListener('click', (ev) => {
      const t = ev.target;
      if (!(t instanceof Element)) return;
      const item = t.closest('[data-entry-key]');
      if (!item || t.closest('button, input, a, select, textarea, label')) return;
      const key = item.dataset.entryKey;
      const open = !item.classList.contains('is-expanded');
      item.classList.toggle('is-expanded', open);
      if (open) this._expandedEntries.add(key); else this._expandedEntries.delete(key);
    });

    // Verwalten-Panel schließt bei Klick außerhalb (Menü, Datumsauswahl und Dialoge zählen als „innen“)
    document.addEventListener('pointerdown', (ev) => {
      if (!this.manageOpen) return;
      const t = ev.target;
      if (!(t instanceof Element)) return;
      if (this.elManagePanel.contains(t)) return;
      if (t.closest('#hud-more-menu, #btn-hud-more, #dp-popover, .modal-backdrop, #app-toast')) return;
      this.setManageOpen(false);
    }, true);

    // Linkes ⋯-Menü der Kopfleiste
    this.elHudMoreBtn = document.getElementById('btn-hud-more');
    this.elHudMoreMenu = document.getElementById('hud-more-menu');
    this.elHudFilterDot = document.getElementById('hud-filter-dot');
    const setHudMenu = (open) => {
      this._hudMenuOpen = Boolean(open);
      if (this.elHudMoreMenu) this.elHudMoreMenu.hidden = !this._hudMenuOpen;
      if (this.elHudMoreBtn) {
        this.elHudMoreBtn.setAttribute('aria-expanded', this._hudMenuOpen ? 'true' : 'false');
        this.elHudMoreBtn.classList.toggle('active', this._hudMenuOpen);
      }
      if (this._hudMenuOpen) this._syncHudMenuState();
      else this._hideMenuHelp();
    };
    this._setHudMenu = setHudMenu;
    this._bindMenuHelp();
    if (this.elHudMoreBtn) {
      this.elHudMoreBtn.addEventListener('click', (ev) => { ev.stopPropagation(); setHudMenu(!this._hudMenuOpen); });
    }
    if (this.elHudMoreMenu) {
      this.elHudMoreMenu.addEventListener('click', (ev) => {
        const item = ev.target.closest('.hmm-item');
        if (!item) return;
        // Panels/Dialoge öffnende Aktionen schließen das Menü; Umschalter bleiben offen und zeigen den neuen Status
        const closes = ['btn-manage', 'btn-filter', 'btn-cockpit', 'btn-world', 'btn-export-ics', 'btn-save-file', 'btn-load-file', 'btn-legend', 'btn-backups'];
        if (closes.includes(item.id)) setHudMenu(false);
        else setTimeout(() => this._syncHudMenuState(), 0);
      });
    }
    if (this.elHudFilterDot) {
      this.elHudFilterDot.addEventListener('click', () => { this.elBtnFilter.click(); });
    }
    document.addEventListener('pointerdown', (ev) => {
      if (!this._hudMenuOpen) return;
      if (this.elHudMoreMenu && this.elHudMoreMenu.contains(ev.target)) return;
      if (this.elHudMoreBtn && this.elHudMoreBtn.contains(ev.target)) return;
      setHudMenu(false);
    }, true);
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && this._hudMenuOpen) setHudMenu(false);
    });

    if (this.elBtnUndo) this.elBtnUndo.addEventListener('click', () => this.undo());
    if (this.elBtnRedo) this.elBtnRedo.addEventListener('click', () => this.redo());
    if (this.elBtnBackups) this.elBtnBackups.addEventListener('click', () => this.openBackupsModal());
    if (this.elAppModalBackdrop) {
      this.elAppModalBackdrop.addEventListener('pointerdown', (ev) => {
        if (ev.target === this.elAppModalBackdrop) this.closeAppModal();
      });
    }
    this._bindShortcuts();

    this.elBtnSaveFile.addEventListener('click', async () => {
      const res = await this.actions.saveFile();
      if (res && res.ok) {
        this.showToast('Stand gespeichert: ' + res.filename);
      }
    });

    this.elBtnLoadFile.addEventListener('click', () => {
      this.elFileInput.value = '';
      this.elFileInput.click();
    });

    this.elFileInput.addEventListener('change', async () => {
      const file = this.elFileInput.files && this.elFileInput.files[0];
      if (!file) return;
      let text;
      try {
        text = await file.text();
      } catch (_) {
        this.showToast('Datei konnte nicht gelesen werden.', true);
        return;
      }
      const preview = this.actions.previewImport(text);
      if (!preview.ok) {
        this.showToast('Laden fehlgeschlagen: ' + preview.error, true);
        return;
      }
      this.confirmImport(file.name, preview, async () => {
        const res = await this.actions.loadFileText(text);
        if (res.ok) {
          this.showToast('Stand erfolgreich geladen (' + file.name + ')');
        } else {
          this.showToast('Laden fehlgeschlagen: ' + res.error, true);
        }
      });
    });

    this.elBtnRoutes.addEventListener('click', () => {
      const next = !this.scene.state.showTradeRoutes;
      this.scene.setShowTradeRoutes(next);
      this.elBtnRoutes.setAttribute('aria-pressed', String(next));
      this.elBtnRoutes.classList.toggle('active', next);
    });

    this.elBtnEntfallen.addEventListener('click', () => {
      const next = !this.scene.state.hideEntfallen;
      this.scene.setHideEntfallen(next);
      this.elBtnEntfallen.setAttribute('aria-pressed', String(next));
      this.elBtnEntfallen.classList.toggle('active', next);
      this._applyFilterEffects();
    });

    this.elBtnPulse.addEventListener('click', () => {
      const next = !this.scene.state.pulseOff;
      this.scene.setPulseOff(next);
      this.elBtnPulse.setAttribute('aria-pressed', String(next));
      this.elBtnPulse.classList.toggle('active', next);
    });

    this.elBtnLegend.addEventListener('click', () => {
      this.legendOpen = !this.legendOpen;
      this.elBtnLegend.setAttribute('aria-expanded', String(this.legendOpen));
      this.elBtnLegend.classList.toggle('active', this.legendOpen);
      this.elLegendPanel.hidden = !this.legendOpen;
    });
  }

  switchView(viewName) {
    if (!['inselwelt', 'terminliste', 'kanban', 'zeitleiste'].includes(viewName)) return;
    this.activeView = viewName;
    const tabs = [this.elBtnViewWorld, this.elBtnViewDeadlines, this.elBtnViewKanban, this.elBtnViewTimeline];
    for (const btn of tabs) {
      if (!btn) continue;
      const isAct = btn.dataset.view === viewName;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    }
    const is2D = viewName !== 'inselwelt';
    // Verdeckte 3D-Welt nicht weiter animieren und zeichnen
    if (this.scene.setPaused) this.scene.setPaused(is2D);
    if (this.elViewOverlay) this.elViewOverlay.hidden = !is2D;
    if (this.elOverlay) this.elOverlay.hidden = is2D;
    // Auswahl-Synchronisation: aktuelle 3D-Auswahl als maßgebliche Auswahl übernehmen
    this.currentState = { ...this.scene.state };
    const sel = this._currentSelection();
    if (is2D) {
      this.elTooltip.hidden = true;
      if (viewName === 'zeitleiste' && sel) {
        // Eingeklappte Eltern des ausgewählten Objekts aufklappen, damit die Zeile sichtbar ist
        if (sel.projectId) this.collapsedProjects.delete(sel.projectId);
        if (sel.apId && sel.phaseId) this.collapsedPhases.delete(sel.phaseId);
      }
      this._renderActive2DView();
      if (sel) this._scrollSelectionIntoView(sel);
    } else if (sel) {
      // Zurück in die Inselwelt: Kamera auf das ausgewählte Objekt ausrichten
      if (sel.apId) this.scene.focusAp(sel.apId);
      else if (sel.phaseId) this.scene.focusPhase(sel.phaseId);
      else if (sel.projectId) this.scene.focusIsland(sel.projectId);
    }
    this._syncOverlayBounds();
  }

  _currentSelection() {
    const st = this.scene.state;
    if (st.selectedApId && this.model.apById.has(st.selectedApId)) {
      const ap = this.model.apById.get(st.selectedApId);
      return { apId: ap.id, phaseId: ap.phaseId, projectId: ap.projectId };
    }
    if (st.selectedPhaseId && this.model.phaseById.has(st.selectedPhaseId)) {
      const ph = this.model.phaseById.get(st.selectedPhaseId);
      return { apId: null, phaseId: ph.id, projectId: ph.projectId || st.selectedProjectId };
    }
    if (st.selectedProjectId && this.model.projectById.has(st.selectedProjectId)) {
      return { apId: null, phaseId: null, projectId: st.selectedProjectId };
    }
    return null;
  }

  _scrollSelectionIntoView(sel) {
    const root = this.elViewOverlay;
    if (!root) return;
    let node = null;
    if (this.activeView === 'zeitleiste') {
      if (sel.apId) node = root.querySelector('.tl-ap-row[data-ap-id="' + CSS.escape(sel.apId) + '"]');
      else if (sel.phaseId) node = root.querySelector('.tl-phase-row[data-phase-id="' + CSS.escape(sel.phaseId) + '"]');
      else if (sel.projectId) node = root.querySelector('.tl-proj-row[data-proj-id="' + CSS.escape(sel.projectId) + '"]');
    } else if (sel.apId) {
      node = root.querySelector('[data-ap-id="' + CSS.escape(sel.apId) + '"]');
    } else {
      // Terminliste/Kanban kennen nur AP-Karten: erste Karte des gewählten Projekts/der Phase ansteuern
      const ids = new Set(this.model.allAps.filter((a) => (sel.phaseId ? a.phaseId === sel.phaseId : a.projectId === sel.projectId)).map((a) => a.id));
      node = [...root.querySelectorAll('[data-ap-id]')].find((n) => ids.has(n.getAttribute('data-ap-id'))) || null;
      if (node) {
        for (const n of root.querySelectorAll('[data-ap-id]')) if (ids.has(n.getAttribute('data-ap-id'))) n.classList.add('is-selected');
      }
    }
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
  }

  setFilterOpen(open) {
    this.filterOpen = Boolean(open);
    if (this.elFilterBar) this.elFilterBar.hidden = !this.filterOpen;
    if (this.elBtnFilter) {
      this.elBtnFilter.setAttribute('aria-expanded', String(this.filterOpen));
      this.elBtnFilter.classList.toggle('active', this.filterOpen || isFilterActive(this.filter));
    }
    if (this.filterOpen) {
      this._renderFilterBar();
      const inp = document.getElementById('filter-query');
      if (inp) inp.focus();
    }
    this._syncOverlayBounds();
  }

  _setupLayoutObservers() {
    this.elHudLeft = this.elHudTop ? this.elHudTop.querySelector('.hud-left') : null;
    this.elHudCenter = this.elHudTop ? this.elHudTop.querySelector('.hud-center') : null;
    this.elHudRight = this.elHudTop ? this.elHudTop.querySelector('.hud-right') : null;
    const update = () => this._updateHudLayout();
    window.addEventListener('resize', update);
    if (typeof ResizeObserver === 'function') {
      this._ro = new ResizeObserver(update);
      if (this.elHudTop) this._ro.observe(this.elHudTop);
      if (this.elHudLeft) this._ro.observe(this.elHudLeft);
      if (this.elFilterBar) this._ro.observe(this.elFilterBar);
    }
    this._updateHudLayout();
    requestAnimationFrame(update);
  }

  _measureGroupNaturalWidth(groupEl) {
    if (!groupEl) return 0;
    const cs = getComputedStyle(groupEl);
    const gap = parseFloat(cs.columnGap || cs.gap || '6') || 6;
    let total = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    let visible = 0;
    for (const child of groupEl.children) {
      if (child.hidden) continue;
      const ccs = getComputedStyle(child);
      if (ccs.display === 'none') continue;
      const w = Math.ceil(child.getBoundingClientRect().width);
      if (w > 0) {
        total += w;
        visible++;
      }
    }
    if (visible > 1) total += gap * (visible - 1);
    return Math.ceil(total);
  }

  _syncHudMenuState() {
    const menu = this.elHudMoreMenu;
    if (!menu) return;
    const st = this.scene ? this.scene.state : {};
    const set = (id, on) => {
      const b = document.getElementById(id);
      if (!b) return;
      b.classList.toggle('is-on', Boolean(on));
      if (b.getAttribute('role') === 'menuitemcheckbox') b.setAttribute('aria-checked', on ? 'true' : 'false');
    };
    set('btn-routes', st.showTradeRoutes);
    set('btn-pulse', st.pulseOff);
    set('btn-entfallen', st.hideEntfallen);
    set('btn-legend', this.legendOpen);
    set('btn-manage', this.manageOpen);
    set('btn-filter', this.filterOpen);
    set('btn-cockpit', this.cockpitOpen);
    set('btn-menu-help', this.menuHelpOn);
    const active = this._countActiveFilters ? this._countActiveFilters() > 0 : Boolean(this.elFilterBadge && !this.elFilterBadge.hidden);
    if (this.elHudFilterDot) this.elHudFilterDot.hidden = !active;
    if (this.elHudMoreBtn) this.elHudMoreBtn.classList.toggle('has-filter', active);
  }

  // ---------- Menü-Hilfe: Erklärung beim Überfahren eines Menüpunkts (abschaltbar, Standard: an) ----------
  _bindMenuHelp() {
    const KEY = '3d-project-planning.menuHelp';
    try { this.menuHelpOn = window.localStorage.getItem(KEY) !== 'off'; } catch (_) { this.menuHelpOn = true; }
    this.elMenuHelpTip = document.getElementById('menu-help-tip');
    const menu = this.elHudMoreMenu;
    if (!menu || !this.elMenuHelpTip) return;
    let timer = null;
    let current = null;
    const show = (item) => {
      clearTimeout(timer);
      if (!this.menuHelpOn || !item || !item.dataset.help) { this._hideMenuHelp(); return; }
      current = item;
      timer = setTimeout(() => {
        if (current !== item || !this._hudMenuOpen) return;
        const tip = this.elMenuHelpTip;
        tip.textContent = item.dataset.help;
        tip.hidden = false;
        const mr = menu.getBoundingClientRect();
        const ir = item.getBoundingClientRect();
        const tr = tip.getBoundingClientRect();
        const top = Math.max(8, Math.min(window.innerHeight - tr.height - 8, ir.top + ir.height / 2 - tr.height / 2));
        let left = mr.right + 10;
        if (left + tr.width > window.innerWidth - 8) left = Math.max(8, mr.left - tr.width - 10);
        tip.style.transform = 'translate(' + Math.round(left) + 'px,' + Math.round(top) + 'px)';
      }, 280);
    };
    menu.addEventListener('pointerover', (ev) => {
      const item = ev.target instanceof Element ? ev.target.closest('.hmm-item[data-help]') : null;
      if (item !== current) show(item);
    });
    menu.addEventListener('pointerleave', () => { current = null; this._hideMenuHelp(); });
    menu.addEventListener('focusin', (ev) => {
      const item = ev.target instanceof Element ? ev.target.closest('.hmm-item[data-help]') : null;
      show(item);
    });
    this._hideMenuHelp = () => {
      clearTimeout(timer);
      current = null;
      if (this.elMenuHelpTip) this.elMenuHelpTip.hidden = true;
    };
    const btn = document.getElementById('btn-menu-help');
    if (btn) {
      btn.addEventListener('click', () => {
        this.menuHelpOn = !this.menuHelpOn;
        try { window.localStorage.setItem(KEY, this.menuHelpOn ? 'on' : 'off'); } catch (_) { /* ignore */ }
        this._syncHudMenuState();
        if (this.menuHelpOn) show(btn); else this._hideMenuHelp();
      });
    }
  }

  _hideMenuHelp() {
    if (this.elMenuHelpTip) this.elMenuHelpTip.hidden = true;
  }

  _updateHudLayout() {
    // Einzige einzeilige Kopfleiste: keine Umbruchlogik mehr
    if (false && this.elHudTop && this.elHudLeft && this.elHudCenter && this.elHudRight) {
      const avail = this.elHudTop.clientWidth || Math.max(320, (window.innerWidth || 1280) - 28);
      const leftNeed = this._measureGroupNaturalWidth(this.elHudLeft);
      const centerNeed = this._measureGroupNaturalWidth(this.elHudCenter);
      const rightNeed = this._measureGroupNaturalWidth(this.elHudRight);
      const HYST = 16;
      const wasCenter = this.elHudTop.classList.contains('hud-wrap-center');
      const wasRight = this.elHudTop.classList.contains('hud-wrap-right');
      const needAll = leftNeed + centerNeed + rightNeed + 20;
      const needLR = leftNeed + Math.min(rightNeed, 520) + 12;
      const wrapRight = wasRight ? (needLR > avail - HYST) : (needLR > avail);
      const wrapCenter = wrapRight || (wasCenter ? (needAll > avail - HYST) : (needAll > avail));
      this.elHudTop.classList.toggle('hud-wrap-center', wrapCenter);
      this.elHudTop.classList.toggle('hud-wrap-right', wrapRight);
    }
    this._updateCssOffsets();
  }

  _updateCssOffsets() {
    if (this.elHudTop) {
      const r = this.elHudTop.getBoundingClientRect();
      const h = Math.ceil(r.bottom + 8);
      document.documentElement.style.setProperty('--hud-height', h + 'px');
    }
    if (this.elFilterBar && !this.elFilterBar.hidden) {
      const fr = this.elFilterBar.getBoundingClientRect();
      document.documentElement.style.setProperty('--filter-height', Math.ceil(fr.height + 8) + 'px');
    } else {
      document.documentElement.style.setProperty('--filter-height', '0px');
    }
  }

  _syncOverlayBounds() {
    if (!this.elViewOverlay) return;
    const dlList = this.elViewOverlay.querySelector('.deadline-list');
    const dlTop = dlList ? dlList.scrollTop : 0;
    const tlScroll = this.elViewOverlay.querySelector('.tl-scroll');
    const tlTop = tlScroll ? tlScroll.scrollTop : 0;
    const tlLeft = tlScroll ? tlScroll.scrollLeft : 0;
    const kbScrolls = [];
    for (const b of this.elViewOverlay.querySelectorAll('.kanban-col-body')) kbScrolls.push([b, b.scrollTop]);

    this.elViewOverlay.classList.toggle('has-filter-bar', this.filterOpen);
    this.elViewOverlay.classList.toggle('has-detail-bar', !this.elDetailBar.hidden);
    if (this.elCockpitPanel) this.elCockpitPanel.classList.toggle('has-detail-bar', !this.elDetailBar.hidden);
    const spOpen = !this.elDetailBar.hidden;
    const spCollapsed = spOpen && Boolean(this.detailBarCollapsed);
    for (const elm of [this.elViewOverlay, this.elCockpitPanel, document.getElementById('legend-panel'), this.elFilterBar]) {
      if (!elm) continue;
      elm.classList.toggle('sp-open', spOpen && !spCollapsed);
      elm.classList.toggle('sp-collapsed', spCollapsed);
    }
    this._updateCssOffsets();

    // 3D-Ansicht auf den Bereich links vom geöffneten Seitenpanel zentrieren
    if (this.scene && this.scene.setViewInsetRight) {
      let inset = 0;
      if (spOpen && !spCollapsed && this.activeView === 'inselwelt' && window.innerWidth > 820) {
        const r = this.elDetailBar.getBoundingClientRect();
        if (r.width > 0) inset = Math.max(0, window.innerWidth - r.left);
      }
      this.scene.setViewInsetRight(inset);
    }

    if (dlList && dlTop > 0) dlList.scrollTop = dlTop;
    if (tlScroll) {
      if (tlTop > 0) tlScroll.scrollTop = tlTop;
      if (tlLeft > 0) tlScroll.scrollLeft = tlLeft;
    }
    for (const [b, st] of kbScrolls) { if (st > 0) b.scrollTop = st; }
  }

  onStateChange(st) {
    this.currentState = st;
    this._renderBreadcrumb(st);
    this._renderDetailBar(st);
    this.elWorldBtn.disabled = st.level === 'world';
  }

  _renderBreadcrumb(st) {
    this.elBreadcrumb.replaceChildren();
    const parts = [
      el('button', {
        type: 'button',
        className: 'crumb-btn' + (st.level === 'world' ? ' is-current' : ''),
        text: 'Welt',
        onClick: () => this.scene.goToWorld(),
      }),
    ];

    if (st.selectedProjectId) {
      const p = this.model.projectById.get(st.selectedProjectId);
      if (p) {
        parts.push(el('span', { className: 'crumb-sep', text: '›' }));
        parts.push(el('button', {
          type: 'button',
          className: 'crumb-btn' + (st.level === 'island' ? ' is-current' : ''),
          text: p.shortName,
          onClick: () => this.scene.focusIsland(p.id),
        }));
      }
    }

    if (st.selectedPhaseId) {
      const ph = this.model.phaseById.get(st.selectedPhaseId);
      if (ph) {
        parts.push(el('span', { className: 'crumb-sep', text: '›' }));
        parts.push(el('button', {
          type: 'button',
          className: 'crumb-btn' + (!st.selectedApId ? ' is-current' : ''),
          text: ph.shortName,
          onClick: () => this.scene.focusPhase(ph.id),
        }));
      }
    }

    this._syncOverlayBounds();
    if (st.selectedApId) {
      const ap = this.model.apById.get(st.selectedApId);
      if (ap) {
        parts.push(el('span', { className: 'crumb-sep', text: '›' }));
        parts.push(el('span', { className: 'crumb-leaf', text: shorten(ap.name, 30) }));
      }
    }

    this.elBreadcrumb.append(...parts);
    this._updateHudLayout();
  }
}

// Methoden der Teilmodule an die Klasse hängen (gleiches Verhalten wie zuvor, nur übersichtlicher verteilt)
Object.assign(InselweltUI.prototype, filterCockpitMethods, dialogMethods, manageMethods, sidePanelMethods, labelMethods);
