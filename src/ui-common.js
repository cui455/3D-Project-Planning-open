// Gemeinsame Helfer und Konstanten der Oberfläche (von ui.js und allen ui-*.js-Teilmodulen genutzt)
import { createDateInput, readDateInputIso } from './datepicker.js';
import { formatDateDe, formatDateTimeDe, formatTimeShort, TERM_LABEL, todayIso } from './dates.js';
import { PROJECT_PALETTE, PRIORITY_OPTIONS, PRIORITY_LABELS, PROJECT_CATEGORIES, classifyLinkUrl } from './data.js';
import {
  createEmptyFilter,
  isFilterActive,
  filterModelAps,
  renderDeadlinesView,
  renderKanbanView,
  renderTimelineView,
  updateViewSelection,
} from './views.js';
import { getIcsScopeInfo } from './ics.js';

export function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'className') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'value') node.value = String(v);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
      else node.setAttribute(k, String(v));
    }
  }
  for (const c of children) {
    if (c === undefined || c === null || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

export const STATUS_OPTIONS = [
  { value: 'offen', label: 'Offen (Bauplatz)' },
  { value: 'in_arbeit', label: 'In Arbeit (Baustelle)' },
  { value: 'erledigt', label: 'Erledigt (Gebäude)' },
  { value: 'entfallen', label: 'Entfallen' },
  { value: '', label: 'Ohne Status' },
];

export const STATUS_SHORT = {
  offen: 'Offen',
  in_arbeit: 'In Arbeit',
  erledigt: 'Erledigt',
  entfallen: 'Entfallen',
  '': 'Ohne Status',
};

export const KIND_OPTIONS = [
  { value: 'main', label: 'Hauptphase (Terrasse)' },
  { value: 'side', label: 'Begleit-Phase (Neben-Insel)' },
  { value: 'entfallen', label: 'Entfallen (Brache)' },
];

// Farbwahl: runde Farbfelder ohne Beschriftung + „+“-Feld mit der System-Farbpalette für eigene Farben.
// onChange(hex, session) wird bei jeder Änderung gerufen; session ist bei eigenen Farben je Öffnen der Palette gleich, sonst null.
// Wichtig: Das Farbfenster des Systems hängt am <input>. Wird dieses beim Reagieren auf onChange aus der Seite
// entfernt (Neuzeichnen), schließt der Browser das Fenster – Aufrufer müssen das Element also stehen lassen.
export function createColorPicker({ id, value, onChange }) {
  let current = /^#[0-9a-f]{6}$/i.test(value || '') ? value.toLowerCase() : PROJECT_PALETTE[0].hex;
  const wrap = el('div', { id, className: 'color-grid', role: 'radiogroup', 'aria-label': 'Farbe wählen' });
  const swatches = [];
  const custom = el('input', { type: 'color', className: 'color-custom-input', value: current, 'aria-label': 'Eigene Farbe aus der Farbpalette wählen' });
  const customSw = el('label', { className: 'color-swatch color-custom', 'data-hex': 'custom' }, custom, el('span', { className: 'color-custom-icon', 'aria-hidden': 'true', text: '+' }));
  const isPreset = (hex) => PROJECT_PALETTE.some((c) => c.hex === hex);
  const sync = () => {
    for (const sw of swatches) {
      const on = sw.dataset.hex === current;
      sw.classList.toggle('is-selected', on);
      sw.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    const customOn = !isPreset(current);
    customSw.classList.toggle('is-selected', customOn);
    customSw.style.background = customOn ? current : '';
  };
  let session = null;
  const choose = (hex, fromSession = null) => {
    const next = hex.toLowerCase();
    if (next === current) return;
    current = next;
    sync();
    if (typeof onChange === 'function') onChange(current, fromSession);
  };
  for (const c of PROJECT_PALETTE) {
    const sw = el('button', {
      type: 'button', role: 'radio', className: 'color-swatch', 'data-hex': c.hex, 'aria-label': c.name,
      onClick: () => choose(c.hex),
    });
    sw.style.backgroundColor = c.hex;
    swatches.push(sw);
    wrap.appendChild(sw);
  }
  // Je nach Browser meldet die Palette Zwischenschritte als „input“, „change“ oder beides
  const pickCustom = () => { session = session || {}; choose(custom.value, session); };
  custom.addEventListener('click', () => { session = {}; });
  custom.addEventListener('input', pickCustom);
  custom.addEventListener('change', pickCustom);
  wrap.appendChild(customSw);
  wrap.getValue = () => current;
  sync();
  return wrap;
}

export function shorten(text, maxLen) {
  const t = (text || '').trim();
  if (t.length <= maxLen) return t;
  return t.slice(0, maxLen - 1).trimEnd() + '…';
}

export function resolveCollisions(items, minY, maxY, vw) {
  const padX = 10;
  const padY = 6;
  const boxes = items.map((it) => {
    const w = it.el.offsetWidth || 160;
    const h = it.el.offsetHeight || 28;
    const x = Math.max(w * 0.5 + 12, Math.min(vw - w * 0.5 - 12, it.x));
    const y = Math.max(minY + h * 0.5, Math.min(maxY - h * 0.5, it.y));
    return { it, x, y, w, h };
  });

  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = (a.w + b.w) * 0.5 + padX - Math.abs(dx);
        const overlapY = (a.h + b.h) * 0.5 + padY - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0) {
          if (overlapY <= overlapX * 1.4) {
            const push = overlapY * 0.52;
            if (dy >= 0) { a.y -= push; b.y += push; }
            else { a.y += push; b.y -= push; }
          } else {
            const push = overlapX * 0.52;
            if (dx >= 0) { a.x -= push; b.x += push; }
            else { a.x += push; b.x -= push; }
          }
          a.x = Math.max(a.w * 0.5 + 12, Math.min(vw - a.w * 0.5 - 12, a.x));
          b.x = Math.max(b.w * 0.5 + 12, Math.min(vw - b.w * 0.5 - 12, b.x));
          a.y = Math.max(minY + a.h * 0.5, Math.min(maxY - a.h * 0.5, a.y));
          b.y = Math.max(minY + b.h * 0.5, Math.min(maxY - b.h * 0.5, b.y));
        }
      }
    }
  }
  return boxes;
}


// Für die Teilmodule wieder bereitgestellt
export { PRIORITY_LABELS, PRIORITY_OPTIONS, PROJECT_CATEGORIES, PROJECT_PALETTE, TERM_LABEL, classifyLinkUrl, createDateInput, createEmptyFilter, filterModelAps, formatDateDe, formatDateTimeDe, formatTimeShort, getIcsScopeInfo, isFilterActive, readDateInputIso, renderDeadlinesView, renderKanbanView, renderTimelineView, todayIso, updateViewSelection };
