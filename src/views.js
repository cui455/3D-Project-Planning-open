// Suche & Filter, Terminliste, Kanban-Board und Zeitleiste (Mini-Gantt) – 100 % DOM via createElement/textContent
const STATUS_SHORT = { '': 'Offen', offen: 'Offen', in_arbeit: 'In Arbeit', erledigt: 'Erledigt', entfallen: 'Entfallen' };
import { formatDateDe, TERM_LABEL, todayIso, daysBetween, isValidDate, formatDayMonthShort } from './dates.js';
import { PRIORITY_LABELS } from './data.js';

const STATUS_OPTIONS = [
  { value: 'offen', label: 'Offen' },
  { value: 'in_arbeit', label: 'In Arbeit' },
  { value: 'erledigt', label: 'Erledigt' },
  { value: 'entfallen', label: 'Entfallen' },
];

const PRIORITY_RANK = { hoch: 0, mittel: 1, niedrig: 2, '': 3 };
const TERM_RANK = { ueberfaellig: 0, bald: 1, zukunft: 2, ohne: 3, erledigt: 4, entfallen: 5 };

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (k === 'hidden' || k === 'disabled' || k === 'checked' || k === 'selected') {
      node[k] = Boolean(v);
    } else {
      node.setAttribute(k, String(v));
    }
  }
  for (const c of children) {
    if (c === undefined || c === null || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

export function createEmptyFilter() {
  return { query: '', projectId: '', category: '', status: '', priority: '', term: '', onlyMilestones: false, onlyBlocked: false };
}

export function isFilterActive(f) {
  if (!f) return false;
  return Boolean((f.query && f.query.trim()) || f.projectId || f.category || f.status || f.priority || f.term || f.onlyMilestones || f.onlyBlocked);
}

export function filterModelAps(model, filter, hideEntfallen) {
  const q = (filter && filter.query ? filter.query.trim().toLowerCase() : '');
  const projId = (filter && filter.projectId) || '';
  const cat = (filter && filter.category) || '';
  const st = (filter && filter.status) || '';
  const prio = (filter && filter.priority) || '';
  const term = (filter && filter.term) || '';
  const onlyMs = Boolean(filter && filter.onlyMilestones);
  const onlyBlk = Boolean(filter && filter.onlyBlocked);

  const matched = [];
  const total = model.allAps.length;

  for (const ap of model.allAps) {
    if (hideEntfallen && st !== 'entfallen' && ap.status === 'entfallen') continue;
    if (projId && ap.projectId !== projId) continue;
    if (cat) {
      const p = model.projectById.get(ap.projectId);
      if (!p || (p.category || '') !== cat) continue;
    }

    if (st) {
      const normSt = ap.status || 'offen';
      if (st === 'active') {
        if (normSt !== 'offen' && normSt !== 'in_arbeit') continue;
      } else if (normSt !== st) {
        continue;
      }
    }

    if (prio && (ap.priority || '') !== prio) continue;
    if (onlyMs && !ap.isMilestone) continue;
    if (onlyBlk && !ap.isBlockedEffective) continue;

    if (term) {
      if (term === 'ueberfaellig' && ap.termState !== 'ueberfaellig') continue;
      if (term === 'bald' && ap.termState !== 'bald') continue;
      if (term === 'mit_termin' && !ap.due) continue;
    }

    if (q) {
      const proj = model.projectById.get(ap.projectId);
      const ph = model.phaseById.get(ap.phaseId);
      const clText = (ap.checklist || []).map((c) => c.text).join(' ');
      const hay = [
        ap.name,
        ap.description,
        ap.note,
        ap.blockedReason,
        clText,
        proj ? proj.name : '',
        proj ? proj.shortName : '',
        ph ? ph.name : '',
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) continue;
    }

    matched.push(ap);
  }

  return { matched, total };
}

export function sortApsByUrgency(aps) {
  return aps.slice().sort((a, b) => {
    const ra = TERM_RANK[a.termState] ?? 3;
    const rb = TERM_RANK[b.termState] ?? 3;
    if (ra !== rb) return ra - rb;
    if (a.due && b.due && a.due !== b.due) return a.due.localeCompare(b.due);
    const pa = PRIORITY_RANK[a.priority || ''] ?? 3;
    const pb = PRIORITY_RANK[b.priority || ''] ?? 3;
    if (pa !== pb) return pa - pb;
    return a.name.localeCompare(b.name, 'de');
  });
}

// Aktualisiert nur die .is-selected-Markierung ohne DOM-Neuaufbau oder Scroll-Reset
export function updateViewSelection(container, selectedApId, selectedProjectId = null, selectedPhaseId = null) {
  if (!container) return;
  for (const node of container.querySelectorAll('[data-ap-id]')) {
    node.classList.toggle('is-selected', Boolean(selectedApId && node.getAttribute('data-ap-id') === selectedApId));
  }
  for (const node of container.querySelectorAll('.tl-phase-row[data-phase-id]')) {
    node.classList.toggle('is-selected', Boolean(!selectedApId && selectedPhaseId && node.getAttribute('data-phase-id') === selectedPhaseId));
  }
  for (const node of container.querySelectorAll('.tl-proj-row[data-proj-id]')) {
    node.classList.toggle('is-selected', Boolean(!selectedApId && !selectedPhaseId && selectedProjectId && node.getAttribute('data-proj-id') === selectedProjectId));
  }
}

function makeCategoryBadge(category) {
  if (!category) return null;
  return el('span', { className: 'cat-badge', text: category });
}

function formatRollupShort(effort, budget) {
  const parts = [];
  if (effort > 0) parts.push(String(effort).replace('.', ',') + ' h');
  if (budget > 0) parts.push(Math.round(budget).toLocaleString('de-DE') + ' €');
  return parts.join(' · ');
}

function makePriorityBadge(priority) {
  if (!priority) return null;
  return el('span', {
    className: 'prio-badge prio-' + priority,
    text: 'Prio: ' + (PRIORITY_LABELS[priority] || priority),
  });
}

function makeMilestoneBadge(ap) {
  if (!ap.isMilestone) return null;
  return el('span', { className: 'ms-badge', text: '◆ Meilenstein', title: 'Meilenstein' });
}

function makeBlockerBadge(ap) {
  if (!ap.isBlockedEffective) return null;
  const parts = [];
  if (ap.blocked) parts.push(ap.blockedReason ? 'Blockiert: ' + ap.blockedReason : 'Blockiert');
  if (ap.openDependsOn && ap.openDependsOn.length > 0) {
    parts.push(ap.openDependsOn.length + ' offene ' + (ap.openDependsOn.length === 1 ? 'Abhängigkeit' : 'Abhängigkeiten'));
  }
  const label = ap.blocked ? '⛔ Blockiert' : ('⛓ ' + ap.openDependsOn.length + ' offen');
  return el('span', { className: 'blocker-badge', text: label, title: parts.join(' · ') });
}

function makeChecklistBadge(ap) {
  if (!ap.checklistTotal) return null;
  return el('span', {
    className: 'check-badge' + (ap.checklistDone === ap.checklistTotal ? ' is-done' : ''),
    text: '✓ ' + ap.checklistDone + '/' + ap.checklistTotal,
    title: 'Checkliste: ' + ap.checklistDone + ' von ' + ap.checklistTotal + ' erledigt',
  });
}

function makeTermBadge(ap) {
  const text = ap.due
    ? (TERM_LABEL[ap.termState] || 'Termin') + ' · ' + formatDateDe(ap.due)
    : (ap.status === 'erledigt' ? 'Erledigt' : (ap.status === 'entfallen' ? 'Entfallen' : 'Ohne Termin'));
  return el('span', { className: 'term-badge tm-' + (ap.termState || 'ohne'), text });
}

export function renderDeadlinesView(container, { model, aps, selectedApId, onSelectAp, onJump3D, onChangeStatus }) {
  // Scroll-Position vor dem Neuaufbau sichern
  const prevList = container.querySelector('.deadline-list');
  const savedScrollTop = prevList ? prevList.scrollTop : 0;

  container.replaceChildren();
  const sorted = sortApsByUrgency(aps);

  const head = el('div', { className: 'view-header' },
    el('h2', { className: 'view-title', text: 'Terminliste' }),
    el('span', { className: 'view-count', text: sorted.length + ' Arbeitspakete (nach Dringlichkeit sortiert)' })
  );
  container.appendChild(head);

  if (sorted.length === 0) {
    container.appendChild(el('div', { className: 'view-empty', text: 'Keine Arbeitspakete für die aktuelle Filterauswahl.' }));
    return;
  }

  const list = el('div', { className: 'deadline-list', role: 'list' });
  for (const ap of sorted) {
    const proj = model.projectById.get(ap.projectId);
    const ph = model.phaseById.get(ap.phaseId);
    const dot = el('span', { className: 'dl-dot' });
    dot.style.backgroundColor = proj ? proj.color : '#4f8cff';

    const statusSel = el('select', {
      className: 'dl-status-select',
      'aria-label': 'Status für ' + ap.name,
      onClick: (ev) => ev.stopPropagation(),
      onChange: (ev) => {
        ev.stopPropagation();
        onChangeStatus(ap.id, ev.target.value);
      },
    }, ...STATUS_OPTIONS.map((o) => el('option', { value: o.value, text: o.label })));
    statusSel.value = ap.status || 'offen';

    const btn3d = el('button', {
      type: 'button',
      className: 'dl-3d-btn',
      text: '3D',
      title: 'In der 3D-Inselwelt anfliegen',
      onClick: (ev) => {
        ev.stopPropagation();
        onJump3D(ap.id);
      },
    });

    const subReason = (ap.blocked && ap.blockedReason)
      ? el('div', { className: 'dl-blocker-sub', text: 'Wartet auf: ' + ap.blockedReason })
      : null;

    const row = el('div', {
      className: 'dl-row' + (selectedApId === ap.id ? ' is-selected' : '') + (ap.isMilestone ? ' is-milestone' : ''),
      role: 'listitem',
      'data-ap-id': ap.id,
      onClick: () => onSelectAp(ap.id),
    },
      el('div', { className: 'dl-main' },
        el('div', { className: 'dl-proj' },
          dot,
          el('span', { className: 'dl-proj-name', text: proj ? proj.shortName : '' }),
          proj && proj.category ? makeCategoryBadge(proj.category) : null,
          el('span', { className: 'dl-phase-name', text: ph ? '· ' + ph.shortName : '' })
        ),
        el('div', { className: 'dl-ap-name', text: (ap.isMilestone ? '◆ ' : '') + ap.name }),
        subReason
      ),
      el('div', { className: 'dl-badges' },
        makeMilestoneBadge(ap),
        makeBlockerBadge(ap),
        makeTermBadge(ap),
        makePriorityBadge(ap.priority),
        makeChecklistBadge(ap)
      ),
      el('div', { className: 'dl-actions' },
        statusSel,
        btn3d
      )
    );
    list.appendChild(row);
  }
  container.appendChild(list);
  if (savedScrollTop > 0) list.scrollTop = savedScrollTop;
}

const KANBAN_COLUMNS = [
  { key: 'offen', title: 'Offen', statuses: new Set(['', 'offen']) },
  { key: 'in_arbeit', title: 'In Arbeit', statuses: new Set(['in_arbeit']) },
  { key: 'erledigt', title: 'Erledigt', statuses: new Set(['erledigt']) },
  { key: 'entfallen', title: 'Entfallen', statuses: new Set(['entfallen']) },
];

export function renderKanbanView(container, { model, aps, selectedApId, onSelectAp, onJump3D, onChangeStatus }) {
  // Scroll-Positionen je Spalte sichern
  const savedColScroll = new Map();
  for (const colEl of container.querySelectorAll('.kanban-col')) {
    const key = colEl.getAttribute('data-status');
    const body = colEl.querySelector('.kanban-col-body');
    if (key && body) savedColScroll.set(key, body.scrollTop);
  }

  container.replaceChildren();
  const sorted = sortApsByUrgency(aps);

  const head = el('div', { className: 'view-header' },
    el('h2', { className: 'view-title', text: 'Kanban-Board' }),
    el('span', { className: 'view-count', text: sorted.length + ' Arbeitspakete · Status per Drag & Drop oder Auswahl ändern' })
  );
  container.appendChild(head);

  const board = el('div', { className: 'kanban-board' });

  for (const col of KANBAN_COLUMNS) {
    const colAps = sorted.filter((ap) => col.statuses.has(ap.status || 'offen'));
    const colEl = el('div', { className: 'kanban-col', 'data-status': col.key });

    colEl.addEventListener('dragover', (ev) => {
      ev.preventDefault();
      colEl.classList.add('is-drag-over');
    });
    colEl.addEventListener('dragleave', () => {
      colEl.classList.remove('is-drag-over');
    });
    colEl.addEventListener('drop', (ev) => {
      ev.preventDefault();
      colEl.classList.remove('is-drag-over');
      const draggedId = ev.dataTransfer ? ev.dataTransfer.getData('text/plain') : '';
      if (draggedId && model.apById.has(draggedId)) {
        const cur = model.apById.get(draggedId);
        if ((cur.status || 'offen') !== col.key) {
          onChangeStatus(draggedId, col.key);
        }
      }
    });

    colEl.appendChild(el('div', { className: 'kanban-col-head' },
      el('span', { className: 'kanban-col-title', text: col.title }),
      el('span', { className: 'kanban-col-count', text: String(colAps.length) })
    ));

    const body = el('div', { className: 'kanban-col-body' });
    if (colAps.length === 0) {
      body.appendChild(el('div', { className: 'kanban-empty', text: 'Keine Einträge' }));
    } else {
      for (const ap of colAps) {
        const proj = model.projectById.get(ap.projectId);
        const dot = el('span', { className: 'dl-dot' });
        dot.style.backgroundColor = proj ? proj.color : '#4f8cff';

        const statusSel = el('select', {
          className: 'kb-status-select',
          'aria-label': 'Status für ' + ap.name,
          onClick: (ev) => ev.stopPropagation(),
          onChange: (ev) => {
            ev.stopPropagation();
            onChangeStatus(ap.id, ev.target.value);
          },
        }, ...STATUS_OPTIONS.map((o) => el('option', { value: o.value, text: o.label })));
        statusSel.value = ap.status || 'offen';

        const btn3d = el('button', {
          type: 'button',
          className: 'dl-3d-btn',
          text: '3D',
          title: 'In der 3D-Inselwelt anfliegen',
          onClick: (ev) => {
            ev.stopPropagation();
            onJump3D(ap.id);
          },
        });

        const card = el('div', {
          className: 'kanban-card' + (selectedApId === ap.id ? ' is-selected' : '') + (ap.isMilestone ? ' is-milestone' : ''),
          draggable: 'true',
          'data-ap-id': ap.id,
          onClick: () => { if (Date.now() < suppressRowClickUntil) return; onSelectAp(ap.id); },
        },
          el('div', { className: 'kb-card-top' },
            dot,
            el('span', { className: 'kb-proj-name', text: proj ? proj.shortName : '' }),
            proj && proj.category ? makeCategoryBadge(proj.category) : null
          ),
          el('div', { className: 'kb-card-title', text: (ap.isMilestone ? '◆ ' : '') + ap.name }),
          (ap.blocked && ap.blockedReason) ? el('div', { className: 'dl-blocker-sub', text: 'Wartet auf: ' + ap.blockedReason }) : null,
          el('div', { className: 'kb-card-badges' },
            makeMilestoneBadge(ap),
            makeBlockerBadge(ap),
            makeTermBadge(ap),
            makePriorityBadge(ap.priority),
            makeChecklistBadge(ap)
          ),
          el('div', { className: 'kb-card-foot' }, statusSel, btn3d)
        );

        card.addEventListener('dragstart', (ev) => {
          if (ev.dataTransfer) {
            ev.dataTransfer.setData('text/plain', ap.id);
            ev.dataTransfer.effectAllowed = 'move';
          }
          card.classList.add('is-dragging');
        });
        card.addEventListener('dragend', () => {
          card.classList.remove('is-dragging');
        });

        body.appendChild(card);
      }
    }
    colEl.appendChild(body);
    board.appendChild(colEl);
  }

  container.appendChild(board);
  for (const colEl of container.querySelectorAll('.kanban-col')) {
    const key = colEl.getAttribute('data-status');
    const body = colEl.querySelector('.kanban-col-body');
    if (key && body && savedColScroll.has(key)) body.scrollTop = savedColScroll.get(key);
  }
}

// --- 4. Ansicht: Zeitleiste (Mini-Gantt) ---
function addDaysIso(iso, deltaDays) {
  const parts = iso.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function barColorForAp(ap, projectColor) {
  if (ap.status === 'entfallen') return '#64748b';
  if (ap.status === 'erledigt') return '#22c55e';
  if (ap.termState === 'ueberfaellig') return '#ef4444';
  if (ap.termState === 'bald') return '#facc15';
  return projectColor || '#4f8cff';
}

function computeSpan(aps) {
  let minIso = null;
  let maxIso = null;
  for (const ap of aps) {
    for (const d of [ap.startDate, ap.due]) {
      if (!isValidDate(d)) continue;
      if (!minIso || d < minIso) minIso = d;
      if (!maxIso || d > maxIso) maxIso = d;
    }
  }
  return { minIso, maxIso };
}

export function renderTimelineView(container, {
  model, aps, selectedApId, selectedProjectId, selectedPhaseId, zoom, onChangeZoom, onSelectAp, onSelectProject, onSelectPhase, onMoveDates, onJump3D,
  collapsedProjects, collapsedPhases, onToggleProject, onTogglePhase, onCollapseAll, onExpandAll,
}) {
  const prevScroll = container.querySelector('.tl-scroll');
  const savedTop = prevScroll ? prevScroll.scrollTop : 0;
  const savedLeft = prevScroll ? prevScroll.scrollLeft : 0;
  const colProjs = collapsedProjects || new Set();
  const colPhases = collapsedPhases || new Set();

  container.replaceChildren();
  const today = todayIso();
  const activeZoom = zoom || 'quartal';

  const zoomBtns = [
    { key: 'monat', label: 'Monat' },
    { key: 'quartal', label: 'Quartal' },
    { key: 'gesamt', label: 'Gesamt' },
  ].map((z) => el('button', {
    type: 'button',
    className: 'tl-zoom-btn' + (activeZoom === z.key ? ' active' : ''),
    text: z.label,
    'data-zoom': z.key,
    onClick: () => onChangeZoom(z.key),
  }));

  const collapseControls = el('div', { className: 'tl-collapse-group' },
    el('button', { id: 'tl-collapse-all', type: 'button', className: 'hud-btn tl-ctrl-btn', text: 'Alle einklappen', onClick: () => onCollapseAll && onCollapseAll() }),
    el('button', { id: 'tl-expand-all', type: 'button', className: 'hud-btn tl-ctrl-btn', text: 'Alle aufklappen', onClick: () => onExpandAll && onExpandAll() })
  );

  const head = el('div', { className: 'view-header tl-view-header' },
    el('div', { className: 'tl-head-left' },
      el('h2', { className: 'view-title', text: 'Zeitleiste (Mini-Gantt)' }),
      el('span', { className: 'view-count', text: aps.length + ' Arbeitspakete · Heute: ' + formatDateDe(today) })
    ),
    el('div', { className: 'tl-head-right' },
      collapseControls,
      el('div', { className: 'tl-zoom-group', role: 'group', 'aria-label': 'Zeitleisten-Zoom' }, ...zoomBtns)
    )
  );
  container.appendChild(head);

  if (aps.length === 0) {
    container.appendChild(el('div', { className: 'view-empty', text: 'Keine Arbeitspakete für die aktuelle Filterauswahl.' }));
    return;
  }

  let minDate = addDaysIso(today, -14);
  let maxDate = addDaysIso(today, 30);
  if (activeZoom === 'quartal') {
    minDate = addDaysIso(today, -21);
    maxDate = addDaysIso(today, 84);
  } else if (activeZoom === 'gesamt') {
    let earliest = today;
    let latest = today;
    const consider = (iso) => {
      if (!isValidDate(iso)) return;
      if (iso < earliest) earliest = iso;
      if (iso > latest) latest = iso;
    };
    for (const ap of aps) { consider(ap.startDate); consider(ap.due); }
    for (const p of model.projects) {
      consider(p.startDate); consider(p.due);
      for (const ph of p.phases) { consider(ph.startDate); consider(ph.due); }
    }
    minDate = addDaysIso(earliest, -7);
    maxDate = addDaysIso(latest, 14);
  }

  const totalDays = Math.max(14, daysBetween(minDate, maxDate));
  const pxPerDay = activeZoom === 'monat' ? 24 : (activeZoom === 'quartal' ? 12 : Math.max(4, Math.min(12, Math.floor(960 / totalDays))));
  const trackWidth = Math.max(680, Math.round(totalDays * pxPerDay));
  const xForDate = (iso) => Math.round(daysBetween(minDate, iso) * pxPerDay);
  const todayX = xForDate(today);

  const formatShortDe = (iso) => formatDayMonthShort(iso);
  let suppressRowClickUntil = 0;
  const attachTimelineDrag = ({ targetEl, entityType, entityId, origStart, origDue, minDateLimit, minPredName, isBar }) => {
    if (!onMoveDates) return;
    targetEl.classList.add('tl-draggable');
    targetEl.setAttribute('data-drag-type', entityType);
    targetEl.setAttribute('data-drag-id', entityId);
    if (isBar && origStart && origDue) {
      targetEl.appendChild(el('span', { className: 'tl-resize-handle is-left', 'data-resize': 'left', title: 'Startdatum verschieben' }));
      targetEl.appendChild(el('span', { className: 'tl-resize-handle is-right', 'data-resize': 'right', title: 'Enddatum verschieben' }));
    }
    targetEl.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      const resizeEdge = ev.target && ev.target.getAttribute ? ev.target.getAttribute('data-resize') : null;
      const mode = resizeEdge === 'left' ? 'resize-left' : (resizeEdge === 'right' ? 'resize-right' : 'move');
      ev.stopPropagation();
      const startX = ev.clientX;
      let dragging = false;
      let tipEl = null;
      let curStart = origStart || null;
      let curDue = origDue || null;
      let wasClamped = false;

      const computeDates = (dx) => {
        const deltaDays = Math.round(dx / pxPerDay);
        let ns = origStart || null;
        let nd = origDue || null;
        let clamped = false;
        if (mode === 'move') {
          if (ns) ns = addDaysIso(ns, deltaDays);
          if (nd) nd = addDaysIso(nd, deltaDays);
          if (minDateLimit) {
            if (ns && ns < minDateLimit) {
              const shift = daysBetween(ns, minDateLimit);
              ns = minDateLimit;
              if (nd) nd = addDaysIso(nd, shift);
              clamped = true;
            } else if (!ns && nd && nd < minDateLimit) {
              nd = minDateLimit;
              clamped = true;
            }
          }
        } else if (mode === 'resize-left' && ns) {
          ns = addDaysIso(ns, deltaDays);
          if (minDateLimit && ns < minDateLimit) { ns = minDateLimit; clamped = true; }
          if (nd && ns > nd) ns = nd;
        } else if (mode === 'resize-right' && nd) {
          nd = addDaysIso(nd, deltaDays);
          if (minDateLimit && nd < minDateLimit) { nd = minDateLimit; clamped = true; }
          if (ns && nd < ns) nd = ns;
        }
        return { ns, nd, clamped };
      };

      const onMove = (mv) => {
        const dx = mv.clientX - startX;
        if (!dragging && Math.abs(dx) < 4) return;
        if (!dragging) {
          dragging = true;
          document.body.classList.add('is-tl-dragging');
          targetEl.classList.add('is-dragging');
          tipEl = el('div', { className: 'tl-drag-tip' });
          document.body.appendChild(tipEl);
        }
        mv.preventDefault();
        const { ns, nd, clamped } = computeDates(dx);
        curStart = ns; curDue = nd; wasClamped = clamped;
        if (isBar && ns && nd) {
          const x1 = xForDate(ns);
          const x2 = xForDate(nd);
          const cL = Math.max(0, x1);
          const cR = Math.min(trackWidth, Math.max(x2, x1 + 12));
          targetEl.style.left = cL + 'px';
          targetEl.style.width = Math.max(12, cR - cL) + 'px';
        } else {
          const iso = nd || ns;
          if (iso) {
            const x = xForDate(iso);
            targetEl.style.left = Math.max(2, Math.min(trackWidth - 12, x - 5)) + 'px';
          }
        }
        if (tipEl) {
          const label = (ns && nd) ? (formatShortDe(ns) + ' – ' + formatShortDe(nd)) : formatShortDe(nd || ns);
          tipEl.textContent = clamped && minDateLimit ? (label + ' · ⛔ Min: ' + formatShortDe(minDateLimit)) : label;
          tipEl.classList.toggle('is-clamped', clamped);
          tipEl.style.left = Math.max(8, Math.min((window.innerWidth || 1280) - 180, mv.clientX + 12)) + 'px';
          tipEl.style.top = Math.max(8, mv.clientY - 34) + 'px';
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (tipEl) { tipEl.remove(); tipEl = null; }
        document.body.classList.remove('is-tl-dragging');
        targetEl.classList.remove('is-dragging');
        if (!dragging) return;
        suppressRowClickUntil = Date.now() + 250;
        if (curStart !== (origStart || null) || curDue !== (origDue || null)) {
          onMoveDates({ entityType, entityId, startDate: curStart, due: curDue, clamped: wasClamped, minDateLimit, minPredName });
        } else if (wasClamped && minDateLimit) {
          onMoveDates({ entityType, entityId, startDate: curStart, due: curDue, clamped: true, minDateLimit, minPredName, unchanged: true });
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  };
  const addSummarySpan = (trackEl, spanAps, color, isProjectLevel, explicitStart, explicitDue, entityId) => {
    const hasExStart = isValidDate(explicitStart);
    const hasExDue = isValidDate(explicitDue);
    if (hasExStart || hasExDue) {
      if (hasExStart && hasExDue && explicitStart <= explicitDue) {
        const x1 = xForDate(explicitStart);
        const x2 = xForDate(explicitDue);
        const clampedLeft = Math.max(0, x1);
        const clampedRight = Math.min(trackWidth, Math.max(x2, x1 + 12));
        if (clampedRight > 0 && clampedLeft < trackWidth) {
          const spanBar = el('div', {
            className: (isProjectLevel ? 'tl-summary-bar is-proj' : 'tl-summary-bar is-phase') + ' is-explicit',
            title: 'Termin: ' + formatDateDe(explicitStart) + ' – ' + formatDateDe(explicitDue),
          });
          spanBar.style.left = clampedLeft + 'px';
          spanBar.style.width = Math.max(12, clampedRight - clampedLeft) + 'px';
          spanBar.style.backgroundColor = color;
          if (entityId) attachTimelineDrag({ targetEl: spanBar, entityType: isProjectLevel ? 'project' : 'phase', entityId, origStart: explicitStart, origDue: explicitDue, isBar: true });
          trackEl.appendChild(spanBar);
        }
      } else {
        const iso = hasExDue ? explicitDue : explicitStart;
        const x = xForDate(iso);
        if (x >= -8 && x <= trackWidth + 8) {
          const mk = el('div', {
            className: 'tl-summary-marker' + (isProjectLevel ? ' is-proj' : ' is-phase'),
            title: (hasExDue ? 'Endtermin: ' : 'Starttermin: ') + formatDateDe(iso),
          });
          mk.style.left = Math.max(0, Math.min(trackWidth - 10, x - 5)) + 'px';
          mk.style.backgroundColor = color;
          if (entityId) attachTimelineDrag({ targetEl: mk, entityType: isProjectLevel ? 'project' : 'phase', entityId, origStart: hasExStart ? explicitStart : null, origDue: hasExDue ? explicitDue : null, isBar: false });
          trackEl.appendChild(mk);
        }
      }
      return;
    }
    const { minIso, maxIso } = computeSpan(spanAps);
    if (!minIso || !maxIso) return;
    const x1 = xForDate(minIso);
    const x2 = xForDate(maxIso);
    const clampedLeft = Math.max(0, x1);
    const clampedRight = Math.min(trackWidth, Math.max(x2, x1 + 10));
    if (clampedRight <= 0 || clampedLeft >= trackWidth) return;
    const spanBar = el('div', {
      className: isProjectLevel ? 'tl-summary-bar is-proj' : 'tl-summary-bar is-phase',
      title: 'AP-Zeitspanne: ' + formatDateDe(minIso) + ' – ' + formatDateDe(maxIso),
    });
    spanBar.style.left = clampedLeft + 'px';
    spanBar.style.width = Math.max(10, clampedRight - clampedLeft) + 'px';
    spanBar.style.backgroundColor = color;
    trackEl.appendChild(spanBar);
  };

  const apSet = new Set(aps.map((a) => a.id));
  const scrollWrap = el('div', { className: 'tl-scroll' });
  const table = el('div', { className: 'tl-table' });

  const axisTrack = el('div', { className: 'tl-axis-track' });
  axisTrack.style.width = trackWidth + 'px';
  const stepDays = activeZoom === 'monat' ? 7 : (activeZoom === 'quartal' ? 14 : Math.max(14, Math.round(totalDays / 10)));
  for (let d = 0; d <= totalDays; d += stepDays) {
    const iso = addDaysIso(minDate, d);
    const tick = el('span', { className: 'tl-tick', text: formatDayMonthShort(iso) });
    tick.style.left = Math.round(d * pxPerDay) + 'px';
    axisTrack.appendChild(tick);
  }
  if (todayX >= 0 && todayX <= trackWidth) {
    const todayBadge = el('span', { className: 'tl-today-badge', text: 'Heute' });
    todayBadge.style.left = todayX + 'px';
    axisTrack.appendChild(todayBadge);
  }
  table.appendChild(el('div', { className: 'tl-axis-row' },
    el('div', { className: 'tl-label-col tl-axis-label', text: 'Projekt / Phase / Arbeitspaket' }),
    axisTrack
  ));

  for (const proj of model.projects) {
    const projPhases = [];
    const projMatchedAps = [];
    for (const ph of proj.phases) {
      const phAps = ph.aps.filter((a) => apSet.has(a.id));
      if (phAps.length > 0) {
        projPhases.push({ ph, aps: phAps });
        projMatchedAps.push(...phAps);
      }
    }
    if (projPhases.length === 0) continue;

    const isProjCollapsed = colProjs.has(proj.id);
    const pDot = el('span', { className: 'dl-dot' });
    pDot.style.backgroundColor = proj.color;
    const projTrack = el('div', { className: 'tl-track tl-proj-track' });
    projTrack.style.width = trackWidth + 'px';
    if (todayX >= 0 && todayX <= trackWidth) {
      const tl = el('div', { className: 'tl-today-line' });
      tl.style.left = todayX + 'px';
      projTrack.appendChild(tl);
    }
    addSummarySpan(projTrack, projMatchedAps, proj.color, true, proj.startDate, proj.due, proj.id);

    const projToggleBtn = el('button', {
      type: 'button',
      className: 'tl-chevron-btn',
      text: isProjCollapsed ? '▸' : '▾',
      'data-toggle-proj': proj.id,
      'aria-expanded': String(!isProjCollapsed),
      'aria-label': (isProjCollapsed ? 'Aufklappen: ' : 'Einklappen: ') + proj.shortName,
      onClick: (ev) => {
        ev.stopPropagation();
        if (onToggleProject) onToggleProject(proj.id);
      },
    });

    const projRollup = formatRollupShort(proj.effortTotal, proj.budgetTotal);
    const isProjSelected = !selectedApId && !selectedPhaseId && selectedProjectId === proj.id;
    table.appendChild(el('div', {
      className: 'tl-proj-row' + (isProjSelected ? ' is-selected' : ''),
      'data-proj-id': proj.id,
      onClick: () => { if (Date.now() < suppressRowClickUntil) return; if (onSelectProject) onSelectProject(proj.id); },
    },
      el('div', { className: 'tl-label-col tl-proj-label' },
        projToggleBtn,
        pDot,
        el('span', { className: 'tl-proj-title', text: proj.shortName }),
        proj.category ? makeCategoryBadge(proj.category) : null,
        el('span', { className: 'tl-count-pill', text: String(projMatchedAps.length) }),
        projRollup ? el('span', { className: 'tl-rollup-pill', text: projRollup }) : null
      ),
      projTrack
    ));

    if (isProjCollapsed) continue;

    for (const { ph, aps: phAps } of projPhases) {
      const isPhCollapsed = colPhases.has(ph.id);
      const phTrack = el('div', { className: 'tl-track tl-phase-track' });
      phTrack.style.width = trackWidth + 'px';
      if (todayX >= 0 && todayX <= trackWidth) {
        const tl = el('div', { className: 'tl-today-line' });
        tl.style.left = todayX + 'px';
        phTrack.appendChild(tl);
      }
      addSummarySpan(phTrack, phAps, proj.color, false, ph.startDate, ph.due, ph.id);

      const phToggleBtn = el('button', {
        type: 'button',
        className: 'tl-chevron-btn',
        text: isPhCollapsed ? '▸' : '▾',
        'data-toggle-phase': ph.id,
        'aria-expanded': String(!isPhCollapsed),
        'aria-label': (isPhCollapsed ? 'Aufklappen: ' : 'Einklappen: ') + ph.shortName,
        onClick: (ev) => {
          ev.stopPropagation();
          if (onTogglePhase) onTogglePhase(ph.id);
        },
      });

      const phRollup = formatRollupShort(ph.effortTotal, ph.budgetTotal);
      const isPhSelected = !selectedApId && selectedPhaseId === ph.id;
      table.appendChild(el('div', {
        className: 'tl-phase-row' + (isPhSelected ? ' is-selected' : ''),
        'data-phase-id': ph.id,
        onClick: () => { if (Date.now() < suppressRowClickUntil) return; if (onSelectPhase) onSelectPhase(proj.id, ph.id); },
      },
        el('div', { className: 'tl-label-col tl-phase-label' },
          phToggleBtn,
          el('span', { className: 'tl-phase-title', text: ph.shortName }),
          el('span', { className: 'tl-count-pill', text: String(phAps.length) }),
          phRollup ? el('span', { className: 'tl-rollup-pill', text: phRollup }) : null
        ),
        phTrack
      ));

      if (isPhCollapsed) continue;

      for (const ap of phAps) {
        const track = el('div', { className: 'tl-track' });
        track.style.width = trackWidth + 'px';
        if (todayX >= 0 && todayX <= trackWidth) {
          const tl = el('div', { className: 'tl-today-line' });
          tl.style.left = todayX + 'px';
          track.appendChild(tl);
        }

        const color = barColorForAp(ap, proj.color);
        const hasStart = isValidDate(ap.startDate);
        const hasDue = isValidDate(ap.due);
        const depLim = typeof model.getPredecessorDateConstraint === 'function' ? model.getPredecessorDateConstraint(ap.id) : { minDate: null, predecessorName: '' };

        if (hasStart && hasDue && ap.startDate <= ap.due) {
          const x1 = xForDate(ap.startDate);
          const x2 = xForDate(ap.due);
          const clampedLeft = Math.max(0, x1);
          const clampedRight = Math.min(trackWidth, Math.max(x2, x1 + 10));
          if (clampedRight > 0 && clampedLeft < trackWidth) {
            const bar = el('div', {
              className: 'tl-bar' + (ap.isBlockedEffective ? ' is-blocked' : ''),
              title: ap.name + ' · ' + (STATUS_SHORT[ap.status] || 'Offen') + ' (' + formatDateDe(ap.startDate) + ' – ' + formatDateDe(ap.due) + ')',
            });
            bar.style.left = clampedLeft + 'px';
            bar.style.width = Math.max(12, clampedRight - clampedLeft) + 'px';
            bar.style.backgroundColor = color;
            attachTimelineDrag({ targetEl: bar, entityType: 'ap', entityId: ap.id, origStart: ap.startDate, origDue: ap.due, minDateLimit: depLim.minDate, minPredName: depLim.predecessorName, isBar: true });
            track.appendChild(bar);
          }
          if (ap.isMilestone && x2 >= -8 && x2 <= trackWidth + 8) {
            const dia = el('span', { className: 'tl-milestone-diamond', text: '◆', title: 'Meilenstein: ' + formatDateDe(ap.due) });
            dia.style.left = Math.max(4, Math.min(trackWidth - 10, x2)) + 'px';
            dia.style.color = color;
            track.appendChild(dia);
          }
        } else if (hasDue || hasStart) {
          const dateIso = hasDue ? ap.due : ap.startDate;
          const x = xForDate(dateIso);
          if (x >= -12 && x <= trackWidth + 12) {
            if (ap.isMilestone) {
              const dia = el('span', { className: 'tl-milestone-diamond', text: '◆', title: 'Meilenstein: ' + formatDateDe(dateIso) });
              dia.style.left = Math.max(4, Math.min(trackWidth - 10, x)) + 'px';
              dia.style.color = color;
              attachTimelineDrag({ targetEl: dia, entityType: 'ap', entityId: ap.id, origStart: hasStart ? ap.startDate : null, origDue: hasDue ? ap.due : null, minDateLimit: depLim.minDate, minPredName: depLim.predecessorName, isBar: false });
              track.appendChild(dia);
            } else {
              const marker = el('span', {
                className: 'tl-marker' + (ap.isBlockedEffective ? ' is-blocked' : ''),
                title: ap.name + ' · ' + (STATUS_SHORT[ap.status] || 'Offen') + ' (' + formatDateDe(dateIso) + ')',
              });
              marker.style.left = Math.max(2, Math.min(trackWidth - 14, x - 5)) + 'px';
              marker.style.backgroundColor = color;
              attachTimelineDrag({ targetEl: marker, entityType: 'ap', entityId: ap.id, origStart: hasStart ? ap.startDate : null, origDue: hasDue ? ap.due : null, minDateLimit: depLim.minDate, minPredName: depLim.predecessorName, isBar: false });
              track.appendChild(marker);
            }
          } else {
            const off = el('span', { className: 'tl-offrange', text: (x < 0 ? '← ' : '→ ') + formatDateDe(dateIso) });
            track.appendChild(off);
          }
        } else {
          track.appendChild(el('span', { className: 'tl-nodate', text: 'Ohne Termin' }));
        }

        const btn3d = el('button', {
          type: 'button',
          className: 'dl-3d-btn tl-3d-btn',
          text: '3D',
          title: 'In der 3D-Inselwelt anfliegen',
          onClick: (ev) => {
            ev.stopPropagation();
            onJump3D(ap.id);
          },
        });

        const row = el('div', {
          className: 'tl-ap-row' + (selectedApId === ap.id ? ' is-selected' : ''),
          'data-ap-id': ap.id,
          onClick: () => onSelectAp(ap.id),
        },
          el('div', { className: 'tl-label-col tl-ap-label' },
            el('span', { className: 'tl-ap-name', text: (ap.isMilestone ? '◆ ' : '') + (ap.isBlockedEffective ? '⛔ ' : '') + ap.name, title: ap.name }),
            el('span', { className: 'tl-status-pill is-' + (ap.status || 'offen'), text: STATUS_SHORT[ap.status] || 'Offen' }),
            btn3d
          ),
          track
        );
        table.appendChild(row);
      }
    }
  }

  scrollWrap.appendChild(table);
  container.appendChild(scrollWrap);
  if (savedTop > 0) scrollWrap.scrollTop = savedTop;
  if (savedLeft > 0) scrollWrap.scrollLeft = savedLeft;
}
