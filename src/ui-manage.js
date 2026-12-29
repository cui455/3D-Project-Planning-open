// Verwalten-Panel: Projekte, Phasen, Arbeitspakete, Handelsrouten anlegen und löschen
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

export const manageMethods = {
  setManageOpen(open, tab, preselect) {
    this.manageOpen = Boolean(open);
    if (tab) this.manageTab = tab;
    if (preselect) this._managePreselect = preselect;
    this.elManageBtn.setAttribute('aria-expanded', String(this.manageOpen));
    this.elManageBtn.classList.toggle('active', this.manageOpen);
    this.elManagePanel.hidden = !this.manageOpen;
    if (this.manageOpen) this._renderManagePanel();
  },

  // --- Verwalten-Menü links oben (Erstellen & Löschen) ---
  _renderManagePanel() {
    this.elManagePanel.replaceChildren();

    const tabs = [
      { id: 'project', label: '+ Projekt' },
      { id: 'phase', label: '+ Phase' },
      { id: 'ap', label: '+ AP' },
      { id: 'route', label: 'Routen' },
      { id: 'delete', label: 'Löschen' },
    ];

    const tabBar = el('div', { className: 'manage-tabs', role: 'tablist' },
      ...tabs.map((t) => el('button', {
        type: 'button',
        role: 'tab',
        className: 'manage-tab' + (this.manageTab === t.id ? ' is-active' : ''),
        'aria-selected': String(this.manageTab === t.id),
        'data-tab': t.id,
        text: t.label,
        onClick: () => {
          this.manageTab = t.id;
          this._renderManagePanel();
        },
      }))
    );

    const body = el('div', { className: 'manage-body' });

    if (this.manageTab === 'project') {
      this._renderTabProject(body);
    } else if (this.manageTab === 'phase') {
      this._renderTabPhase(body);
    } else if (this.manageTab === 'ap') {
      this._renderTabAp(body);
    } else if (this.manageTab === 'route') {
      this._renderTabRoute(body);
    } else {
      this._renderTabDelete(body);
    }

    this.elManagePanel.append(tabBar, body);
  },

  _renderTabProject(container) {
    const inpName = el('input', { id: 'inp-proj-name', type: 'text', className: 'field-input', placeholder: 'z. B. Website-Relaunch' });
    const templates = this.model.getAllTemplates();
    const selTemplate = el('select', { id: 'sel-proj-template', className: 'field-select' },
      ...templates.map((t) => el('option', { value: t.id, text: (t.builtin ? '' : '★ ') + t.name }))
    );
    const delTplBtn = el('button', {
      id: 'btn-del-template',
      type: 'button',
      className: 'obj-mini-btn',
      text: '×',
      title: 'Eigene Vorlage löschen',
      disabled: true,
      onClick: () => {
        const chosen = templates.find((t) => t.id === selTemplate.value);
        if (!chosen || chosen.builtin) return;
        this.actions.deleteCustomTemplate(chosen.id);
        this.showToast('Vorlage gelöscht.');
      },
    });
    selTemplate.addEventListener('change', () => {
      const chosen = templates.find((t) => t.id === selTemplate.value);
      delTplBtn.disabled = !chosen || Boolean(chosen.builtin);
      if (chosen && chosen.category && !inpCatCustom.value.trim()) {
        selCat.value = PROJECT_CATEGORIES.includes(chosen.category) ? chosen.category : '';
      }
    });
    const selCat = el('select', { id: 'sel-proj-category', className: 'field-select' },
      el('option', { value: '', text: 'Keine Kategorie' }),
      ...this.model.getCategories().map((c) => el('option', { value: c, text: c }))
    );
    const inpCatCustom = el('input', { id: 'inp-proj-category-custom', type: 'text', className: 'field-input', placeholder: 'oder eigene Kategorie…', maxlength: '60' });
    const inpDesc = el('textarea', { id: 'inp-proj-desc', className: 'field-textarea', rows: '2', placeholder: 'Kurze Beschreibung (optional)' });

    const swatchRow = createColorPicker({ id: 'new-proj-color', value: this.selectedNewColor, onChange: (hex) => { this.selectedNewColor = hex; } });

    const submitBtn = el('button', {
      id: 'btn-create-proj',
      type: 'button',
      className: 'primary-btn',
      text: 'Neue Insel erstellen',
      onClick: () => {
        const name = inpName.value.trim();
        if (!name) {
          this.showToast('Bitte einen Projektnamen eingeben.', true);
          inpName.focus();
          return;
        }
        const category = inpCatCustom.value.trim() || selCat.value;
        const created = this.actions.createProject({
          name,
          color: this.selectedNewColor,
          category,
          templateId: selTemplate.value,
          description: inpDesc.value.trim(),
        });
        if (created) {
          inpName.value = '';
          inpDesc.value = '';
          this.showToast('Insel „' + created.name + '“ erstellt.');
        }
      },
    });

    container.append(
      el('label', { className: 'field-label', for: 'inp-proj-name', text: 'Projektname' }),
      inpName,
      el('div', { className: 'field-label', text: 'Inselfarbe (ohne Rot/Gelb/Grün)' }),
      swatchRow,
      el('label', { className: 'field-label', for: 'sel-proj-template', text: 'Projekt-Vorlage' }),
      el('div', { className: 'tpl-row' }, selTemplate, delTplBtn),
      el('label', { className: 'field-label', for: 'sel-proj-category', text: 'Kategorie / Bereich (optional)' }),
      el('div', { className: 'field-row-2' }, selCat, inpCatCustom),
      el('label', { className: 'field-label', for: 'inp-proj-desc', text: 'Beschreibung' }),
      inpDesc,
      submitBtn
    );
  },

  _renderTabPhase(container) {
    if (this.model.projects.length === 0) {
      container.append(el('div', { className: 'empty-hint', text: 'Erstelle zuerst ein Projekt.' }));
      return;
    }
    const selProj = el('select', { id: 'sel-phase-proj', className: 'field-select' },
      ...this.model.projects.map((p) => el('option', { value: p.id, text: p.name }))
    );
    const defaultProjId = (this._managePreselect && this._managePreselect.projectId) || this.currentState.selectedProjectId;
    if (defaultProjId && this.model.projectById.has(defaultProjId)) selProj.value = defaultProjId;

    const inpName = el('input', { id: 'inp-phase-name', type: 'text', className: 'field-input', placeholder: 'z. B. Phase 1 – Konzeption' });
    const selKind = el('select', { id: 'sel-phase-kind', className: 'field-select' },
      ...KIND_OPTIONS.map((k) => el('option', { value: k.value, text: k.label }))
    );
    const inpDesc = el('input', { id: 'inp-phase-desc', type: 'text', className: 'field-input', placeholder: 'Beschreibung (optional)' });

    const submitBtn = el('button', {
      id: 'btn-create-phase',
      type: 'button',
      className: 'primary-btn',
      text: 'Phase / Terrasse erstellen',
      onClick: () => {
        const name = inpName.value.trim();
        if (!name) {
          this.showToast('Bitte einen Phasennamen eingeben.', true);
          inpName.focus();
          return;
        }
        const created = this.actions.createPhase({
          projectId: selProj.value,
          name,
          kind: selKind.value,
          description: inpDesc.value.trim(),
        });
        if (created) {
          inpName.value = '';
          inpDesc.value = '';
          this.showToast('Phase „' + created.name + '“ erstellt.');
        }
      },
    });

    container.append(
      el('label', { className: 'field-label', for: 'sel-phase-proj', text: 'Ziel-Projekt' }),
      selProj,
      el('label', { className: 'field-label', for: 'inp-phase-name', text: 'Phasenname' }),
      inpName,
      el('label', { className: 'field-label', for: 'sel-phase-kind', text: 'Phasentyp' }),
      selKind,
      el('label', { className: 'field-label', for: 'inp-phase-desc', text: 'Beschreibung' }),
      inpDesc,
      submitBtn
    );
  },

  _renderTabAp(container) {
    if (this.model.projects.length === 0) {
      container.append(el('div', { className: 'empty-hint', text: 'Erstelle zuerst ein Projekt und eine Phase.' }));
      return;
    }
    const selProj = el('select', { id: 'sel-ap-proj', className: 'field-select' },
      ...this.model.projects.map((p) => el('option', { value: p.id, text: p.name }))
    );
    const selPhase = el('select', { id: 'sel-ap-phase', className: 'field-select' });

    const populatePhases = (projId, preferredPhaseId) => {
      selPhase.replaceChildren();
      const proj = this.model.projectById.get(projId);
      if (!proj || proj.phases.length === 0) {
        selPhase.appendChild(el('option', { value: '', text: '— Keine Phase vorhanden —' }));
        return;
      }
      for (const ph of proj.phases) {
        selPhase.appendChild(el('option', { value: ph.id, text: ph.name }));
      }
      if (preferredPhaseId && proj.phases.some((x) => x.id === preferredPhaseId)) {
        selPhase.value = preferredPhaseId;
      }
    };

    const preProj = (this._managePreselect && this._managePreselect.projectId) || this.currentState.selectedProjectId;
    const prePhase = (this._managePreselect && this._managePreselect.phaseId) || this.currentState.selectedPhaseId;
    if (preProj && this.model.projectById.has(preProj)) selProj.value = preProj;
    populatePhases(selProj.value, prePhase);
    selProj.addEventListener('change', () => populatePhases(selProj.value, null));

    const inpName = el('input', { id: 'inp-ap-name', type: 'text', className: 'field-input', placeholder: 'z. B. Prototyp abnehmen' });
    const selStatus = el('select', { id: 'sel-ap-status', className: 'field-select' },
      ...STATUS_OPTIONS.map((s) => el('option', { value: s.value, text: s.label }))
    );
    const inpStart = createDateInput({ id: 'inp-ap-start', className: 'field-input', ariaLabel: 'Startdatum' });
    const inpDue = createDateInput({ id: 'inp-ap-due', className: 'field-input', ariaLabel: 'Fälligkeitsdatum' });
    const inpMs = el('input', { id: 'inp-ap-milestone', type: 'checkbox' });
    const selPriority = el('select', { id: 'sel-ap-priority', className: 'field-select' },
      ...PRIORITY_OPTIONS.map((p) => el('option', { value: p.value, text: p.label }))
    );
    const inpDesc = el('textarea', { id: 'inp-ap-desc', className: 'field-textarea', rows: '2', placeholder: 'Beschreibung (optional)' });
    const inpEffort = el('input', { id: 'inp-ap-effort', type: 'number', step: '0.5', min: '0', className: 'field-input', placeholder: 'z. B. 2.5', 'aria-label': 'Aufwand in Stunden' });
    const inpBudget = el('input', { id: 'inp-ap-budget', type: 'number', step: '10', min: '0', className: 'field-input', placeholder: 'z. B. 1500', 'aria-label': 'Budget in Euro' });

    const submitBtn = el('button', {
      id: 'btn-create-ap',
      type: 'button',
      className: 'primary-btn',
      text: 'Arbeitspaket erstellen',
      onClick: () => {
        const name = inpName.value.trim();
        if (!selPhase.value) {
          this.showToast('Bitte zuerst eine Phase für dieses Projekt anlegen.', true);
          return;
        }
        if (!name) {
          this.showToast('Bitte einen Namen für das Arbeitspaket eingeben.', true);
          inpName.focus();
          return;
        }
        const created = this.actions.createAp({
          projectId: selProj.value,
          phaseId: selPhase.value,
          name,
          status: selStatus.value,
          startDate: readDateInputIso(inpStart) || null,
          due: readDateInputIso(inpDue) || null,
          isMilestone: inpMs.checked,
          priority: selPriority.value,
          description: inpDesc.value.trim(),
          effortHours: inpEffort.value === '' ? null : Number(inpEffort.value),
          budgetEur: inpBudget.value === '' ? null : Number(inpBudget.value),
        });
        if (created) {
          inpEffort.value = '';
          inpBudget.value = '';
          inpName.value = '';
          inpStart.value = '';
          inpDue.value = '';
          inpMs.checked = false;
          selPriority.value = '';
          inpDesc.value = '';
          this.showToast('Arbeitspaket „' + created.name + '“ erstellt.');
        }
      },
    });

    container.append(
      el('label', { className: 'field-label', for: 'sel-ap-proj', text: 'Projekt' }),
      selProj,
      el('label', { className: 'field-label', for: 'sel-ap-phase', text: 'Phase' }),
      selPhase,
      el('label', { className: 'field-label', for: 'inp-ap-name', text: 'Name des Arbeitspakets' }),
      inpName,
      el('div', { className: 'field-row-2' },
        el('div', {}, el('label', { className: 'field-label', for: 'sel-ap-status', text: 'Status' }), selStatus),
        el('div', {}, el('label', { className: 'field-label', for: 'inp-ap-due', text: 'Termin (optional)' }), inpDue)
      ),
      el('div', { className: 'field-row-2' },
        el('div', {}, el('label', { className: 'field-label', for: 'inp-ap-start', text: 'Startdatum (optional)' }), inpStart),
        el('div', { className: 'field-check-wrap' }, el('label', { className: 'field-check-lbl' }, inpMs, el('span', { text: '◆ Als Meilenstein' })))
      ),
      el('label', { className: 'field-label', for: 'sel-ap-priority', text: 'Priorität (optional)' }),
      selPriority,
      el('div', { className: 'field-row-2' },
        el('div', {}, el('label', { className: 'field-label', for: 'inp-ap-effort', text: 'Aufwand (h):' }), inpEffort),
        el('div', {}, el('label', { className: 'field-label', for: 'inp-ap-budget', text: 'Budget (€):' }), inpBudget)
      ),
      el('label', { className: 'field-label', for: 'inp-ap-desc', text: 'Beschreibung' }),
      inpDesc,
      submitBtn
    );
  },

  _renderTabRoute(container) {
    if (this.model.projects.length < 2) {
      container.append(el('div', { className: 'empty-hint', text: 'Mindestens 2 Projekte nötig.' }));
      return;
    }
    const selFrom = el('select', { id: 'sel-route-from', className: 'field-select' },
      ...this.model.projects.map((p) => el('option', { value: p.id, text: p.shortName }))
    );
    const selTo = el('select', { id: 'sel-route-to', className: 'field-select' },
      ...this.model.projects.map((p) => el('option', { value: p.id, text: p.shortName }))
    );
    if (this.model.projects.length >= 2) selTo.value = this.model.projects[1].id;

    const inpLabel = el('input', { id: 'inp-route-label', type: 'text', className: 'field-input', placeholder: 'z. B. Datenübergabe / Abhängigkeit' });
    const addBtn = el('button', {
      id: 'btn-create-route',
      type: 'button',
      className: 'primary-btn',
      text: 'Handelsroute anlegen',
      onClick: () => {
        if (selFrom.value === selTo.value) {
          this.showToast('Quelle und Ziel müssen verschiedene Projekte sein.', true);
          return;
        }
        const created = this.actions.createTradeRoute({
          fromProjectId: selFrom.value,
          toProjectId: selTo.value,
          label: inpLabel.value.trim() || 'Schnittstelle',
        });
        if (created) {
          inpLabel.value = '';
          this.showToast('Handelsroute hinzugefügt.');
        }
      },
    });

    const list = el('div', { className: 'route-list' });
    for (const r of this.model.tradeRoutes) {
      const fp = this.model.projectById.get(r.fromProjectId);
      const tp = this.model.projectById.get(r.toProjectId);
      list.appendChild(el('div', { className: 'route-list-row' },
        el('span', { className: 'route-list-text', text: (fp ? fp.shortName : '?') + ' → ' + (tp ? tp.shortName : '?') + ': ' + r.label }),
        el('button', {
          type: 'button',
          className: 'mini-danger-btn',
          text: '×',
          title: 'Route entfernen',
          onClick: () => {
            this.actions.deleteTradeRoute(r.id);
            this.showToast('Handelsroute entfernt.');
          },
        })
      ));
    }

    container.append(
      el('div', { className: 'field-row-2' },
        el('div', {}, el('label', { className: 'field-label', for: 'sel-route-from', text: 'Von Insel' }), selFrom),
        el('div', {}, el('label', { className: 'field-label', for: 'sel-route-to', text: 'Nach Insel' }), selTo)
      ),
      el('label', { className: 'field-label', for: 'inp-route-label', text: 'Bezeichnung' }),
      inpLabel,
      addBtn,
      el('div', { className: 'field-label', text: 'Bestehende Routen (' + this.model.tradeRoutes.length + ')' }),
      list
    );
  },

  _renderTabDelete(container) {
    const selType = el('select', { id: 'sel-del-type', className: 'field-select' },
      el('option', { value: 'ap', text: 'Arbeitspaket löschen' }),
      el('option', { value: 'phase', text: 'Phase löschen (inkl. APs)' }),
      el('option', { value: 'project', text: 'Projekt / Insel löschen' })
    );
    const selProj = el('select', { id: 'sel-del-proj', className: 'field-select' });
    const selPhase = el('select', { id: 'sel-del-phase', className: 'field-select' });
    const selAp = el('select', { id: 'sel-del-ap', className: 'field-select' });

    const wrapPhase = el('div', {}, el('label', { className: 'field-label', for: 'sel-del-phase', text: 'Phase' }), selPhase);
    const wrapAp = el('div', {}, el('label', { className: 'field-label', for: 'sel-del-ap', text: 'Arbeitspaket' }), selAp);

    let armed = false;
    const delBtn = el('button', { id: 'btn-del-confirm', type: 'button', className: 'danger-btn', text: 'Ausgewähltes löschen' });
    const disarm = () => {
      armed = false;
      delBtn.textContent = 'Ausgewähltes löschen';
      delBtn.classList.remove('is-armed');
    };

    const fillProjects = () => {
      selProj.replaceChildren();
      for (const p of this.model.projects) {
        selProj.appendChild(el('option', { value: p.id, text: p.name }));
      }
      if (this.currentState.selectedProjectId && this.model.projectById.has(this.currentState.selectedProjectId)) {
        selProj.value = this.currentState.selectedProjectId;
      }
      fillPhases();
    };

    const fillPhases = () => {
      selPhase.replaceChildren();
      const proj = this.model.projectById.get(selProj.value);
      if (proj) {
        for (const ph of proj.phases) {
          selPhase.appendChild(el('option', { value: ph.id, text: ph.name }));
        }
        if (this.currentState.selectedPhaseId && proj.phases.some((x) => x.id === this.currentState.selectedPhaseId)) {
          selPhase.value = this.currentState.selectedPhaseId;
        }
      }
      fillAps();
    };

    const fillAps = () => {
      selAp.replaceChildren();
      const ph = this.model.phaseById.get(selPhase.value);
      if (ph) {
        for (const ap of ph.aps) {
          selAp.appendChild(el('option', { value: ap.id, text: ap.name }));
        }
        if (this.currentState.selectedApId && ph.aps.some((x) => x.id === this.currentState.selectedApId)) {
          selAp.value = this.currentState.selectedApId;
        }
      }
    };

    const syncVisibility = () => {
      const t = selType.value;
      wrapPhase.hidden = t === 'project';
      wrapAp.hidden = t !== 'ap';
      disarm();
    };

    selType.addEventListener('change', syncVisibility);
    selProj.addEventListener('change', () => { fillPhases(); disarm(); });
    selPhase.addEventListener('change', () => { fillAps(); disarm(); });
    selAp.addEventListener('change', disarm);

    delBtn.addEventListener('click', () => {
      const t = selType.value;
      const targetId = t === 'project' ? selProj.value : (t === 'phase' ? selPhase.value : selAp.value);
      if (!targetId) {
        this.showToast('Kein Element zum Löschen ausgewählt.', true);
        return;
      }
      if (!armed) {
        armed = true;
        delBtn.textContent = 'Wirklich löschen? (Nochmal klicken)';
        delBtn.classList.add('is-armed');
        return;
      }
      disarm();
      if (t === 'project') {
        this.actions.deleteProject(targetId);
        this.showToast('Projekt gelöscht.');
      } else if (t === 'phase') {
        this.actions.deletePhase(targetId);
        this.showToast('Phase gelöscht.');
      } else {
        this.actions.deleteAp(targetId);
        this.showToast('Arbeitspaket gelöscht.');
      }
    });

    fillProjects();
    syncVisibility();

    // Ausgangsstand zurücksetzen (2-Klick)
    let resetArmed = false;
    const resetBtn = el('button', {
      id: 'btn-reset-seed',
      type: 'button',
      className: 'secondary-danger-btn',
      text: 'Auf Ausgangsstand zurücksetzen',
      onClick: () => {
        if (!resetArmed) {
          resetArmed = true;
          resetBtn.textContent = 'Wirklich alles zurücksetzen? (Klick)';
          resetBtn.classList.add('is-armed');
          return;
        }
        resetArmed = false;
        this.actions.resetToSeed();
        this.showToast('Ausgangsstand (Beispieldaten) wiederhergestellt.');
      },
    });

    container.append(
      el('label', { className: 'field-label', for: 'sel-del-type', text: 'Was soll gelöscht werden?' }),
      selType,
      el('label', { className: 'field-label', for: 'sel-del-proj', text: 'Projekt' }),
      selProj,
      wrapPhase,
      wrapAp,
      delBtn,
      el('hr', { className: 'panel-divider' }),
      resetBtn
    );
  },
};
