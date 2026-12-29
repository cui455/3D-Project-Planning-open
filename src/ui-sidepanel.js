// Rechtes Seitenpanel (Inspektor) für Projekt, Phase und Arbeitspaket
import {
  createColorPicker,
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

import { projectFlagLabel, phaseFlagLabel, apFlagLabel } from './scene-common.js';

export const sidePanelMethods = {
  // --- Objekt-Menü unten (AP / Phase / Projekt direkt bearbeitbar) ---
  _renderDetailBar(st) {
    if (this._keepDetailBar) return; // Farbfenster offen halten (siehe _renderProjectObjectMenu)
    if (!st.selectedProjectId && !st.selectedPhaseId && !st.selectedApId) {
      this.elDetailBar.hidden = true;
      this._overflowOpen = false;
      this._syncOverlayBounds();
      return;
    }

    this.elDetailBar.hidden = false;
    this.elDetailBar.replaceChildren();

    const project = this.model.projectById.get(st.selectedProjectId);
    const phase = st.selectedPhaseId ? this.model.phaseById.get(st.selectedPhaseId) : null;
    const ap = st.selectedApId ? this.model.apById.get(st.selectedApId) : null;

    if (ap && project && phase) {
      this._renderApObjectMenu(project, phase, ap);
    } else if (phase && project) {
      this._renderPhaseObjectMenu(project, phase);
    } else if (project) {
      this._renderProjectObjectMenu(project);
    } else {
      this.elDetailBar.hidden = true;
    }
    if (!this.elDetailBar.hidden) this._decorateSidePanel(st);
    else this._syncOverlayBounds();
    this._syncOverlayBounds();
  },

  // Rechtes Seitenpanel: Kopf (Breadcrumb, ⋯, Ein-/Aufklappen, ×), Titel, Reiter, scrollbarer Body
  _decorateSidePanel(st) {
    const bar = this.elDetailBar;
    const ap = st.selectedApId ? this.model.apById.get(st.selectedApId) : null;
    const phase = st.selectedPhaseId ? this.model.phaseById.get(st.selectedPhaseId) : null;
    const project = this.model.projectById.get(st.selectedProjectId);
    const kind = ap ? 'ap' : (phase ? 'phase' : 'project');
    const kindLabel = ap ? 'AP' : (phase ? 'Phase' : 'Projekt');
    const name = ap ? ap.name : (phase ? phase.name : (project ? project.name || project.shortName : ''));
    const collapsed = Boolean(this.detailBarCollapsed);
    bar.classList.add('side-panel');
    bar.classList.toggle('is-collapsed', collapsed);
    bar.dataset.kind = kind;

    const titleInput = bar.querySelector('.obj-title-input');
    const origClose = bar.querySelector('.detail-close:not(.detail-close-collapsed)');
    const oldTop = bar.querySelector('.detail-top');
    const dot = bar.querySelector('.detail-dot');
    const metaSpan = bar.querySelector('.detail-meta span');
    let crumb = metaSpan ? metaSpan.textContent : '';
    if (kind === 'project' && project) crumb = 'Projekt-Insel · ' + project.summary.done + '/' + project.summary.total + ' APs erledigt';
    if (kind === 'phase') crumb = (project ? project.shortName + ' · ' : '') + 'Phase (' + phase.summary.done + '/' + phase.summary.total + ' erl.)';
    const apPhase = ap ? this.model.phaseById.get(ap.phaseId) : null;
    if (kind === 'ap') crumb = (project ? project.shortName : '') + (apPhase ? ' · ' + apPhase.shortName : '');
    // Objektnummer wie auf den Fahnen in der 3D-Welt (P1 · 2 · 2.3)
    const objNumber = kind === 'ap' ? (apPhase ? apFlagLabel(ap, apPhase) : '')
      : (kind === 'phase' ? phaseFlagLabel(phase) : (project ? projectFlagLabel(this.model, project.id) : ''));
    const numBadge = objNumber ? el('span', {
      id: 'sp-obj-number', className: 'sp-num-badge sp-num-' + kind,
      text: objNumber, title: (kind === 'ap' ? 'AP-Nummer ' : (kind === 'phase' ? 'Phasen-Nummer ' : 'Projekt-Nummer ')) + objNumber,
    }) : null;

    const rerender = () => {
      this._renderDetailBar(this.scene ? { ...this.scene.state } : st);
      this._syncOverlayBounds();
    };
    const toggle = el('button', {
      type: 'button', id: 'detail-collapse-btn', className: 'sp-icon-btn detail-collapse-btn',
      text: collapsed ? '◂' : '▸',
      title: collapsed ? 'Seitenpanel aufklappen' : 'Seitenpanel einklappen',
      'aria-label': collapsed ? 'Seitenpanel aufklappen' : 'Seitenpanel einklappen',
      'aria-expanded': collapsed ? 'false' : 'true',
      onClick: () => { this.detailBarCollapsed = !this.detailBarCollapsed; this._overflowOpen = false; rerender(); },
    });

    if (collapsed) {
      const closeBtn = el('button', {
        type: 'button', className: 'sp-icon-btn detail-close detail-close-collapsed', text: '×',
        'aria-label': 'Seitenpanel schließen', title: 'Schließen',
        onClick: () => { if (origClose) origClose.click(); },
      });
      const expandTxt = el('button', {
        type: 'button', id: 'detail-collapse-btn', className: 'sp-expand-btn', text: '◂ Aufklappen', title: 'Seitenpanel aufklappen',
        onClick: () => { this.detailBarCollapsed = false; rerender(); },
      });
      const head = el('div', { className: 'detail-collapsed-head sp-collapsed' },
        el('span', { className: 'detail-collapsed-kind', text: kindLabel + (objNumber ? ' ' + objNumber : '') }),
        el('span', { className: 'detail-collapsed-name', text: name, title: name }),
        expandTxt,
        closeBtn
      );
      bar.replaceChildren(head);
      return;
    }

    // --- ⋯ Overflow-Menü ---
    const items = [];
    if (kind === 'ap') {
      const del = this._makeTwoClickDeleteBtn('obj-del-btn', 'AP löschen', () => { this.actions.deleteAp(ap.id); this.showToast('Arbeitspaket gelöscht.'); });
      del.classList.add('sp-menu-item', 'is-danger');
      items.push(del);
    } else if (kind === 'phase') {
      items.push(el('button', { type: 'button', id: 'sp-menu-add-ap', className: 'sp-menu-item', text: '+ Neues AP anlegen',
        onClick: () => { this._overflowOpen = false; this.setManageOpen(true, 'ap', { projectId: project.id, phaseId: phase.id }); } }));
      items.push(el('div', { className: 'sp-menu-sep', role: 'separator' }));
      const del = this._makeTwoClickDeleteBtn('obj-del-btn', 'Phase löschen', () => { this.actions.deletePhase(phase.id); this.showToast('Phase gelöscht.'); });
      del.classList.add('sp-menu-item', 'is-danger');
      items.push(del);
    } else {
      items.push(el('button', { type: 'button', id: 'sp-menu-add-phase', className: 'sp-menu-item', text: '+ Neue Phase anlegen',
        onClick: () => { this._overflowOpen = false; this.setManageOpen(true, 'phase', { projectId: project.id }); } }));
      items.push(el('button', { type: 'button', id: 'btn-save-template', className: 'sp-menu-item', text: 'Als Vorlage speichern',
        onClick: () => { this._overflowOpen = false; const tpl = this.actions.saveProjectAsTemplate(project.id); if (tpl) this.showToast('Vorlage gespeichert: ' + tpl.name); } }));
      items.push(el('div', { className: 'sp-menu-sep', role: 'separator' }));
      const del = this._makeTwoClickDeleteBtn('obj-del-btn', 'Projekt löschen', () => { this.actions.deleteProject(project.id); this.showToast('Projekt gelöscht.'); });
      del.classList.add('sp-menu-item', 'is-danger');
      items.push(del);
    }
    const menu = el('div', { id: 'detail-overflow-menu', className: 'sp-menu', role: 'menu', hidden: !this._overflowOpen }, ...items);
    const moreBtn = el('button', {
      type: 'button', id: 'detail-overflow-btn', className: 'sp-icon-btn sp-more-btn', text: '⋯',
      title: 'Weitere Aktionen', 'aria-label': 'Weitere Aktionen', 'aria-haspopup': 'menu',
      'aria-expanded': this._overflowOpen ? 'true' : 'false',
      onClick: (ev) => {
        ev.stopPropagation();
        this._overflowOpen = !this._overflowOpen;
        menu.hidden = !this._overflowOpen;
        moreBtn.setAttribute('aria-expanded', this._overflowOpen ? 'true' : 'false');
      },
    });
    if (origClose) { origClose.classList.add('sp-icon-btn'); origClose.title = 'Schließen'; }

    const head = el('div', { className: 'sp-head' },
      el('div', { className: 'sp-head-row' },
        el('div', { className: 'detail-meta sp-crumb' }, dot, numBadge, el('span', { text: crumb, title: crumb })),
        el('div', { className: 'sp-head-actions' }, moreBtn, toggle, origClose)
      ),
      titleInput,
      menu
    );

    // --- Reiter ---
    const tabs = kind === 'ap'
      ? [['overview', 'Übersicht'], ['tasks', 'Aufgaben'], ['planning', 'Planung'], ['history', 'Verlauf']]
      : [['overview', 'Übersicht'], ['planning', 'Planung']];
    if (!this._detailTabs) this._detailTabs = {};
    let active = this._detailTabs[kind] || 'overview';
    if (!tabs.some(([id]) => id === active)) active = 'overview';
    this._detailTabs[kind] = active;

    const counts = this._sidePanelCounts(kind, ap || phase || project);
    const tabBar = el('div', { className: 'sp-tabs', role: 'tablist' }, ...tabs.map(([id, label]) => {
      const n = counts[id];
      return el('button', {
        type: 'button', role: 'tab', className: 'sp-tab' + (id === active ? ' is-active' : ''),
        'data-tab': id, 'aria-selected': id === active ? 'true' : 'false',
        onClick: () => { this._detailTabs[kind] = id; this._overflowOpen = false; rerender(); },
      }, el('span', { text: label }), (id !== 'overview' && n > 0) ? el('span', { className: 'sp-tab-badge', text: String(n) }) : null);
    }));

    const body = el('div', { className: 'sp-body' });
    for (const child of [...bar.children]) {
      if (child === oldTop) continue;
      if (child.classList.contains('detail-top')) continue;
      body.appendChild(child);
    }
    for (const pane of body.querySelectorAll('[data-pane]')) pane.hidden = pane.dataset.pane !== active;
    bar.replaceChildren(head, tabBar, body);
    // Aufgeklappte Einträge bleiben nach dem Neuzeichnen aufgeklappt
    if (this._expandedEntries) {
      for (const it of bar.querySelectorAll('[data-entry-key]')) {
        if (this._expandedEntries.has(it.dataset.entryKey)) it.classList.add('is-expanded');
      }
    }
    if (oldTop && !oldTop.isConnected) { /* alte Kopfzeile verworfen */ }
  },

  _sidePanelCounts(kind, entity) {
    if (!entity) return {};
    const links = (entity.links || []).length;
    const decs = (entity.decisions || []).length;
    if (kind !== 'ap') return { planning: links + decs };
    const checklist = entity.checklist || [];
    const tasks = checklist.length + (entity.dependsOn || []).length + (entity.blocked ? 1 : 0);
    const planning = links + decs + (entity.effortHours ? 1 : 0) + (entity.budgetEur ? 1 : 0);
    return { tasks, planning, history: (entity.statusLog || []).length };
  },

  _spRow(label, ...controls) {
    return el('div', { className: 'sp-row' }, el('div', { className: 'sp-label', text: label }), el('div', { className: 'sp-field' }, ...controls));
  },

  _spSection(title, ...children) {
    return el('section', { className: 'sp-section' }, title ? el('div', { className: 'sp-section-title', text: title }) : null, ...children);
  },

  _makeTwoClickDeleteBtn(id, label, onConfirm) {
    let armed = false;
    const btn = el('button', {
      id,
      type: 'button',
      className: 'obj-del-btn',
      text: label,
      onClick: () => {
        if (!armed) {
          armed = true;
          btn.textContent = 'Wirklich löschen?';
          btn.classList.add('is-armed');
          return;
        }
        onConfirm();
      },
    });
    return btn;
  },

  _formatRollupText(effortTotal, effortDone, budgetTotal, budgetDone) {
    const parts = [];
    if (effortTotal > 0) {
      const tot = String(effortTotal).replace('.', ',');
      const don = String(effortDone).replace('.', ',');
      parts.push(effortDone > 0 ? `${tot} h (${don} h erl.)` : `${tot} h`);
    }
    if (budgetTotal > 0) {
      const tot = Math.round(budgetTotal).toLocaleString('de-DE');
      const don = Math.round(budgetDone).toLocaleString('de-DE');
      parts.push(budgetDone > 0 ? `${tot} € (${don} € erl.)` : `${tot} €`);
    }
    return parts.length ? 'Summe: ' + parts.join(' · ') : '';
  },

  _buildExtrasDetails(entityType, entity) {
    const links = entity.links || [];
    const decisions = entity.decisions || [];
    const hasEffort = entityType === 'ap' && Boolean(entity.effortHours);
    const hasBudget = entityType === 'ap' && Boolean(entity.budgetEur);
    const badgeCount = links.length + decisions.length + (hasEffort ? 1 : 0) + (hasBudget ? 1 : 0);
    const summaryTitle = entityType === 'ap'
      ? 'Aufwand, Budget, Links & Entscheidungen'
      : 'Links & Entscheidungslog';

    const details = el('details', { id: 'obj-extra-details', className: 'obj-extra-details' });
    if (this._extrasOpen) details.open = true;
    details.addEventListener('toggle', () => { this._extrasOpen = details.open; });

    const summaryEl = el('summary', { className: 'obj-extra-summary' },
      el('span', { text: summaryTitle }),
      badgeCount > 0 ? el('span', { className: 'extra-count-pill', text: String(badgeCount) }) : null
    );
    details.appendChild(summaryEl);

    const body = el('div', { className: 'obj-extra-body' });

    if (entityType === 'ap') {
      const inpEffort = el('input', {
        id: 'obj-ap-effort', type: 'number', step: '0.5', min: '0', className: 'obj-num-input',
        value: entity.effortHours != null ? String(entity.effortHours) : '', placeholder: 'z. B. 2.5',
        'aria-label': 'Aufwand in Stunden',
      });
      inpEffort.addEventListener('change', () => {
        this.actions.updateAp(entity.id, { effortHours: inpEffort.value === '' ? null : Number(inpEffort.value) });
      });
      const inpBudget = el('input', {
        id: 'obj-ap-budget', type: 'number', step: '10', min: '0', className: 'obj-num-input',
        value: entity.budgetEur != null ? String(entity.budgetEur) : '', placeholder: 'z. B. 1500',
        'aria-label': 'Budget in Euro',
      });
      inpBudget.addEventListener('change', () => {
        this.actions.updateAp(entity.id, { budgetEur: inpBudget.value === '' ? null : Number(inpBudget.value) });
      });
      body.appendChild(el('div', { className: 'extra-metrics-row' },
        el('label', { className: 'extra-num-lbl' }, el('span', { text: 'Aufwand (h):' }), inpEffort),
        el('label', { className: 'extra-num-lbl' }, el('span', { text: 'Budget (€):' }), inpBudget)
      ));
    }

    // Links
    const inpLinkLabel = el('input', { id: 'obj-link-label', type: 'text', className: 'obj-check-input', placeholder: 'Bezeichnung (optional)…', maxlength: '120' });
    const inpLinkUrl = el('input', { id: 'obj-link-url', type: 'text', className: 'obj-check-input', placeholder: 'URL oder lokaler Pfad…', maxlength: '500' });
    const btnAddLink = el('button', {
      id: 'obj-link-add', type: 'button', className: 'obj-mini-btn', text: '+', title: 'Link hinzufügen',
      onClick: () => {
        const res = this.actions.addLink(entityType, entity.id, { label: inpLinkLabel.value.trim(), url: inpLinkUrl.value.trim() });
        if (!res || !res.ok) this.showToast((res && res.error) || 'Ungültiger Link.', true);
        else this.showToast('Link gespeichert.');
      },
    });
    const linkRows = links.map((lnk) => {
      const kind = classifyLinkUrl(lnk.url);
      let targetNode;
      if (kind === 'web') {
        targetNode = el('a', { className: 'extra-link-a', href: lnk.url, target: '_blank', rel: 'noopener noreferrer', text: lnk.label, title: lnk.url });
      } else {
        const copyBtn = el('button', {
          type: 'button', className: 'extra-copy-btn', text: 'Kopieren',
          onClick: () => {
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lnk.url).catch(() => {});
            this.showToast('Pfad kopiert: ' + lnk.url);
          },
        });
        targetNode = el('span', { className: 'extra-link-path', title: lnk.url }, el('span', { text: lnk.label + ' (' + lnk.url + ')' }), copyBtn);
      }
      return el('div', { className: 'extra-item', 'data-entry-key': 'lnk-' + lnk.id },
        targetNode,
        el('button', { type: 'button', className: 'obj-check-del', text: '×', 'aria-label': 'Link löschen', onClick: () => this.actions.removeLink(entityType, entity.id, lnk.id) })
      );
    });

    // Entscheidungslog
    const inpDecDate = createDateInput({ id: 'obj-dec-date', className: 'obj-date extra-dec-date', value: todayIso(), ariaLabel: 'Entscheidungsdatum' });
    const inpDecText = el('input', { id: 'obj-dec-text', type: 'text', className: 'obj-check-input', placeholder: 'Entscheidung / Begründung festhalten…', maxlength: '500' });
    const btnAddDec = el('button', {
      id: 'obj-dec-add', type: 'button', className: 'obj-mini-btn', text: '+', title: 'Entscheidung hinzufügen',
      onClick: () => {
        if (!inpDecText.value.trim()) return;
        this.actions.addDecision(entityType, entity.id, { date: readDateInputIso(inpDecDate) || todayIso(), text: inpDecText.value.trim() });
        this.showToast('Entscheidung gespeichert.');
      },
    });
    const decRows = decisions.map((d) => el('div', { className: 'extra-item', 'data-entry-key': 'dec-' + d.id },
      el('span', { className: 'log-time', text: formatDateDe(d.date) }),
      el('span', { className: 'extra-dec-text', text: d.text }),
      el('button', { type: 'button', className: 'obj-check-del', text: '×', 'aria-label': 'Entscheidung löschen', onClick: () => this.actions.removeDecision(entityType, entity.id, d.id) })
    ));

    body.appendChild(el('div', { className: 'extra-grid-2' },
      el('div', { className: 'extra-col' },
        el('div', { className: 'log-title', text: 'Links (' + links.length + ')' }),
        el('div', { className: 'obj-check-add-row' }, inpLinkLabel, inpLinkUrl, btnAddLink),
        links.length > 0 ? el('div', { id: 'obj-links-list', className: 'extra-list' }, ...linkRows) : el('div', { className: 'log-empty', text: 'Keine Links hinterlegt.' })
      ),
      el('div', { className: 'extra-col' },
        el('div', { className: 'log-title', text: 'Entscheidungslog (' + decisions.length + ')' }),
        el('div', { className: 'obj-check-add-row' }, inpDecDate, inpDecText, btnAddDec),
        decisions.length > 0 ? el('div', { id: 'obj-decisions-list', className: 'extra-list' }, ...decRows) : el('div', { className: 'log-empty', text: 'Keine Entscheidungen dokumentiert.' })
      )
    ));

    details.appendChild(body);
    return details;
  },

  _renderApObjectMenu(project, phase, ap) {
    const dot = el('span', { className: 'detail-dot' });
    dot.style.backgroundColor = project.color;

    const nameInput = el('input', {
      id: 'obj-ap-name',
      type: 'text',
      className: 'obj-title-input',
      value: ap.name,
      'aria-label': 'Name des Arbeitspakets',
    });

    const statusSelect = el('select', { id: 'obj-ap-status', className: 'obj-select', 'aria-label': 'Zustand' },
      ...STATUS_OPTIONS.map((s) => el('option', { value: s.value, text: s.label }))
    );
    statusSelect.value = ap.status || '';

    const prioSelect = el('select', { id: 'obj-ap-priority', className: 'obj-select', 'aria-label': 'Priorität' },
      ...PRIORITY_OPTIONS.map((p) => el('option', { value: p.value, text: p.label }))
    );
    prioSelect.value = ap.priority || '';
    prioSelect.addEventListener('change', () => {
      this.actions.updateAp(ap.id, { priority: prioSelect.value });
      this.showToast('Priorität: ' + (PRIORITY_LABELS[prioSelect.value] || 'Keine'));
    });

    const depConstraint = this.model.getPredecessorDateConstraint(ap.id);
    const dateWarnEl = el('span', { id: 'obj-date-warn', className: 'date-warn-badge', hidden: true });
    const showDateWarning = (msg) => {
      dateWarnEl.textContent = msg;
      dateWarnEl.hidden = !msg;
    };
    if (ap.startDate && ap.due && ap.startDate > ap.due) {
      showDateWarning('Start > Termin!');
    }

    const startInput = createDateInput({ id: 'obj-ap-start', min: depConstraint.minDate || '', value: ap.startDate || '', ariaLabel: 'Startdatum' });
    const startClearBtn = el('button', {
      id: 'obj-ap-start-clear',
      type: 'button',
      className: 'obj-mini-btn',
      text: '×',
      title: 'Startdatum entfernen',
      'aria-label': 'Startdatum entfernen',
      onClick: () => {
        startInput.value = '';
        this.actions.updateAp(ap.id, { startDate: null });
        this.showToast('Startdatum entfernt.');
      },
    });
    startInput.addEventListener('change', () => {
      const v = readDateInputIso(startInput) || null;
      if (v && depConstraint.minDate && v < depConstraint.minDate) {
        startInput.dataset.iso = ap.startDate || '';
        startInput.value = ap.startDate ? formatDateDe(ap.startDate) : '';
        const msg = 'Termin darf nicht vor Vorgänger-Termin (' + shorten(depConstraint.predecessorName, 32) + ', ' + formatDateDe(depConstraint.minDate) + ') liegen.';
        showDateWarning(msg);
        this.showToast(msg, true);
        return;
      }
      if (v === (ap.startDate || null)) return;
      this.actions.updateAp(ap.id, { startDate: v });
      this.showToast(v ? 'Startdatum gesetzt: ' + formatDateDe(v) : 'Startdatum entfernt.');
    });

    const msCheck = el('input', { id: 'obj-ap-milestone', type: 'checkbox', 'aria-label': 'Meilenstein' });
    msCheck.checked = Boolean(ap.isMilestone);
    msCheck.addEventListener('change', () => {
      this.actions.updateAp(ap.id, { isMilestone: msCheck.checked });
      this.showToast(msCheck.checked ? 'Als Meilenstein markiert (◆).' : 'Meilenstein entfernt.');
    });
    const msLabel = el('label', { className: 'obj-toggle-pill' + (ap.isMilestone ? ' is-ms' : '') }, msCheck, el('span', { text: '◆ Meilenstein' }));

    const dueInput = createDateInput({ id: 'obj-ap-due', min: depConstraint.minDate || '', value: ap.due || '', ariaLabel: 'Fälligkeitsdatum' });

    const dueClearBtn = el('button', {
      id: 'obj-ap-due-clear',
      type: 'button',
      className: 'obj-mini-btn',
      text: '×',
      title: 'Termin entfernen',
      'aria-label': 'Termin entfernen',
      onClick: () => {
        dueInput.value = '';
        this.actions.updateAp(ap.id, { due: null });
        this.showToast('Termin entfernt.');
      },
    });

    const termBadgeText = ap.due
      ? (TERM_LABEL[ap.termState] || 'Termin') + ' · ' + formatDateDe(ap.due)
      : 'Ohne Termin';
    const termBadge = el('span', { className: 'term-badge tm-' + (ap.termState || 'ohne'), text: termBadgeText });

    // Sofortige Live-Aktualisierung bei Status- oder Terminänderung
    statusSelect.addEventListener('change', () => {
      this.actions.updateAp(ap.id, { status: statusSelect.value });
      this.showToast('Status geändert: ' + (STATUS_SHORT[statusSelect.value] || statusSelect.value));
    });

    dueInput.addEventListener('change', () => {
      const v = readDateInputIso(dueInput) || null;
      if (v && depConstraint.minDate && v < depConstraint.minDate) {
        dueInput.dataset.iso = ap.due || '';
        dueInput.value = ap.due ? formatDateDe(ap.due) : '';
        const msg = 'Termin darf nicht vor Vorgänger-Termin (' + shorten(depConstraint.predecessorName, 32) + ', ' + formatDateDe(depConstraint.minDate) + ') liegen.';
        showDateWarning(msg);
        this.showToast(msg, true);
        return;
      }
      if (v === (ap.due || null)) return;
      this.actions.updateAp(ap.id, { due: v });
      this.showToast(v ? 'Termin gesetzt: ' + formatDateDe(v) : 'Termin entfernt.');
    });

    nameInput.addEventListener('change', () => {
      if (nameInput.value.trim()) {
        this.actions.updateAp(ap.id, { name: nameInput.value.trim() });
      }
    });

    const descInput = el('textarea', {
      id: 'obj-ap-desc',
      rows: '3',
      className: 'obj-desc-input sp-textarea',
      value: ap.description || '',
      placeholder: 'Beschreibung des Arbeitspakets…',
      'aria-label': 'Beschreibung',
    });
    descInput.addEventListener('change', () => {
      this.actions.updateAp(ap.id, { description: descInput.value.trim() });
    });

    const noteArea = el('textarea', {
      id: 'obj-ap-note',
      className: 'obj-note-area',
      rows: '2',
      placeholder: 'Bemerkung / Notiz eintragen (wird mit Zeitstempel in der Historie gespeichert)…',
      'aria-label': 'Bemerkungsfeld',
    });

    const saveNoteBtn = el('button', {
      id: 'obj-ap-note-save',
      type: 'button',
      className: 'primary-btn obj-save-btn',
      text: 'Speichern',
      onClick: () => {
        const noteText = noteArea.value.trim();
        if (!noteText) return;
        this.actions.updateAp(ap.id, { logNote: noteText });
        noteArea.value = '';
        this.showToast('Bemerkung gespeichert.');
      },
    });
    noteArea.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); saveNoteBtn.click(); }
    });

    const delBtn = this._makeTwoClickDeleteBtn('obj-del-btn', 'Löschen', () => {
      this.actions.deleteAp(ap.id);
      this.showToast('Arbeitspaket gelöscht.');
    });

    const closeBtn = el('button', {
      type: 'button',
      className: 'detail-close',
      text: '×',
      'aria-label': 'Objekt-Menü schließen',
      onClick: () => {
        if (this.activeView !== 'inselwelt') {
          this.scene.state.selectedApId = null;
          this.currentState = { ...this.scene.state };
          this._renderDetailBar(this.currentState);
          updateViewSelection(this.elViewOverlay, null);
        } else {
          this.scene.focusIsland(project.id);
        }
      },
    });

    const logItems = (ap.statusLog || []).slice(0, 6).map((entry) => {
      const change = entry.from && entry.from !== entry.to
        ? (STATUS_SHORT[entry.from] || entry.from) + ' → ' + (STATUS_SHORT[entry.to] || entry.to)
        : (STATUS_SHORT[entry.to] || entry.to || 'Notiz');
      return el('div', { className: 'log-item', 'data-entry-key': 'log-' + entry.at },
        el('span', { className: 'log-time', text: formatDateTimeDe(entry.at) }),
        el('span', { className: 'log-status', text: change }),
        entry.note ? el('span', { className: 'log-note', text: entry.note }) : null
      );
    });

    const checkList = ap.checklist || [];
    const checkDone = checkList.filter((c) => c.done).length;
    const checkInput = el('input', {
      id: 'obj-check-input',
      type: 'text',
      className: 'obj-check-input',
      placeholder: 'Neue Unteraufgabe…',
      maxlength: '200',
      'aria-label': 'Neue Unteraufgabe',
    });
    const submitCheckItem = () => {
      const txt = checkInput.value.trim();
      if (!txt) return;
      this.actions.addChecklistItem(ap.id, txt);
    };
    checkInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        submitCheckItem();
      }
    });
    const checkAddBtn = el('button', {
      id: 'obj-check-add',
      type: 'button',
      className: 'obj-mini-btn obj-check-add-btn',
      text: '+',
      title: 'Unteraufgabe hinzufügen',
      'aria-label': 'Unteraufgabe hinzufügen',
      onClick: submitCheckItem,
    });

    const checkRows = checkList.map((item) => {
      const cb = el('input', {
        type: 'checkbox',
        className: 'obj-check-box',
        'aria-label': item.text,
      });
      cb.checked = Boolean(item.done);
      cb.addEventListener('change', () => {
        this.actions.toggleChecklistItem(ap.id, item.id);
      });
      const rmBtn = el('button', {
        type: 'button',
        className: 'obj-check-del',
        text: '×',
        title: 'Unteraufgabe löschen',
        'aria-label': 'Unteraufgabe löschen',
        onClick: () => this.actions.deleteChecklistItem(ap.id, item.id),
      });
      return el('div', { className: 'obj-check-item' + (item.done ? ' is-done' : ''), 'data-check-id': item.id, 'data-entry-key': 'chk-' + item.id },
        cb,
        el('span', { className: 'obj-check-text', text: item.text }),
        rmBtn
      );
    });

    // Blocker-Flag, Grund & AP-Abhängigkeiten (dependsOn)
    const blkCheck = el('input', { id: 'obj-ap-blocked', type: 'checkbox', 'aria-label': 'Blockiert / Wartet auf' });
    blkCheck.checked = Boolean(ap.blocked);
    const blkReason = el('input', {
      id: 'obj-ap-blocked-reason',
      type: 'text',
      className: 'obj-blk-input',
      value: ap.blockedReason || '',
      placeholder: 'Grund (z. B. Wartet auf Notartermin)…',
      maxlength: '200',
      'aria-label': 'Blocker-Grund',
    });
    blkCheck.addEventListener('change', () => {
      this.actions.updateAp(ap.id, { blocked: blkCheck.checked, blockedReason: blkReason.value.trim() });
      this.showToast(blkCheck.checked ? 'Als blockiert markiert.' : 'Blockierung aufgehoben.');
    });
    blkReason.addEventListener('change', () => {
      const txt = blkReason.value.trim();
      this.actions.updateAp(ap.id, { blocked: blkCheck.checked || Boolean(txt), blockedReason: txt });
    });

    const existingDeps = new Set(ap.dependsOn || []);
    const savedDepProjId = this._depProjectByAp.get(ap.id);
    const activeDepProjId = (savedDepProjId && this.model.projectById.has(savedDepProjId)) ? savedDepProjId : ap.projectId;
    const depProjSel = el('select', { id: 'obj-dep-project', className: 'obj-select obj-dep-proj-select', 'aria-label': 'Projekt für Vorgänger-AP' },
      ...this.model.projects.map((p) => el('option', { value: p.id, text: p.shortName }))
    );
    depProjSel.value = activeDepProjId;
    const depSel = el('select', { id: 'obj-dep-select', className: 'obj-select obj-dep-select', 'aria-label': 'Vorgänger-AP hinzufügen' });
    const populateDepAps = (projId) => {
      depSel.replaceChildren(el('option', { value: '', text: 'Vorgänger-AP wählen…' }));
      const p = this.model.projectById.get(projId);
      if (!p) return;
      for (const ph of p.phases) {
        const cands = ph.aps.filter((c) => c.id !== ap.id && !existingDeps.has(c.id));
        if (cands.length === 0) continue;
        const grp = el('optgroup', { label: ph.shortName });
        for (const cand of cands) {
          const dueTxt = cand.due ? ' (' + formatDateDe(cand.due) + ')' : '';
          grp.appendChild(el('option', { value: cand.id, text: shorten(cand.name, 40) + dueTxt }));
        }
        depSel.appendChild(grp);
      }
    };
    populateDepAps(activeDepProjId);
    depProjSel.addEventListener('change', () => {
      this._depProjectByAp.set(ap.id, depProjSel.value);
      populateDepAps(depProjSel.value);
    });
    const commitDependency = () => {
      const chosenId = depSel.value;
      if (!chosenId) return;
      depSel.value = '';
      const res = this.actions.addDependency(ap.id, chosenId);
      if (res && res.adjustedTo) {
        this.showToast('Termin auf ' + formatDateDe(res.adjustedTo) + ' angepasst (Vorgänger: ' + shorten(res.predecessorName, 30) + ')');
      } else if (res) {
        this.showToast('Abhängigkeit gespeichert.');
      }
    };
    depSel.addEventListener('change', commitDependency);
    const depAddBtn = el('button', {
      id: 'obj-dep-add',
      type: 'button',
      className: 'obj-mini-btn',
      text: '+',
      title: 'Abhängigkeit hinzufügen',
      'aria-label': 'Abhängigkeit hinzufügen',
      onClick: commitDependency,
    });

    const depChips = (ap.dependsOn || []).map((depId) => {
      const dep = this.model.apById.get(depId);
      if (!dep) return null;
      const done = dep.status === 'erledigt';
      return el('span', { className: 'dep-chip' + (done ? ' is-done' : ' is-open'), 'data-dep-id': depId },
        el('span', { className: 'dep-dot ' + (done ? 'dot-erledigt' : 'dot-ueberfaellig') }),
        el('span', { className: 'dep-name', text: shorten(dep.name, 30), title: dep.name + ' (' + (STATUS_SHORT[dep.status] || dep.status) + ')' }),
        el('button', {
          type: 'button',
          className: 'dep-rm',
          text: '×',
          'aria-label': 'Abhängigkeit entfernen',
          onClick: () => this.actions.removeDependency(ap.id, depId),
        })
      );
    });

    const topRow = el('div', { className: 'detail-top sp-legacy-head' },
      el('div', { className: 'detail-head-left' },
        el('div', { className: 'detail-meta' }, dot, el('span', { text: project.shortName + ' · ' + phase.name })),
        nameInput
      ),
      el('div', { className: 'detail-controls' }, closeBtn)
    );
    nameInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); nameInput.blur(); } });

    const dateWrap = (title, input, clear) => el('div', { className: 'date-wrap', title }, input, clear);
    const paneOverview = el('div', { className: 'sp-pane sp-form', 'data-pane': 'overview' },
      this._spRow('Status', statusSelect),
      this._spRow('Priorität', prioSelect),
      this._spRow('Meilenstein', msLabel),
      this._spRow('Start', dateWrap('Startdatum', startInput, startClearBtn)),
      this._spRow('Fällig', dateWrap('Fälligkeitsdatum', dueInput, dueClearBtn),
        el('div', { className: 'sp-badges' }, termBadge,
          depConstraint.minDate ? el('span', { id: 'obj-dep-date-info', className: 'dep-date-info', text: 'Min: ' + formatDateDe(depConstraint.minDate), title: 'Frühestens ab Vorgänger-Termin: ' + depConstraint.predecessorName + ' (' + formatDateDe(depConstraint.minDate) + ')' }) : null,
          dateWarnEl)),
      this._spRow('Beschreibung', descInput)
    );

    const paneTasks = el('div', { className: 'sp-pane', 'data-pane': 'tasks' },
      this._spSection('Checkliste (' + checkDone + '/' + checkList.length + ')',
        el('div', { className: 'obj-check-add-row' }, checkInput, checkAddBtn),
        checkRows.length > 0
          ? el('div', { id: 'obj-checklist', className: 'obj-check-list' }, ...checkRows)
          : el('div', { id: 'obj-checklist', className: 'log-empty', text: 'Noch keine Unteraufgaben.' })),
      this._spSection('Blockiert',
        el('div', { className: 'obj-blk-group sp-inline' },
          el('label', { className: 'obj-toggle-pill' + (ap.blocked ? ' is-blk' : '') }, blkCheck, el('span', { text: '⛔ Blockiert' })),
          blkReason)),
      this._spSection('Abhängigkeiten',
        el('div', { className: 'obj-dep-group sp-stack' },
          el('span', { className: 'detail-routes-label', text: 'Hängt ab von:' }),
          el('div', { className: 'sp-inline' }, depProjSel, depSel, depAddBtn),
          el('div', { id: 'obj-dep-list', className: 'dep-chip-list' }, ...depChips)))
    );
    const relatedRoutes = this.model.tradeRoutes.filter((r) => r.fromProjectId === project.id || r.toProjectId === project.id);
    if (relatedRoutes.length > 0) {
      const chips = relatedRoutes.map((r) => {
        const isOut = r.fromProjectId === project.id;
        const otherId = isOut ? r.toProjectId : r.fromProjectId;
        const otherProj = this.model.projectById.get(otherId);
        const dirText = isOut ? ('→ ' + (otherProj ? otherProj.shortName : '')) : ('← ' + (otherProj ? otherProj.shortName : ''));
        return el('button', { type: 'button', className: 'route-chip', text: dirText + ': ' + r.label, onClick: () => this.scene.focusIsland(otherId) });
      });
      paneTasks.appendChild(this._spSection('Handelsrouten', el('div', { className: 'detail-routes' }, ...chips)));
    }

    const extras = this._buildExtrasDetails('ap', ap);
    const extrasBody = extras.querySelector('.obj-extra-body');
    const panePlanning = el('div', { className: 'sp-pane', 'data-pane': 'planning', id: 'obj-extra-details' }, ...extrasBody.children);

    const paneHistory = el('div', { className: 'sp-pane', 'data-pane': 'history' },
      this._spSection('Neue Bemerkung', el('div', { className: 'note-row sp-inline' }, noteArea, saveNoteBtn)),
      this._spSection('Bemerkungen & Status-Historie (' + (ap.statusLog ? ap.statusLog.length : 0) + ')',
        logItems.length > 0
          ? el('div', { id: 'obj-status-log', className: 'log-list' }, ...logItems)
          : el('div', { id: 'obj-status-log', className: 'log-empty', text: 'Noch keine Bemerkungen gespeichert.' }))
    );

    this.elDetailBar.append(topRow, paneOverview, paneTasks, panePlanning, paneHistory);
  },

  _renderPhaseObjectMenu(project, phase) {
    const dot = el('span', { className: 'detail-dot' });
    dot.style.backgroundColor = project.color;

    const nameInput = el('input', { id: 'obj-phase-name', type: 'text', className: 'obj-title-input', value: phase.name });
    const kindSelect = el('select', { id: 'obj-phase-kind', className: 'obj-select' },
      ...KIND_OPTIONS.map((k) => el('option', { value: k.value, text: k.label }))
    );
    kindSelect.value = phase.kind;

    const descInput = el('textarea', {
      id: 'obj-phase-desc', rows: '3', className: 'obj-desc-input sp-textarea',
      value: phase.description || '', placeholder: 'Phasenbeschreibung…',
    });

    const phDateWarn = el('span', { id: 'obj-phase-date-warn', className: 'date-warn-badge', hidden: true });
    const syncPhDateWarn = (sVal, dVal) => {
      const bad = Boolean(sVal && dVal && sVal > dVal);
      phDateWarn.textContent = bad ? 'Startdatum liegt nach dem Enddatum!' : '';
      phDateWarn.hidden = !bad;
    };
    syncPhDateWarn(phase.startDate, phase.due);

    const phStartInput = createDateInput({ id: 'obj-phase-start', value: phase.startDate || '', ariaLabel: 'Phasen-Starttermin' });
    phStartInput.addEventListener('change', () => {
      const v = readDateInputIso(phStartInput) || null;
      syncPhDateWarn(v, readDateInputIso(phDueInput) || null);
      if (v === (phase.startDate || null)) return;
      this.actions.updatePhase(phase.id, { startDate: v });
      this.showToast(v ? 'Phasen-Start gesetzt: ' + formatDateDe(v) : 'Phasen-Start entfernt.');
    });
    const phStartClear = el('button', {
      id: 'obj-phase-start-clear', type: 'button', className: 'obj-mini-btn', text: '×', title: 'Starttermin entfernen',
      onClick: () => { phStartInput.value = ''; this.actions.updatePhase(phase.id, { startDate: null }); },
    });

    const phDueInput = createDateInput({ id: 'obj-phase-due', value: phase.due || '', ariaLabel: 'Phasen-Endtermin' });
    phDueInput.addEventListener('change', () => {
      const v = readDateInputIso(phDueInput) || null;
      syncPhDateWarn(readDateInputIso(phStartInput) || null, v);
      if (v === (phase.due || null)) return;
      this.actions.updatePhase(phase.id, { due: v });
      this.showToast(v ? 'Phasen-Termin gesetzt: ' + formatDateDe(v) : 'Phasen-Termin entfernt.');
    });
    const phDueClear = el('button', {
      id: 'obj-phase-due-clear', type: 'button', className: 'obj-mini-btn', text: '×', title: 'Endtermin entfernen',
      onClick: () => { phDueInput.value = ''; this.actions.updatePhase(phase.id, { due: null }); },
    });

    const saveBtn = el('button', {
      type: 'button',
      className: 'primary-btn obj-save-btn',
      text: 'Speichern',
      onClick: () => {
        this.actions.updatePhase(phase.id, {
          name: nameInput.value.trim() || phase.name,
          kind: kindSelect.value,
          description: descInput.value.trim(),
          startDate: readDateInputIso(phStartInput) || null,
          due: readDateInputIso(phDueInput) || null,
        });
        this.showToast('Phase aktualisiert.');
      },
    });

    const addApBtn = el('button', {
      type: 'button',
      className: 'hud-btn',
      text: '+ AP hinzufügen',
      onClick: () => this.setManageOpen(true, 'ap', { projectId: project.id, phaseId: phase.id }),
    });

    const delBtn = this._makeTwoClickDeleteBtn('obj-del-btn', 'Phase löschen', () => {
      this.actions.deletePhase(phase.id);
      this.showToast('Phase gelöscht.');
    });

    const closeBtn = el('button', {
      type: 'button',
      className: 'detail-close',
      text: '×',
      'aria-label': 'Schließen',
      onClick: () => {
        if (this.activeView !== 'inselwelt') {
          this.scene.state.selectedPhaseId = null;
          this.scene.state.selectedProjectId = null;
          this.scene.state.selectedApId = null;
          this.currentState = { ...this.scene.state };
          this._renderBreadcrumb(this.currentState);
          this._renderDetailBar(this.currentState);
          this._syncOverlayBounds();
          updateViewSelection(this.elViewOverlay, null, null, null);
        } else {
          this.scene.focusIsland(project.id);
        }
      },
    });

    nameInput.addEventListener('change', () => { if (nameInput.value.trim() && nameInput.value.trim() !== phase.name) this.actions.updatePhase(phase.id, { name: nameInput.value.trim() }); });
    nameInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); nameInput.blur(); } });
    kindSelect.addEventListener('change', () => { this.actions.updatePhase(phase.id, { kind: kindSelect.value }); this.showToast('Phasentyp geändert.'); });
    descInput.addEventListener('change', () => { this.actions.updatePhase(phase.id, { description: descInput.value.trim() }); });
    void saveBtn; void addApBtn; void delBtn;
    const phRoll = this._formatRollupText(phase.effortTotal, phase.effortDone, phase.budgetTotal, phase.budgetDone);
    const phExtras = this._buildExtrasDetails('phase', phase).querySelector('.obj-extra-body');
    this.elDetailBar.append(
      el('div', { className: 'detail-top sp-legacy-head' },
        el('div', { className: 'detail-head-left' },
          el('div', { className: 'detail-meta' }, dot, el('span', { text: project.shortName + ' · Phase (' + phase.summary.done + '/' + phase.summary.total + ' erledigt)' })),
          nameInput
        ),
        el('div', { className: 'detail-controls' }, closeBtn)
      ),
      el('div', { className: 'sp-pane sp-form', 'data-pane': 'overview' },
        this._spRow('Typ', kindSelect),
        this._spRow('Start', el('div', { className: 'date-wrap', title: 'Starttermin der Phase' }, phStartInput, phStartClear)),
        this._spRow('Fällig', el('div', { className: 'date-wrap', title: 'Endtermin der Phase' }, phDueInput, phDueClear), phDateWarn),
        this._spRow('Beschreibung', descInput),
        phRoll ? el('div', { id: 'obj-phase-rollup', className: 'rollup-bar', text: phRoll }) : null
      ),
      el('div', { className: 'sp-pane', 'data-pane': 'planning', id: 'obj-extra-details' }, ...phExtras.children)
    );
  },

  _renderProjectObjectMenu(project) {
    const dot = el('span', { className: 'detail-dot' });
    dot.style.backgroundColor = project.color;

    const nameInput = el('input', { id: 'obj-proj-name', type: 'text', className: 'obj-title-input', value: project.name });
    // Farbe übernehmen, ohne das Panel neu zu zeichnen: sonst verschwände das Farbfeld und das Farbfenster ginge zu
    const applyColor = (hex, session) => {
      this._keepDetailBar = colorSel.isConnected;
      try {
        this.actions.updateProject(project.id, { color: hex }, { mergeKey: session });
      } finally {
        this._keepDetailBar = false;
      }
      dot.style.backgroundColor = hex;
    };
    let colorTimer = 0;
    const colorSel = createColorPicker({
      id: 'obj-proj-color', value: project.color,
      onChange: (hex, session) => {
        clearTimeout(colorTimer);
        if (!session) {
          applyColor(hex, null);
          this.showToast('Projektfarbe geändert.');
          return;
        }
        // Beim Ziehen in der Palette kommen viele Zwischenwerte: 3D-Welt erst nach kurzer Pause neu aufbauen
        dot.style.backgroundColor = hex;
        colorTimer = setTimeout(() => applyColor(hex, session), 120);
      },
    });

    const catInput = el('input', {
      id: 'obj-proj-category', type: 'text', className: 'obj-cat-input',
      value: project.category || '', placeholder: 'Kategorie (z. B. Software, Marketing)…', maxlength: '60',
      'aria-label': 'Projekt-Kategorie',
    });
    catInput.addEventListener('change', () => {
      this.actions.updateProject(project.id, { category: catInput.value.trim() });
    });

    const projDescInput = el('textarea', {
      id: 'obj-proj-desc', rows: '3', className: 'obj-desc-input sp-textarea',
      value: project.description || '', placeholder: 'Projektbeschreibung…', 'aria-label': 'Projektbeschreibung',
    });
    projDescInput.addEventListener('change', () => { this.actions.updateProject(project.id, { description: projDescInput.value.trim() }); });

    const saveTplBtn = el('button', {
      id: 'btn-save-template',
      type: 'button',
      className: 'hud-btn',
      text: 'Als Vorlage speichern',
      onClick: () => {
        const tpl = this.actions.saveProjectAsTemplate(project.id);
        if (tpl) this.showToast('Vorlage gespeichert: ' + tpl.name);
      },
    });

    const prDateWarn = el('span', { id: 'obj-proj-date-warn', className: 'date-warn-badge', hidden: true });
    const syncPrDateWarn = (sVal, dVal) => {
      const bad = Boolean(sVal && dVal && sVal > dVal);
      prDateWarn.textContent = bad ? 'Startdatum liegt nach dem Enddatum!' : '';
      prDateWarn.hidden = !bad;
    };
    syncPrDateWarn(project.startDate, project.due);

    const prStartInput = createDateInput({ id: 'obj-proj-start', value: project.startDate || '', ariaLabel: 'Projekt-Starttermin' });
    prStartInput.addEventListener('change', () => {
      const v = readDateInputIso(prStartInput) || null;
      syncPrDateWarn(v, readDateInputIso(prDueInput) || null);
      if (v === (project.startDate || null)) return;
      this.actions.updateProject(project.id, { startDate: v });
      this.showToast(v ? 'Projekt-Start gesetzt: ' + formatDateDe(v) : 'Projekt-Start entfernt.');
    });
    const prStartClear = el('button', {
      id: 'obj-proj-start-clear', type: 'button', className: 'obj-mini-btn', text: '×', title: 'Starttermin entfernen',
      onClick: () => { prStartInput.value = ''; this.actions.updateProject(project.id, { startDate: null }); },
    });

    const prDueInput = createDateInput({ id: 'obj-proj-due', value: project.due || '', ariaLabel: 'Projekt-Endtermin' });
    prDueInput.addEventListener('change', () => {
      const v = readDateInputIso(prDueInput) || null;
      syncPrDateWarn(readDateInputIso(prStartInput) || null, v);
      if (v === (project.due || null)) return;
      this.actions.updateProject(project.id, { due: v });
      this.showToast(v ? 'Projekt-Termin gesetzt: ' + formatDateDe(v) : 'Projekt-Termin entfernt.');
    });
    const prDueClear = el('button', {
      id: 'obj-proj-due-clear', type: 'button', className: 'obj-mini-btn', text: '×', title: 'Endtermin entfernen',
      onClick: () => { prDueInput.value = ''; this.actions.updateProject(project.id, { due: null }); },
    });

    const saveBtn = el('button', {
      type: 'button',
      className: 'primary-btn obj-save-btn',
      text: 'Speichern',
      onClick: () => {
        this.actions.updateProject(project.id, {
          name: nameInput.value.trim() || project.name,
          color: colorSel.getValue(),
          category: catInput.value.trim(),
          startDate: readDateInputIso(prStartInput) || null,
          due: readDateInputIso(prDueInput) || null,
        });
        this.showToast('Projekt aktualisiert.');
      },
    });

    const addPhaseBtn = el('button', {
      type: 'button',
      className: 'hud-btn',
      text: '+ Phase',
      onClick: () => this.setManageOpen(true, 'phase', { projectId: project.id }),
    });

    const delBtn = this._makeTwoClickDeleteBtn('obj-del-btn', 'Insel löschen', () => {
      this.actions.deleteProject(project.id);
      this.showToast('Projekt gelöscht.');
    });

    const closeBtn = el('button', {
      type: 'button',
      className: 'detail-close',
      text: '×',
      'aria-label': 'Zur Weltkarte',
      onClick: () => {
        if (this.activeView !== 'inselwelt') {
          this.scene.state.selectedPhaseId = null;
          this.scene.state.selectedProjectId = null;
          this.scene.state.selectedApId = null;
          this.currentState = { ...this.scene.state };
          this._renderBreadcrumb(this.currentState);
          this._renderDetailBar(this.currentState);
          this._syncOverlayBounds();
          updateViewSelection(this.elViewOverlay, null, null, null);
        } else {
          this.scene.goToWorld();
        }
      },
    });

    nameInput.addEventListener('change', () => { if (nameInput.value.trim() && nameInput.value.trim() !== project.name) this.actions.updateProject(project.id, { name: nameInput.value.trim() }); });
    nameInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); nameInput.blur(); } });
    void saveBtn; void saveTplBtn; void addPhaseBtn; void delBtn;
    const prRoll = this._formatRollupText(project.effortTotal, project.effortDone, project.budgetTotal, project.budgetDone);
    const prExtras = this._buildExtrasDetails('project', project).querySelector('.obj-extra-body');
    const projRoutes = this.model.tradeRoutes.filter((r) => r.fromProjectId === project.id || r.toProjectId === project.id);
    const planPane = el('div', { className: 'sp-pane', 'data-pane': 'planning', id: 'obj-extra-details' }, ...prExtras.children);
    if (projRoutes.length > 0) {
      const chips = projRoutes.map((r) => {
        const isOut = r.fromProjectId === project.id;
        const otherId = isOut ? r.toProjectId : r.fromProjectId;
        const otherProj = this.model.projectById.get(otherId);
        const dirText = isOut ? ('→ ' + (otherProj ? otherProj.shortName : '')) : ('← ' + (otherProj ? otherProj.shortName : ''));
        return el('button', { type: 'button', className: 'route-chip', text: dirText + ': ' + r.label, onClick: () => this.scene.focusIsland(otherId) });
      });
      planPane.appendChild(this._spSection('Handelsrouten', el('div', { className: 'detail-routes' }, ...chips)));
    }
    this.elDetailBar.append(
      el('div', { className: 'detail-top sp-legacy-head' },
        el('div', { className: 'detail-head-left' },
          el('div', { className: 'detail-meta' }, dot, el('span', { text: 'Projekt-Insel · ' + project.summary.done + '/' + project.summary.total + ' APs erledigt · ' + project.phases.length + ' Phasen' })),
          nameInput
        ),
        el('div', { className: 'detail-controls' }, closeBtn)
      ),
      el('div', { className: 'sp-pane sp-form', 'data-pane': 'overview' },
        this._spRow('Kurzname', el('span', { id: 'obj-proj-shortname', className: 'sp-readonly', text: project.shortName || '' })),
        this._spRow('Kategorie', catInput),
        this._spRow('Farbe', colorSel),
        this._spRow('Start', el('div', { className: 'date-wrap', title: 'Starttermin des Projekts' }, prStartInput, prStartClear)),
        this._spRow('Fällig', el('div', { className: 'date-wrap', title: 'Endtermin des Projekts' }, prDueInput, prDueClear), prDateWarn),
        this._spRow('Beschreibung', projDescInput),
        prRoll ? el('div', { id: 'obj-proj-rollup', className: 'rollup-bar', text: prRoll }) : null
      ),
      planPane
    );
  },
};
