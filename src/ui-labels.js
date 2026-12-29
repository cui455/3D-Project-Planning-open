// Legende, 2D-Beschriftungen über der 3D-Welt und Hover-Tooltip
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

export const labelMethods = {
  // --- Legende ---
  _buildLegend() {
    this.elLegendPanel.replaceChildren();
    const secProjects = el('div', { className: 'legend-section' },
      el('div', { className: 'legend-title', text: 'Inseln (Projekte)' }),
      ...this.model.projects.map((p) => {
        const dot = el('span', { className: 'swatch' });
        dot.style.backgroundColor = p.color;
        return el('div', { className: 'legend-row' }, dot, el('span', { text: p.shortName }));
      })
    );

    const makeSwatch = (cls) => el('span', { className: 'swatch ' + cls });
    const secBuildings = el('div', { className: 'legend-section' },
      el('div', { className: 'legend-title', text: 'Gebäude & Fristen' }),
      el('div', { className: 'legend-row' }, makeSwatch('sw-offen'), el('span', { text: 'Fundament = Offen' })),
      el('div', { className: 'legend-row' }, makeSwatch('sw-wip'), el('span', { text: 'Baustelle/Kran = In Arbeit' })),
      el('div', { className: 'legend-row' }, makeSwatch('sw-done'), el('span', { text: 'Gebäude + Fahne = Erledigt' })),
      el('div', { className: 'legend-row' }, makeSwatch('sw-entf'), el('span', { text: 'Blasse Platte = Entfallen' })),
      el('div', { className: 'legend-row' }, makeSwatch('sw-yellow'), el('span', { text: 'Gelber Marker = Fällig in 0–7 Tagen' })),
      el('div', { className: 'legend-row' }, makeSwatch('sw-red'), el('span', { text: 'Rote Bake = Überfällig (2,4 s Puls)' })),
      el('div', { className: 'legend-row' }, makeSwatch('sw-prio'), el('span', { text: 'Silberne Krone = Priorität: Hoch' })),
      el('div', { className: 'legend-row' }, makeSwatch('sw-ms'), el('span', { text: 'Gold-Obelisk = Meilenstein (◆)' })),
      el('div', { className: 'legend-row' }, makeSwatch('sw-blk'), el('span', { text: 'Oranger Warnring = Blockiert / Abhängigkeit' }))
    );

    const secNav = el('div', { className: 'legend-section' },
      el('div', { className: 'legend-title', text: 'Bedienung & iCloud' }),
      el('div', { className: 'legend-hint', text: 'Klick auf Insel, Phase oder Gebäude öffnet das Seitenpanel rechts. Über „JSON exportieren“ sicherst du deinen Stand als Datei.' })
    );

    this.elLegendPanel.append(secProjects, secBuildings, secNav);
  },

  // --- 2D-Projektions-Schilder ---
  _buildOverlayElements() {
    if (!this._labelWheelBound) {
      // Zoomen per Mausrad soll auch über einem Schild funktionieren
      this._labelWheelBound = true;
      this.elOverlay.addEventListener('wheel', (ev) => {
        const canvas = this.scene && this.scene.renderer && this.scene.renderer.domElement;
        if (!canvas) return;
        ev.preventDefault();
        canvas.dispatchEvent(new WheelEvent('wheel', {
          deltaX: ev.deltaX, deltaY: ev.deltaY, deltaZ: ev.deltaZ, deltaMode: ev.deltaMode,
          clientX: ev.clientX, clientY: ev.clientY, screenX: ev.screenX, screenY: ev.screenY,
          ctrlKey: ev.ctrlKey, shiftKey: ev.shiftKey, altKey: ev.altKey, metaKey: ev.metaKey,
          bubbles: true, cancelable: true,
        }));
      }, { passive: false });
    }
    this.elOverlay.replaceChildren();
    this.projectEls.clear();
    this.phaseEls.clear();
    this.apEls.clear();

    for (const p of this.model.projects) {
      const dot = el('span', { className: 'pill-dot' });
      dot.style.backgroundColor = p.color;

      const badges = [];
      if (p.summary.ueberfaellig > 0) {
        badges.push(el('span', { className: 'pill-badge badge-red', text: p.summary.ueberfaellig + ' überf.' }));
      }
      if (p.summary.bald > 0) {
        badges.push(el('span', { className: 'pill-badge badge-yellow', text: p.summary.bald + ' bald' }));
      }

      const btn = el('button', {
        type: 'button',
        className: 'map-label label-project',
        'data-project-id': p.id,
        onClick: () => this.scene.focusIsland(p.id),
      },
        dot,
        el('span', { className: 'pill-name', text: p.shortName }),
        el('span', { className: 'pill-progress', text: p.summary.done + '/' + p.summary.total }),
        ...badges
      );
      btn.style.borderColor = p.color;
      btn.hidden = true;
      this.elOverlay.appendChild(btn);
      this.projectEls.set(p.id, btn);

      for (const ph of p.phases) {
        const phBtn = el('button', {
          type: 'button',
          className: 'map-label label-phase' + (ph.kind === 'side' ? ' is-side' : '') + (ph.kind === 'entfallen' ? ' is-entfallen' : ''),
          'data-phase-id': ph.id,
          onClick: () => this.scene.focusPhase(ph.id),
        },
          el('span', { className: 'pill-name', text: ph.shortName }),
          el('span', { className: 'pill-progress', text: ph.summary.done + '/' + ph.summary.total })
        );
        phBtn.hidden = true;
        this.elOverlay.appendChild(phBtn);
        this.phaseEls.set(ph.id, phBtn);

        for (const ap of ph.aps) {
          const apDot = el('span', { className: 'pill-dot dot-' + (ap.termState || ap.status || 'offen') });
          const apBtn = el('button', {
            type: 'button',
            className: 'map-label label-ap',
            'data-ap-id': ap.id,
            onClick: () => this.scene.focusAp(ap.id),
          },
            apDot,
            el('span', { className: 'pill-name', text: shorten(ap.name, 26) })
          );
          apBtn.hidden = true;
          this.elOverlay.appendChild(apBtn);
          this.apEls.set(ap.id, apBtn);
        }
      }
    }
  },

  onHoverAp(ap, clientX, clientY) {
    if (!ap) {
      this.elTooltip.hidden = true;
      return;
    }
    this.elTooltip.hidden = false;
    this.elTooltip.replaceChildren(
      el('div', { className: 'tip-title', text: ap.name }),
      el('div', {
        className: 'tip-meta',
        text: [
          STATUS_SHORT[ap.status] || ap.status,
          ap.due ? 'Termin ' + formatDateDe(ap.due) : '',
          ap.isMilestone ? '◆ Meilenstein' : '',
          ap.priority ? 'Prio: ' + (PRIORITY_LABELS[ap.priority] || ap.priority) : '',
          ap.isBlockedEffective ? '⛔ Blockiert' : '',
          ap.checklistTotal ? '✓ ' + ap.checklistDone + '/' + ap.checklistTotal : '',
        ].filter(Boolean).join(' · '),
      })
    );
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const left = Math.min(vw - 260, Math.max(12, clientX + 14));
    const top = Math.min(vh - 80, Math.max(12, clientY - 12));
    this.elTooltip.style.left = left + 'px';
    this.elTooltip.style.top = top + 'px';
  },

  _applyLabelSet(map, items, minY, maxY, vw, onPrepare) {
    const activeIds = new Set();
    const visibleItems = [];
    for (const item of items) {
      if (!item.visible) continue;
      const id = item.id;
      const node = map.get(id);
      if (!node) continue;
      activeIds.add(id);
      if (node.hidden) node.hidden = false;
      if (onPrepare) onPrepare(node, item);
      visibleItems.push({ el: node, x: item.x, y: item.y });
    }
    for (const [id, node] of map.entries()) {
      if (!activeIds.has(id) && !node.hidden) {
        node.hidden = true;
      }
    }
    if (visibleItems.length === 0) return;
    for (const b of resolveCollisions(visibleItems, minY, maxY, vw)) {
      // Ganzzahlige Pixelposition (kein Subpixel-Shifting); Transform nur bei echter Änderung anfassen
      const rx = Math.round(b.x - b.w * 0.5);
      const ry = Math.round(b.y - b.h * 0.5);
      const el = b.it.el;
      if (el._lastRx !== rx || el._lastRy !== ry) {
        el._lastRx = rx;
        el._lastRy = ry;
        el.style.transform = 'translate3d(' + rx + 'px,' + ry + 'px,0)';
      }
    }
  },

  updateLabels({ projects, phases, aps }) {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const detailH = 24; // Seitenpanel liegt rechts, unten bleibt frei
    const maxY = vh - detailH;
    const minY = 64;

    this._applyLabelSet(
      this.projectEls,
      projects.map((p) => ({ id: p.project.id, x: p.x, y: p.y, visible: p.visible })),
      minY, maxY, vw
    );

    const filteredPhases = this.currentState.level === 'detail'
      ? []
      : phases.map((p) => ({ id: p.phase.id, x: p.x, y: p.y, visible: p.visible }));
    this._applyLabelSet(this.phaseEls, filteredPhases, minY, maxY, vw);

    this._applyLabelSet(
      this.apEls,
      aps.map((a) => ({ id: a.ap.id, x: a.x, y: a.y, visible: a.visible })),
      minY, maxY, vw,
      (node, item) => node.classList.toggle('is-selected', item.id === this.currentState.selectedApId)
    );
  },
};
