import { formatDateForLang, getLang } from './i18n.js';
// Termin- und Fristenlogik (Gelb = 0-7 Tage inkl. heute, Rot = ab Folgetag)
export const PULSE_PERIOD_S = 2.4;
export const DEFAULT_WEEK_DAYS = 7;

export const TERM_COLOR = {
  ueberfaellig: '#ef4444',
  bald: '#facc15',
  erledigt: '#22c55e',
  zukunft: '#94a3b8',
  ohne: '#94a3b8',
  entfallen: '#64748b',
};

export const TERM_LABEL = {
  ueberfaellig: 'Überfällig',
  bald: 'Bald fällig (0–7 Tage)',
  erledigt: 'Erledigt',
  zukunft: 'Geplant',
  ohne: 'Ohne Termin',
  entfallen: 'Entfallen',
};

export function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

// Prüft Format JJJJ-MM-TT UND ob der Kalendertag existiert (kein 31.02., kein 13. Monat)
export function isValidDate(s) {
  if (typeof s !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return false;
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return d <= daysInMonth;
}

export function daysBetween(fromIso, toIso) {
  const a = new Date(fromIso + 'T00:00:00').getTime();
  const b = new Date(toIso + 'T00:00:00').getTime();
  return Math.round((b - a) / 86400000);
}

export function termState(ap, today, threshold = DEFAULT_WEEK_DAYS) {
  if (ap.status === 'entfallen') return 'entfallen';
  if (ap.status === 'erledigt') return 'erledigt';
  if (!ap.due || !isValidDate(ap.due)) return 'ohne';
  const diff = daysBetween(today, ap.due);
  if (diff < 0) return 'ueberfaellig';
  if (diff <= threshold) return 'bald';
  return 'zukunft';
}

export function summarizeAps(aps, today, threshold = DEFAULT_WEEK_DAYS) {
  const r = { total: 0, done: 0, inArbeit: 0, offen: 0, entfallen: 0, ueberfaellig: 0, bald: 0, zukunft: 0, ohne: 0 };
  for (const ap of aps) {
    if (ap.status === 'entfallen') {
      r.entfallen++;
      continue;
    }
    r.total++;
    if (ap.status === 'erledigt') r.done++;
    else if (ap.status === 'in_arbeit') r.inArbeit++;
    else r.offen++;
    const st = termState(ap, today, threshold);
    if (st === 'ueberfaellig') r.ueberfaellig++;
    else if (st === 'bald') r.bald++;
    else if (st === 'zukunft') r.zukunft++;
    else if (st === 'ohne') r.ohne++;
  }
  return r;
}

export function formatDateDe(iso) {
  if (!isValidDate(iso)) return '—';
  const parts = iso.split('-');
  return formatDateForLang(iso, parts[2] + '.' + parts[1] + '.' + parts[0]);
}

export function formatTimeShort(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

export function formatDateTimeDe(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return formatDateForLang(yyyy + '-' + mm + '-' + dd, dd + '.' + mm + '.' + yyyy) + ' ' + formatTimeShort(d);
}

export function pulseValue(tSeconds) {
  return 0.5 + 0.5 * Math.sin((2 * Math.PI * tSeconds) / PULSE_PERIOD_S);
}

const MONTHS_EN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Kurzes Achsen-/Tooltip-Datum: DE "TT.MM." – EN "T Mon"
export function formatDayMonthShort(iso) {
  if (!isValidDate(iso)) return '—';
  const parts = iso.split('-');
  if (getLang() === 'en') return Number(parts[2]) + ' ' + MONTHS_EN_SHORT[Number(parts[1]) - 1];
  return parts[2] + '.' + parts[1] + '.';
}
