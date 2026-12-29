// Dialoge (Willkommensfenster, Kalenderexport, Import-Rückfrage, Sicherungen) und Tastaturkürzel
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
import { closeGuide, getLang, openGuide, setLang } from './i18n.js';

// „1 Projekt · 12 APs“ – Einzahl/Mehrzahl korrekt
function countText(projects, aps) {
  return (projects === 1 ? '1 Projekt' : projects + ' Projekte') + ' · ' + (aps === 1 ? '1 AP' : aps + ' APs');
}

export const dialogMethods = {
  openIcsModal() {
    if (!this.elIcsBackdrop || !this.elIcsModal) return;
    const info = getIcsScopeInfo(this.model, this.currentState);
    this.icsModalOpen = true;
    this.elIcsModal.replaceChildren();

    const btnSelected = el('button', {
      id: 'ics-btn-selected',
      type: 'button',
      className: 'modal-opt-btn' + (info.canExportSelected ? ' is-primary' : ''),
      disabled: !info.canExportSelected,
      onClick: () => {
        const res = this.actions.exportIcs({ scope: info.selectedScope, targetId: info.selectedTargetId });
        this.closeIcsModal();
        if (res && res.ok) {
          this.showToast(res.count + (res.count === 1 ? ' Termin' : ' Termine') + ' als .ics exportiert (' + res.filename + ')');
        }
      },
    },
      el('span', { className: 'modal-opt-title', text: info.selectedLabel }),
      !info.canExportSelected ? el('span', { className: 'modal-opt-hint', text: info.disabledHint }) : null
    );

    const btnAll = el('button', {
      id: 'ics-btn-all',
      type: 'button',
      className: 'modal-opt-btn',
      disabled: info.allCount === 0,
      onClick: () => {
        const res = this.actions.exportIcs({ scope: 'all' });
        this.closeIcsModal();
        if (res && res.ok) {
          this.showToast(res.count + ' Termine als .ics exportiert (' + res.filename + ')');
        }
      },
    },
      el('span', { className: 'modal-opt-title', text: 'Alle offenen Termine (' + info.allCount + ')' }),
      el('span', { className: 'modal-opt-hint', text: 'Exportiert alle nicht erledigten / nicht entfallenen APs mit Fälligkeitsdatum' })
    );

    const btnCancel = el('button', {
      id: 'ics-btn-cancel',
      type: 'button',
      className: 'hud-btn modal-cancel-btn',
      text: 'Abbrechen',
      onClick: () => this.closeIcsModal(),
    });

    this.elIcsModal.append(
      el('div', { className: 'modal-head' },
        el('h3', { id: 'ics-modal-title', className: 'modal-title', text: 'Kalenderexport (.ics)' }),
        el('button', { type: 'button', className: 'detail-close', text: '×', 'aria-label': 'Schließen', onClick: () => this.closeIcsModal() })
      ),
      el('p', { className: 'modal-desc', text: 'Welche Termine sollen als .ics-Kalenderdatei exportiert werden?' }),
      el('div', { className: 'modal-options' }, btnSelected, btnAll),
      el('div', { className: 'modal-foot' }, btnCancel)
    );

    this.elIcsBackdrop.hidden = false;
    (info.canExportSelected ? btnSelected : btnAll).focus();
  },

  closeIcsModal() {
    this.icsModalOpen = false;
    if (this.elIcsBackdrop) this.elIcsBackdrop.hidden = true;
  },

  // ---------- Allgemeiner Dialog ----------
  openAppModal(title, children, { wide = false, focus = null, onClose = null } = {}) {
    if (!this.elAppModalBackdrop || !this.elAppModal) return;
    this._appModalReturnFocus = document.activeElement;
    this.appModalOpen = true;
    this._appModalOnClose = onClose;
    this.elAppModal.classList.toggle('app-modal-wide', wide);
    this.elAppModal.replaceChildren(
      el('div', { className: 'modal-head' },
        el('h3', { id: 'app-modal-title', className: 'modal-title', text: title }),
        el('button', { type: 'button', className: 'detail-close', text: '×', 'aria-label': 'Schließen', onClick: () => this.closeAppModal() })
      ),
      ...children
    );
    this.elAppModalBackdrop.hidden = false;
    if (focus && typeof focus.focus === 'function') focus.focus();
  },

  closeAppModal() {
    if (!this.appModalOpen) return;
    this.appModalOpen = false;
    if (this.elAppModalBackdrop) this.elAppModalBackdrop.hidden = true;
    const back = this._appModalReturnFocus;
    if (back && typeof back.focus === 'function' && document.contains(back)) back.focus();
    const onClose = this._appModalOnClose;
    this._appModalOnClose = null;
    if (onClose) onClose();
  },

  _countAps() {
    let n = 0;
    for (const p of this.model.projects) for (const ph of p.phases) n += ph.aps.length;
    return n;
  },

  // Rückfrage vor dem Import: zeigt, was ersetzt wird, und weist auf die automatische Sicherung hin
  confirmImport(fileName, preview, onConfirm) {
    const savedAt = preview.savedAt && !Number.isNaN(new Date(preview.savedAt).getTime()) ? formatDateTimeDe(preview.savedAt) : '—';
    const btnOk = el('button', {
      id: 'import-confirm-btn', type: 'button', className: 'primary-btn',
      text: 'Ersetzen & laden',
      onClick: async () => { this.closeAppModal(); await onConfirm(); },
    });
    const btnCancel = el('button', {
      id: 'import-cancel-btn', type: 'button', className: 'hud-btn modal-cancel-btn', text: 'Abbrechen',
      onClick: () => this.closeAppModal(),
    });
    this.openAppModal('JSON importieren', [
      el('p', { className: 'modal-desc', text: 'Der Import ersetzt den kompletten aktuellen Stand.' }),
      el('dl', { className: 'modal-facts' },
        el('dt', { text: 'Datei' }), el('dd', { 'data-no-translate': 'true', text: fileName }),
        el('dt', { text: 'Gespeichert am' }), el('dd', { text: savedAt }),
        el('dt', { text: 'Inhalt der Datei' }), el('dd', { text: countText(preview.projects, preview.aps) }),
        el('dt', { text: 'Aktueller Stand' }), el('dd', { text: countText(this.model.projects.length, this._countAps()) })
      ),
      el('p', { className: 'modal-opt-hint', text: 'Der aktuelle Stand wird vorher automatisch gesichert (⋯ › Sicherungen) und lässt sich mit Rückgängig (⌘Z) zurückholen.' }),
      el('div', { className: 'modal-foot' }, btnCancel, btnOk),
    ], { focus: btnCancel });
  },

  // ---------- Willkommensfenster (erster Start, danach über Anleitung & Hilfe) ----------
  openWelcomeModal() {
    closeGuide();
    const kind = this.actions.worldKind();

    const langBtn = (lang, text) => el('button', {
      type: 'button', className: 'hmm-lang-btn', lang, 'data-lang': lang, text,
      onClick: () => setLang(lang),
    });
    const langRow = el('div', { className: 'hmm-lang welcome-lang', role: 'group', 'aria-label': 'Language / Sprache' },
      langBtn('en', 'EN · English'), langBtn('de', 'DE · Deutsch'));
    for (const b of langRow.children) {
      const on = b.dataset.lang === getLang();
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    }

    // Eigene Daten werden erst nach einem zweiten Klick ersetzt
    const option = (id, title, hint, primary, run, replaces) => {
      let armed = false;
      const titleEl = el('span', { className: 'modal-opt-title', text: title });
      return el('button', {
        id, type: 'button', className: 'modal-opt-btn' + (primary ? ' is-primary' : ''),
        onClick: (ev) => {
          if (replaces && !armed) {
            armed = true;
            titleEl.textContent = 'Aktuelle Welt wirklich ersetzen? (Klick)';
            ev.currentTarget.classList.add('is-armed');
            return;
          }
          this.closeAppModal();
          run();
        },
      }, titleEl, el('span', { className: 'modal-opt-hint', text: hint }));
    };
    const own = kind === 'own';
    const options = [];
    if (own) {
      options.push(option('welcome-continue', 'Mit meiner Welt weitermachen', 'Schließt dieses Fenster, deine Daten bleiben unverändert.', true, () => {}, false));
    }
    options.push(
      option('welcome-sample', 'Mit der Musterwelt starten', 'Vier Beispielprojekte zum Ausprobieren und Verändern.', !own, () => {
        if (kind !== 'sample') this.actions.startWorld('sample');
        this.switchView('inselwelt');
      }, own),
      option('welcome-empty', 'Mit einer leeren Welt starten', 'Ohne Beispiele – du legst gleich dein erstes Projekt an.', false, () => {
        if (kind !== 'empty') this.actions.startWorld('empty');
        this.switchView('inselwelt');
        this.setManageOpen(true, 'project');
      }, own),
    );

    this.openAppModal('Willkommen bei 3D Project Planning', [
      langRow,
      el('p', { className: 'modal-desc welcome-lead', text: 'Projektplanung mit 3D-Darstellung für eine bessere Übersicht.' }),
      el('p', { className: 'modal-desc', text: 'Jede Insel ist ein Projekt, jedes Plateau eine Phase und jedes Gebäude ein Arbeitspaket.' }),
      el('p', { className: 'modal-desc', text: 'Die mitgelieferte Inselwelt ist ein Muster. Du kannst sie beliebig verändern oder mit einer komplett leeren Welt starten.' }),
      el('div', { className: 'modal-options' }, ...options),
      own ? el('p', { className: 'modal-opt-hint', text: 'Vor dem Ersetzen wird die aktuelle Welt automatisch gesichert (⋯ › Sicherungen).' }) : null,
      el('div', { className: 'welcome-help' },
        el('button', { id: 'welcome-guide', type: 'button', className: 'hud-btn modal-cancel-btn', text: 'Anleitung & Hilfe', onClick: () => openGuide() }),
        el('p', { className: 'modal-opt-hint', text: 'Dieses Fenster findest du jederzeit wieder unter ⋯ › Anleitung & Hilfe.' })
      ),
    ].filter(Boolean), { wide: true, focus: options[0], onClose: () => this.actions.markWelcomeSeen() });
  },

  openBackupsModal() {
    const reasonLabel = {
      start: 'Beim Start',
      interval: 'Automatisch',
      import: 'Vor Import',
      reset: 'Vor Zurücksetzen',
      restore: 'Vor Wiederherstellung',
    };
    const list = this.actions.listBackups();
    const items = list.map((b) => {
      let armed = false;
      const btn = el('button', {
        type: 'button', className: 'secondary-danger-btn backup-restore-btn', text: 'Wiederherstellen',
        'data-backup-id': b.id,
        onClick: async () => {
          if (!armed) {
            armed = true;
            btn.textContent = 'Wirklich? (Klick)';
            btn.classList.add('is-armed');
            return;
          }
          const res = await this.actions.restoreBackup(b.id);
          this.closeAppModal();
          if (res.ok) this.showToast('Sicherung vom ' + formatDateTimeDe(res.at) + ' wiederhergestellt.');
          else this.showToast('Wiederherstellen fehlgeschlagen: ' + res.error, true);
        },
      });
      return el('li', { className: 'backup-item' },
        el('div', { className: 'backup-meta' },
          el('span', { className: 'backup-when', text: formatDateTimeDe(b.at) }),
          el('span', { className: 'backup-info', text: (reasonLabel[b.reason] || 'Automatisch') + ' · ' + countText(b.projects, b.aps) })
        ),
        btn
      );
    });
    const btnClose = el('button', { type: 'button', className: 'hud-btn modal-cancel-btn', text: 'Schließen', onClick: () => this.closeAppModal() });
    this.openAppModal('Sicherungen', [
      el('p', { className: 'modal-desc', text: 'Die App sichert deinen Stand automatisch im Browser: beim Start, höchstens alle 30 Minuten sowie vor Import, Zurücksetzen und Wiederherstellen.' }),
      items.length
        ? el('ul', { id: 'backup-list', className: 'backup-list' }, ...items)
        : el('p', { className: 'cockpit-empty', text: 'Noch keine Sicherungen vorhanden.' }),
      el('p', { className: 'modal-opt-hint', text: 'Sicherungen liegen nur in diesem Browser. Für ein echtes Backup regelmäßig ⋯ › JSON exportieren (⌘S).' }),
      el('div', { className: 'modal-foot' }, btnClose),
    ], { wide: true, focus: btnClose });
  },

  // ---------- Tastaturkürzel ----------
  _bindShortcuts() {
    const isTyping = (t) => {
      if (!t || !(t instanceof Element)) return false;
      if (t.isContentEditable) return true;
      const tag = t.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (tag === 'INPUT') {
        const type = (t.getAttribute('type') || 'text').toLowerCase();
        return !['checkbox', 'radio', 'button', 'submit', 'range', 'color'].includes(type);
      }
      return false;
    };
    // Zustand vor allen anderen Esc-Behandlern merken: Esc schließt immer nur die oberste Ebene
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') this._escHudWasOpen = Boolean(this._hudMenuOpen);
    }, true);
    document.addEventListener('keydown', (ev) => {
      if (ev.defaultPrevented) return;
      const mod = ev.metaKey || ev.ctrlKey;
      const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
      if (ev.key === 'Escape' && this.appModalOpen) {
        ev.preventDefault();
        this.closeAppModal();
        return;
      }
      if (ev.key === 'Escape' && !this.icsModalOpen) {
        const dp = document.getElementById('dp-popover');
        const guideBd = document.getElementById('guide-backdrop');
        const blocking = (dp && !dp.hidden) || (guideBd && !guideBd.hidden) || this._escHudWasOpen;
        if (!blocking && this.manageOpen) { ev.preventDefault(); this.setManageOpen(false); return; }
        if (!blocking && this.filterOpen) { ev.preventDefault(); this.setFilterOpen(false); return; }
      }
      // ⌘S / Strg+S: Stand als Datei sichern – auch während der Eingabe
      if (mod && !ev.altKey && key === 's') {
        ev.preventDefault();
        this.elBtnSaveFile.click();
        return;
      }
      if (isTyping(ev.target)) return; // Texteingaben behalten ihr eigenes Rückgängig
      if (this.appModalOpen || this.icsModalOpen) return;
      if (mod && !ev.altKey && key === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) this.redo(); else this.undo();
        return;
      }
      if (mod && !ev.altKey && key === 'y') {
        ev.preventDefault();
        this.redo();
        return;
      }
      if (mod || ev.altKey) return;
      const guideOpen = document.getElementById('guide-backdrop') && !document.getElementById('guide-backdrop').hidden;
      if (guideOpen) return;
      const views = { 1: 'inselwelt', 2: 'terminliste', 3: 'kanban', 4: 'zeitleiste' };
      if (views[key]) {
        ev.preventDefault();
        this.switchView(views[key]);
        return;
      }
      if (key === 'f' || key === '/') {
        ev.preventDefault();
        this.setFilterOpen(true);
        const inp = this.elFilterBar && this.elFilterBar.querySelector('input[type="search"], input[type="text"]');
        if (inp) inp.focus();
        return;
      }
      if (key === 't') { ev.preventDefault(); this.setCockpitOpen(!this.cockpitOpen); return; }
      if (key === 'n') { ev.preventDefault(); this.setManageOpen(true); return; }
      if (key === 'w') {
        ev.preventDefault();
        if (this.activeView !== 'inselwelt') this.switchView('inselwelt');
        this.scene.goToWorld();
        return;
      }
      if (key === '?') {
        ev.preventDefault();
        const g = document.getElementById('btn-guide');
        if (g) g.click();
      }
    });
  },
};
