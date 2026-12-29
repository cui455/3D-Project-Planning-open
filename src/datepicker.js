// Eigener, nach oben aufklappender In-App-Kalender (löst abgeschnittenen nativen Safari-Datepicker)
import { isValidDate, formatDateDe, todayIso } from './dates.js';

const MONTHS_DE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];
const WEEKDAYS_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, String(v));
  }
  for (const ch of children) {
    if (ch === null || ch === undefined || ch === false) continue;
    node.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch);
  }
  return node;
}

export function parseUserDateInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (isValidDate(s)) return s;
  const de = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (de) {
    const iso = de[3] + '-' + de[2].padStart(2, '0') + '-' + de[1].padStart(2, '0');
    return isValidDate(iso) ? iso : null;
  }
  const EN_MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const en = s.match(/^(\d{1,2})\.?\s+([A-Za-z]{3})[A-Za-z]*\.?,?\s+(\d{4})$/);
  if (en && EN_MON[en[2].toLowerCase()]) {
    const iso = en[3] + '-' + String(EN_MON[en[2].toLowerCase()]).padStart(2, '0') + '-' + en[1].padStart(2, '0');
    return isValidDate(iso) ? iso : null;
  }
  const us = s.match(/^([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (us && EN_MON[us[1].toLowerCase()]) {
    const iso = us[3] + '-' + String(EN_MON[us[1].toLowerCase()]).padStart(2, '0') + '-' + us[2].padStart(2, '0');
    return isValidDate(iso) ? iso : null;
  }
  return null;
}

function toIso(y, m0, day) {
  return String(y).padStart(4, '0') + '-' + String(m0 + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}

class InAppDatePicker {
  constructor() {
    this.popover = null;
    this.activeInput = null;
    this.viewYear = 2026;
    this.viewMonth = 11;
    this._onDocPointerDown = (ev) => {
      if (!this.popover || this.popover.hidden) return;
      if (this.popover.contains(ev.target)) return;
      if (this.activeInput && (ev.target === this.activeInput || this.activeInput.contains(ev.target))) return;
      this.close();
    };
    this._onKeyDown = (ev) => {
      if (ev.key === 'Escape' && this.popover && !this.popover.hidden) {
        ev.stopPropagation();
        this.close();
      }
    };
    this._onResize = () => {
      if (this.popover && !this.popover.hidden && this.activeInput) this._position();
    };
  }

  _ensurePopover() {
    if (this.popover) return this.popover;
    this.popover = el('div', {
      id: 'dp-popover',
      className: 'dp-popover',
      role: 'dialog',
      'aria-label': 'Datum wählen',
      hidden: true,
    });
    document.body.appendChild(this.popover);
    document.addEventListener('pointerdown', this._onDocPointerDown, true);
    document.addEventListener('keydown', this._onKeyDown, true);
    window.addEventListener('resize', this._onResize);
    return this.popover;
  }

  open(inputEl) {
    const pop = this._ensurePopover();
    this.activeInput = inputEl;
    const curIso = inputEl.dataset.iso || parseUserDateInput(inputEl.value) || '';
    const minIso = inputEl.getAttribute('min') || inputEl.dataset.min || '';
    const refIso = isValidDate(curIso) ? curIso : (isValidDate(minIso) ? minIso : todayIso());
    const parts = refIso.split('-').map(Number);
    this.viewYear = parts[0];
    this.viewMonth = parts[1] - 1;
    pop.hidden = false;
    this._render();
    this._position();
  }

  close() {
    if (this.popover) this.popover.hidden = true;
    this.activeInput = null;
  }

  _applyChoice(iso) {
    if (!this.activeInput) return;
    const inp = this.activeInput;
    inp.dataset.iso = iso || '';
    inp.value = iso ? formatDateDe(iso) : '';
    this.close();
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }

  _render() {
    const pop = this.popover;
    if (!pop || !this.activeInput) return;
    const selectedIso = this.activeInput.dataset.iso || '';
    const minIso = this.activeInput.getAttribute('min') || this.activeInput.dataset.min || '';
    const today = todayIso();

    const prevBtn = el('button', {
      type: 'button',
      className: 'dp-nav-btn',
      text: '◀',
      'aria-label': 'Vorheriger Monat',
      onClick: () => {
        this.viewMonth--;
        if (this.viewMonth < 0) { this.viewMonth = 11; this.viewYear--; }
        this._render();
        this._position();
      },
    });
    const nextBtn = el('button', {
      type: 'button',
      className: 'dp-nav-btn',
      text: '▶',
      'aria-label': 'Nächster Monat',
      onClick: () => {
        this.viewMonth++;
        if (this.viewMonth > 11) { this.viewMonth = 0; this.viewYear++; }
        this._render();
        this._position();
      },
    });

    const header = el('div', { className: 'dp-head' },
      prevBtn,
      el('span', { className: 'dp-month-label', text: MONTHS_DE[this.viewMonth] + ' ' + this.viewYear }),
      nextBtn
    );

    const wdRow = el('div', { className: 'dp-weekdays' },
      ...WEEKDAYS_DE.map((w) => el('span', { className: 'dp-wd', text: w }))
    );

    const firstDay = new Date(Date.UTC(this.viewYear, this.viewMonth, 1));
    const offset = (firstDay.getUTCDay() + 6) % 7; // Montag = 0
    const daysInMonth = new Date(Date.UTC(this.viewYear, this.viewMonth + 1, 0)).getUTCDate();

    const grid = el('div', { className: 'dp-grid' });
    for (let i = 0; i < offset; i++) {
      grid.appendChild(el('span', { className: 'dp-empty' }));
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toIso(this.viewYear, this.viewMonth, d);
      const disabled = Boolean(minIso && isValidDate(minIso) && iso < minIso);
      const cls = ['dp-day'];
      if (iso === selectedIso) cls.push('is-selected');
      if (iso === today) cls.push('is-today');
      if (disabled) cls.push('is-disabled');
      grid.appendChild(el('button', {
        type: 'button',
        className: cls.join(' '),
        text: String(d),
        'data-dp-iso': iso,
        disabled,
        onClick: () => {
          if (!disabled) this._applyChoice(iso);
        },
      }));
    }

    const todayDisabled = Boolean(minIso && isValidDate(minIso) && today < minIso);
    const footer = el('div', { className: 'dp-foot' },
      el('button', {
        type: 'button',
        className: 'dp-foot-btn',
        text: 'Heute',
        disabled: todayDisabled,
        onClick: () => { if (!todayDisabled) this._applyChoice(today); },
      }),
      el('button', {
        type: 'button',
        className: 'dp-foot-btn',
        text: 'Leeren',
        onClick: () => this._applyChoice(''),
      })
    );

    pop.replaceChildren(header, wdRow, grid, footer);
  }

  _position() {
    const pop = this.popover;
    const anchor = this.activeInput;
    if (!pop || !anchor) return;
    const ar = anchor.getBoundingClientRect();
    const pr = pop.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;

    // Standardmäßig NACH OBEN über dem Eingabefeld öffnen
    let top = ar.top - pr.height - 6;
    if (top < 8 && (vh - ar.bottom) > ar.top) {
      top = ar.bottom + 6;
    } else if (top + pr.height > vh - 8 && ar.top > vh - ar.bottom) {
      top = ar.top - pr.height - 6;
    }
    top = Math.max(8, Math.min(vh - pr.height - 8, top));
    let left = ar.left;
    // Im rechten Seitenpanel: rechtsbündig am Panel-Rand ausrichten, damit nichts rechts abgeschnitten wird
    const panel = anchor.closest ? anchor.closest('#detail-bar') : null;
    if (panel) {
      const panelRight = panel.getBoundingClientRect().right - 10;
      if (left + pr.width > panelRight) left = panelRight - pr.width;
    }
    left = Math.max(8, Math.min(vw - pr.width - 8, left));
    pop.style.top = Math.round(top) + 'px';
    pop.style.left = Math.round(left) + 'px';
  }
}

export const sharedDatePicker = new InAppDatePicker();

export function createDateInput({ id, value = '', min = '', className = 'obj-date', ariaLabel = 'Datum' } = {}) {
  const cleanIso = isValidDate(value) ? value : '';
  const inp = el('input', {
    id,
    type: 'text',
    inputmode: 'numeric',
    autocomplete: 'off',
    placeholder: 'TT.MM.JJJJ',
    className: (className ? className + ' ' : '') + 'dp-input',
    value: cleanIso ? formatDateDe(cleanIso) : '',
    'aria-label': ariaLabel,
  });
  inp.dataset.iso = cleanIso;
  if (min && isValidDate(min)) {
    inp.setAttribute('min', min);
    inp.dataset.min = min;
  }

  // Bei direkter Tastatureingabe (TT.MM.JJJJ oder YYYY-MM-DD) sauber normalisieren
  inp.addEventListener('change', () => {
    const raw = inp.value.trim();
    if (!raw) {
      inp.dataset.iso = '';
      return;
    }
    const parsed = parseUserDateInput(raw);
    if (parsed) {
      inp.dataset.iso = parsed;
      inp.value = formatDateDe(parsed);
    } else {
      inp.value = inp.dataset.iso ? formatDateDe(inp.dataset.iso) : '';
    }
  }, true);

  inp.addEventListener('click', (ev) => {
    ev.stopPropagation();
    sharedDatePicker.open(inp);
  });
  inp.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown' || ev.key === 'F4') {
      ev.preventDefault();
      sharedDatePicker.open(inp);
    } else if (ev.key === 'Enter') {
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      sharedDatePicker.close();
    }
  });

  return inp;
}

export function readDateInputIso(inp) {
  if (!inp) return '';
  const fromRaw = parseUserDateInput(inp.value);
  if (fromRaw !== null) return fromRaw;
  return inp.dataset.iso || '';
}
