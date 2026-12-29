// Suche & Filter, 2D-Ansichten (Terminliste, Kanban, Zeitleiste) und Cockpit „Heute & 7 Tage“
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

export const filterCockpitMethods = {
  _renderFilterBar() {
    if (!this.elFilterBar) return;
    const activeFocusId = document.activeElement ? document.activeElement.id : null;
    const activeSelStart = activeFocusId === 'filter-query' ? document.activeElement.selectionStart : null;
    const { matched, total } = filterModelAps(this.model, this.filter, this.scene.state.hideEntfallen);

    const inpQuery = el('input', {
      id: 'filter-query',
      type: 'search',
      className: 'filter-input',
      value: this.filter.query,
      placeholder: 'Suchen (AP, Notiz, Checkliste, Projekt, Phase)…',
      'aria-label': 'Freitextsuche',
    });
    inpQuery.addEventListener('input', () => {
      this.filter.query = inpQuery.value;
      this._applyFilterEffects();
    });

    const selProj = el('select', { id: 'filter-project', className: 'filter-select', 'aria-label': 'Projekt filtern' },
      el('option', { value: '', text: 'Alle Projekte' }),
      ...this.model.projects.map((p) => el('option', { value: p.id, text: p.shortName }))
    );
    selProj.value = this.filter.projectId;
    selProj.addEventListener('change', () => {
      this.filter.projectId = selProj.value;
      this._applyFilterEffects();
    });

    const selCat = el('select', { id: 'filter-category', className: 'filter-select', 'aria-label': 'Kategorie filtern' },
      el('option', { value: '', text: 'Alle Kategorien' }),
      ...this.model.getCategories().map((c) => el('option', { value: c, text: c }))
    );
    selCat.value = this.filter.category || '';
    selCat.addEventListener('change', () => {
      this.filter.category = selCat.value;
      this._applyFilterEffects();
    });

    const selStatus = el('select', { id: 'filter-status', className: 'filter-select', 'aria-label': 'Status filtern' },
      el('option', { value: '', text: 'Alle Status' }),
      el('option', { value: 'active', text: 'Nur aktive (Offen + In Arbeit)' }),
      el('option', { value: 'offen', text: 'Offen' }),
      el('option', { value: 'in_arbeit', text: 'In Arbeit' }),
      el('option', { value: 'erledigt', text: 'Erledigt' }),
      el('option', { value: 'entfallen', text: 'Entfallen' })
    );
    selStatus.value = this.filter.status;
    selStatus.addEventListener('change', () => {
      this.filter.status = selStatus.value;
      this._applyFilterEffects();
    });

    const selPrio = el('select', { id: 'filter-priority', className: 'filter-select', 'aria-label': 'Priorität filtern' },
      el('option', { value: '', text: 'Alle Prioritäten' }),
      el('option', { value: 'hoch', text: 'Hoch' }),
      el('option', { value: 'mittel', text: 'Mittel' }),
      el('option', { value: 'niedrig', text: 'Niedrig' })
    );
    selPrio.value = this.filter.priority;
    selPrio.addEventListener('change', () => {
      this.filter.priority = selPrio.value;
      this._applyFilterEffects();
    });

    const selTerm = el('select', { id: 'filter-term', className: 'filter-select', 'aria-label': 'Frist filtern' },
      el('option', { value: '', text: 'Alle Fristen' }),
      el('option', { value: 'ueberfaellig', text: 'Überfällig' }),
      el('option', { value: 'bald', text: 'Bald fällig (0–7 Tage)' }),
      el('option', { value: 'mit_termin', text: 'Mit Termin' })
    );
    selTerm.value = this.filter.term;
    selTerm.addEventListener('change', () => {
      this.filter.term = selTerm.value;
      this._applyFilterEffects();
    });

    const resetBtn = el('button', {
      id: 'filter-reset',
      type: 'button',
      className: 'hud-btn filter-reset-btn',
      text: 'Filter zurücksetzen',
      onClick: () => {
        this.filter = createEmptyFilter();
        this._renderFilterBar();
        this._applyFilterEffects();
      },
    });

    const summary = el('span', {
      id: 'filter-summary',
      className: 'filter-summary',
      text: matched.length + ' von ' + total + ' APs',
    });

    const cbMs = el('input', { id: 'filter-milestones', type: 'checkbox' });
    cbMs.checked = Boolean(this.filter.onlyMilestones);
    cbMs.addEventListener('change', () => {
      this.filter.onlyMilestones = cbMs.checked;
      this._applyFilterEffects();
    });
    const lblMs = el('label', { className: 'filter-toggle' + (this.filter.onlyMilestones ? ' active' : '') }, cbMs, el('span', { text: '◆ Nur Meilensteine' }));

    const cbBlk = el('input', { id: 'filter-blocked', type: 'checkbox' });
    cbBlk.checked = Boolean(this.filter.onlyBlocked);
    cbBlk.addEventListener('change', () => {
      this.filter.onlyBlocked = cbBlk.checked;
      this._applyFilterEffects();
    });
    const lblBlk = el('label', { className: 'filter-toggle' + (this.filter.onlyBlocked ? ' active' : '') }, cbBlk, el('span', { text: '⛔ Nur blockiert' }));

    const closeBtn = el('button', {
      id: 'filter-close-btn', type: 'button', className: 'detail-close filter-close-btn', text: '×',
      title: 'Suche & Filter schließen (Esc)', 'aria-label': 'Suche & Filter schließen',
      onClick: () => this.setFilterOpen(false),
    });
    this.elFilterBar.replaceChildren(inpQuery, selProj, selCat, selStatus, selPrio, selTerm, lblMs, lblBlk, resetBtn, summary, closeBtn);
    if (activeFocusId === 'filter-query') {
      inpQuery.focus();
      if (typeof activeSelStart === 'number') inpQuery.setSelectionRange(activeSelStart, activeSelStart);
    }
  },

  _applyFilterEffects() {
    const active = isFilterActive(this.filter);
    const { matched, total } = filterModelAps(this.model, this.filter, this.scene.state.hideEntfallen);

    const sumEl = document.getElementById('filter-summary');
    if (sumEl) sumEl.textContent = matched.length + ' von ' + total + ' APs';

    if (this.elFilterBadge) {
      this.elFilterBadge.hidden = !active;
      this.elFilterBadge.textContent = String(matched.length);
      const dot = document.getElementById('hud-filter-dot');
      if (dot) { dot.hidden = !active; dot.textContent = active ? String(matched.length) : ''; }
    }
    if (this.elBtnFilter) {
      this.elBtnFilter.classList.toggle('active', this.filterOpen || active);
    }

    this.scene.setFilteredApIds(active ? matched.map((a) => a.id) : null);

    if (this.activeView !== 'inselwelt') {
      this._renderActive2DView(matched);
    }
  },

  _renderActive2DView(precomputedMatched) {
    if (!this.elViewOverlay || this.activeView === 'inselwelt') return;
    const aps = precomputedMatched || filterModelAps(this.model, this.filter, this.scene.state.hideEntfallen).matched;
    const common = {
      model: this.model,
      aps,
      selectedApId: this.currentState.selectedApId,
      onSelectAp: (apId) => {
        const ap = this.model.apById.get(apId);
        if (!ap) return;
        this.scene.state.selectedProjectId = ap.projectId;
        this.scene.state.selectedPhaseId = ap.phaseId;
        this.scene.state.selectedApId = ap.id;
        this.currentState = { ...this.scene.state };
        this._renderBreadcrumb(this.currentState);
        this._renderDetailBar(this.currentState);
        updateViewSelection(this.elViewOverlay, ap.id);
        // Zeitleiste/Terminliste/Kanban: 3D-Kamera sofort auf das angeklickte Arbeitspaket ausrichten (Scroll bleibt stabil)
        this.scene.focusAp(ap.id);
      },
      onJump3D: (apId) => {
        this.switchView('inselwelt');
        this.scene.focusAp(apId);
      },
      onChangeStatus: (apId, nextStatus) => {
        this.actions.updateAp(apId, { status: nextStatus });
        this.showToast('Status geändert: ' + (STATUS_SHORT[nextStatus] || nextStatus));
      },
    };
    if (this.activeView === 'terminliste') {
      renderDeadlinesView(this.elViewOverlay, common);
    } else if (this.activeView === 'kanban') {
      renderKanbanView(this.elViewOverlay, common);
    } else if (this.activeView === 'zeitleiste') {
      renderTimelineView(this.elViewOverlay, {
        ...common,
        selectedProjectId: this.currentState.selectedProjectId,
        selectedPhaseId: this.currentState.selectedPhaseId,
        onSelectProject: (projId) => {
          if (!this.model.projectById.has(projId)) return;
          this.scene.state.selectedProjectId = projId;
          this.scene.state.selectedPhaseId = null;
          this.scene.state.selectedApId = null;
          this.currentState = { ...this.scene.state };
          this._renderBreadcrumb(this.currentState);
          this._renderDetailBar(this.currentState);
          this._syncOverlayBounds();
          updateViewSelection(this.elViewOverlay, null, projId, null);
          // Zeitleiste: 3D-Kamera sofort auf die angeklickte Projekt-Insel ausrichten
          this.scene.focusIsland(projId);
        },
        onSelectPhase: (projId, phaseId) => {
          if (!this.model.phaseById.has(phaseId)) return;
          this.scene.state.selectedProjectId = projId;
          this.scene.state.selectedPhaseId = phaseId;
          this.scene.state.selectedApId = null;
          this.currentState = { ...this.scene.state };
          this._renderBreadcrumb(this.currentState);
          this._renderDetailBar(this.currentState);
          this._syncOverlayBounds();
          updateViewSelection(this.elViewOverlay, null, projId, phaseId);
          // Zeitleiste: 3D-Kamera sofort auf das angeklickte Phasen-Plateau ausrichten
          this.scene.focusPhase(phaseId);
        },
        onMoveDates: ({ entityType, entityId, startDate, due, clamped, minDateLimit, minPredName, unchanged }) => {
          if (unchanged && clamped && minDateLimit) {
            this.showToast('Termin darf nicht vor Vorgänger-Termin (' + shorten(minPredName, 30) + ', ' + formatDateDe(minDateLimit) + ') liegen.', true);
            return;
          }
          if (entityType === 'ap') {
            this.actions.updateAp(entityId, { startDate, due });
          } else if (entityType === 'phase') {
            this.actions.updatePhase(entityId, { startDate, due });
          } else if (entityType === 'project') {
            this.actions.updateProject(entityId, { startDate, due });
          }
          const lbl = (startDate && due) ? (formatDateDe(startDate) + ' – ' + formatDateDe(due)) : formatDateDe(due || startDate);
          if (clamped && minDateLimit) {
            this.showToast('Auf Vorgänger-Grenze begrenzt (' + lbl + ', Vorgänger: ' + shorten(minPredName, 26) + ').', true);
          } else {
            this.showToast('Termin verschoben: ' + lbl);
          }
        },
        zoom: this.timelineZoom,
        collapsedProjects: this.collapsedProjects,
        collapsedPhases: this.collapsedPhases,
        onChangeZoom: (z) => {
          this.timelineZoom = z;
          this._renderActive2DView();
        },
        onToggleProject: (projId) => {
          if (this.collapsedProjects.has(projId)) this.collapsedProjects.delete(projId);
          else this.collapsedProjects.add(projId);
          this._renderActive2DView();
        },
        onTogglePhase: (phaseId) => {
          if (this.collapsedPhases.has(phaseId)) this.collapsedPhases.delete(phaseId);
          else this.collapsedPhases.add(phaseId);
          this._renderActive2DView();
        },
        onCollapseAll: () => {
          for (const p of this.model.projects) {
            this.collapsedProjects.add(p.id);
            for (const ph of p.phases) this.collapsedPhases.add(ph.id);
          }
          this._renderActive2DView();
        },
        onExpandAll: () => {
          this.collapsedProjects.clear();
          this.collapsedPhases.clear();
          this._renderActive2DView();
        },
      });
    }
    this._syncOverlayBounds();
    // Gemeinsames × für Terminliste, Kanban und Zeitleiste: zurück zur Inselwelt
    const head = this.elViewOverlay.querySelector('.view-header');
    if (head) {
      head.appendChild(el('button', {
        id: 'view-close-btn', type: 'button', className: 'detail-close view-close-btn', text: '×',
        title: 'Ansicht schließen', 'aria-label': 'Ansicht schließen',
        onClick: () => this.switchView('inselwelt'),
      }));
    }
  },

  setCockpitOpen(open) {
    this.cockpitOpen = Boolean(open);
    if (this.elCockpitPanel) this.elCockpitPanel.hidden = !this.cockpitOpen;
    if (this.elBtnCockpit) {
      this.elBtnCockpit.setAttribute('aria-expanded', String(this.cockpitOpen));
      this.elBtnCockpit.classList.toggle('active', this.cockpitOpen);
    }
    if (this.cockpitOpen) this._renderCockpit();
  },

  _renderCockpit() {
    const all = this.model.allAps;
    const overdue = all.filter((a) => a.termState === 'ueberfaellig').sort((a, b) => (a.due || '').localeCompare(b.due || ''));
    const dueSoon = all.filter((a) => a.termState === 'bald').sort((a, b) => (a.due || '').localeCompare(b.due || ''));
    const milestones = all.filter((a) => a.isMilestone && a.status !== 'erledigt' && a.status !== 'entfallen').sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
    const blocked = all.filter((a) => a.isBlockedEffective && a.status !== 'erledigt' && a.status !== 'entfallen');

    const critCount = overdue.length + dueSoon.length + blocked.length;
    if (this.elCockpitBadge) {
      this.elCockpitBadge.hidden = critCount === 0;
      this.elCockpitBadge.textContent = String(critCount);
    }
    if (!this.elCockpitPanel) return;
    this.elCockpitPanel.replaceChildren();

    const selectFromCockpit = (ap) => {
      if (this.activeView === 'inselwelt') {
        this.scene.focusAp(ap.id);
      } else {
        this.scene.state.selectedProjectId = ap.projectId;
        this.scene.state.selectedPhaseId = ap.phaseId;
        this.scene.state.selectedApId = ap.id;
        this.currentState = { ...this.scene.state };
        this._renderBreadcrumb(this.currentState);
        this._renderDetailBar(this.currentState);
        updateViewSelection(this.elViewOverlay, ap.id);
      }
    };

    const makeSection = (title, items, badgeClass, emptyText) => {
      const listNodes = items.length > 0
        ? items.slice(0, 8).map((ap) => {
            const proj = this.model.projectById.get(ap.projectId);
            const dot = el('span', { className: 'dl-dot' });
            dot.style.backgroundColor = proj ? proj.color : '#4f8cff';
            const metaText = [
              proj ? proj.shortName : '',
              ap.due ? formatDateDe(ap.due) : '',
              ap.blocked && ap.blockedReason ? ap.blockedReason : '',
            ].filter(Boolean).join(' · ');
            return el('button', {
              type: 'button',
              className: 'cockpit-item',
              'data-ap-id': ap.id,
              onClick: () => selectFromCockpit(ap),
            },
              dot,
              el('span', { className: 'cockpit-item-main' },
                el('span', { className: 'cockpit-item-name', text: (ap.isMilestone ? '◆ ' : '') + ap.name }),
                el('span', { className: 'cockpit-item-meta', text: metaText })
              )
            );
          })
        : [el('div', { className: 'cockpit-empty', text: emptyText })];

      return el('div', { className: 'cockpit-sec' },
        el('div', { className: 'cockpit-sec-head' },
          el('span', { className: 'cockpit-sec-title', text: title }),
          el('span', { className: 'cockpit-sec-count ' + badgeClass, text: String(items.length) })
        ),
        el('div', { className: 'cockpit-list' }, ...listNodes)
      );
    };

    const header = el('div', { className: 'cockpit-head' },
      el('span', { className: 'cockpit-title', text: 'Heute & 7 Tage – Cockpit' }),
      el('button', {
        type: 'button',
        className: 'detail-close',
        text: '×',
        'aria-label': 'Cockpit schließen',
        onClick: () => this.setCockpitOpen(false),
      })
    );

    this.elCockpitPanel.append(
      header,
      makeSection('Überfällig', overdue, 'cc-red', 'Keine überfälligen Termine.'),
      makeSection('Heute & nächste 7 Tage', dueSoon, 'cc-yellow', 'Keine Termine in den nächsten 7 Tagen.'),
      makeSection('Anstehende Meilensteine', milestones, 'cc-ms', 'Keine offenen Meilensteine.'),
      makeSection('Blockiert / Abhängigkeiten', blocked, 'cc-blk', 'Keine blockierten Arbeitspakete.')
    );
  },
};
