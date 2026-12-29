// Datenmodell mit CRUD, Validierung, JSON-Export/-Import und eingebettetem Ausgangsstand (sample-data.json)
import rawSeed from './sample-data.json';
import { todayIso, isValidDate, termState, summarizeAps } from './dates.js';

export const SCHEMA_VERSION = 1;
export const APP_ID = '3d-project-planning';

// Projektfarben-Palette (strikt OHNE Rot, Gelb und Grün – diese bleiben für Fristen/Status reserviert)
export const PROJECT_PALETTE = [
  { hex: '#4f8cff', name: 'Kornblumenblau' },
  { hex: '#1d4ed8', name: 'Königsblau' },
  { hex: '#38bdf8', name: 'Himmelblau' },
  { hex: '#67e8f9', name: 'Eis-Cyan' },
  { hex: '#0891b2', name: 'Petrol' },
  { hex: '#818cf8', name: 'Indigo' },
  { hex: '#6d28d9', name: 'Purpur' },
  { hex: '#a56bff', name: 'Violett' },
  { hex: '#c084fc', name: 'Lavendel' },
  { hex: '#e879f9', name: 'Fuchsia' },
  { hex: '#f472b6', name: 'Magenta' },
  { hex: '#db2777', name: 'Himbeere' },
  { hex: '#ff8a4f', name: 'Korallenorange' },
  { hex: '#fb923c', name: 'Bernstein' },
  { hex: '#b45309', name: 'Kupfer' },
  { hex: '#8b5e3c', name: 'Walnuss' },
];

const VALID_STATUSES = new Set(['offen', 'in_arbeit', 'erledigt', 'entfallen', '']);
const VALID_KINDS = new Set(['main', 'side', 'entfallen']);
const VALID_PRIORITIES = new Set(['', 'niedrig', 'mittel', 'hoch']);

export const PRIORITY_OPTIONS = [
  { value: '', label: 'Keine Priorität' },
  { value: 'niedrig', label: 'Niedrig' },
  { value: 'mittel', label: 'Mittel' },
  { value: 'hoch', label: 'Hoch' },
];

export const PROJECT_CATEGORIES = ['Produkt', 'Software', 'Betrieb', 'Marketing', 'Sonstiges'];

export const BUILTIN_PROJECT_TEMPLATES = [
  {
    id: 'tpl-empty',
    name: 'Leer (1 Phase)',
    category: '',
    builtin: true,
    phases: [
      { name: 'Phase 1', kind: 'main', aps: [{ name: 'Erster Schritt', description: '' }] },
    ],
  },
  {
    id: 'tpl-software',
    name: 'Software- / Tool-Projekt',
    category: 'Software',
    builtin: true,
    phases: [
      { name: 'Phase 1 – Konzept', kind: 'main', aps: [
        { name: 'Anforderungen & Scope klären', description: '' },
        { name: 'Architektur & Datenmodell festlegen', description: '' },
        { name: 'Konzept-Freigabe', description: '', isMilestone: true },
      ] },
      { name: 'Phase 2 – Umsetzung', kind: 'main', aps: [
        { name: 'Kernlogik implementieren', description: '' },
        { name: 'Benutzeroberfläche umsetzen', description: '' },
        { name: 'Daten-Import/-Export einbauen', description: '' },
      ] },
      { name: 'Phase 3 – Test & Abnahme', kind: 'main', aps: [
        { name: 'Automatisierte Tests & Sicherheitsprüfung', description: '' },
        { name: 'Abnahme & Fehlerbehebung', description: '', isMilestone: true },
      ] },
      { name: 'Phase 4 – Betrieb & Doku', kind: 'main', aps: [
        { name: 'Dokumentation / README finalisieren', description: '' },
        { name: 'Auslieferung & Backup-Routine', description: '' },
      ] },
    ],
  },
  {
    id: 'tpl-launch',
    name: 'Produkt-Launch',
    category: 'Produkt',
    builtin: true,
    phases: [
      { name: 'Phase 1 – Konzept & Design', kind: 'main', aps: [
        { name: 'Zielgruppe & Anforderungen klären', description: '' },
        { name: 'Design & Prototyp freigeben', description: '', isMilestone: true },
      ] },
      { name: 'Phase 2 – Entwicklung & Produktion', kind: 'main', aps: [
        { name: 'Prototypen bauen & testen', description: '' },
        { name: 'Lieferanten & Produktion planen', description: '' },
      ] },
      { name: 'Phase 3 – Marketing & Vertrieb', kind: 'main', aps: [
        { name: 'Launch-Kampagne vorbereiten', description: '' },
        { name: 'Vertriebskanäle einrichten', description: '' },
      ] },
      { name: 'Phase 4 – Launch', kind: 'main', aps: [
        { name: 'Marktstart', description: '', isMilestone: true },
        { name: 'Feedback auswerten & nachsteuern', description: '' },
      ] },
    ],
  },
  {
    id: 'tpl-event',
    name: 'Veranstaltung / Konferenz',
    category: 'Marketing',
    builtin: true,
    phases: [
      { name: 'Phase 1 – Planung', kind: 'main', aps: [
        { name: 'Termin, Budget & Ziel festlegen', description: '' },
        { name: 'Location auswählen & buchen', description: '', isMilestone: true },
      ] },
      { name: 'Phase 2 – Programm & Partner', kind: 'main', aps: [
        { name: 'Programm & Speaker festlegen', description: '' },
        { name: 'Sponsoren & Dienstleister gewinnen', description: '' },
      ] },
      { name: 'Phase 3 – Einladung & Organisation', kind: 'main', aps: [
        { name: 'Einladungen versenden & Anmeldungen verwalten', description: '' },
        { name: 'Technik & Catering organisieren', description: '' },
      ] },
      { name: 'Phase 4 – Durchführung & Nachbereitung', kind: 'main', aps: [
        { name: 'Veranstaltungstag', description: '', isMilestone: true },
        { name: 'Feedback auswerten & Danksagungen', description: '' },
      ] },
    ],
  },
];

export function normalizeNumberField(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

export function classifyLinkUrl(rawUrl) {
  const u = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!u) return 'unsafe';
  const lower = u.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) return 'unsafe';
  if (lower.startsWith('https:' + '//') || lower.startsWith('http:' + '//')) return 'web';
  if (lower.startsWith('file:' + '//')) return 'file';
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return 'unsafe';
  return 'path';
}

export function normalizeLinks(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    if (out.length >= 50) break;
    if (!item || typeof item !== 'object') continue;
    const url = typeof item.url === 'string' ? item.url.trim().slice(0, 500) : '';
    if (!url || classifyLinkUrl(url) === 'unsafe') continue;
    const label = typeof item.label === 'string' && item.label.trim() ? item.label.trim().slice(0, 120) : url.slice(0, 60);
    let id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : makeId('lnk');
    if (seen.has(id)) id = makeId('lnk');
    seen.add(id);
    out.push({ id, label, url });
  }
  return out;
}

export function normalizeDecisions(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    if (out.length >= 100) break;
    if (!item || typeof item !== 'object') continue;
    const text = typeof item.text === 'string' ? item.text.trim().slice(0, 500) : '';
    if (!text) continue;
    const date = isValidDate(item.date) ? item.date : todayIso();
    let id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : makeId('dec');
    if (seen.has(id)) id = makeId('dec');
    seen.add(id);
    out.push({ id, date, text });
  }
  return out;
}

export function normalizeCustomTemplates(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const tpl of list) {
    if (out.length >= 30) break;
    if (!tpl || typeof tpl !== 'object') continue;
    const name = typeof tpl.name === 'string' && tpl.name.trim() ? tpl.name.trim().slice(0, 80) : '';
    if (!name) continue;
    let id = typeof tpl.id === 'string' && tpl.id.trim() ? tpl.id.trim() : makeId('tpl');
    if (seen.has(id)) id = makeId('tpl');
    seen.add(id);
    const phases = [];
    for (const ph of (Array.isArray(tpl.phases) ? tpl.phases : [])) {
      if (!ph || typeof ph !== 'object') continue;
      const phName = typeof ph.name === 'string' && ph.name.trim() ? ph.name.trim().slice(0, 120) : 'Phase';
      const aps = [];
      for (const ap of (Array.isArray(ph.aps) ? ph.aps : [])) {
        if (!ap || typeof ap !== 'object') continue;
        const apName = typeof ap.name === 'string' && ap.name.trim() ? ap.name.trim().slice(0, 160) : '';
        if (!apName) continue;
        aps.push({
          name: apName,
          description: typeof ap.description === 'string' ? ap.description.trim().slice(0, 300) : '',
          priority: VALID_PRIORITIES.has(ap.priority) ? ap.priority : '',
          isMilestone: Boolean(ap.isMilestone),
        });
      }
      phases.push({ name: phName, kind: VALID_KINDS.has(ph.kind) ? ph.kind : 'main', aps });
    }
    out.push({
      id,
      name,
      category: typeof tpl.category === 'string' ? tpl.category.trim().slice(0, 60) : '',
      builtin: false,
      phases,
    });
  }
  return out;
}

export const PRIORITY_LABELS = {
  '': 'Keine',
  niedrig: 'Niedrig',
  mittel: 'Mittel',
  hoch: 'Hoch',
};

export function normalizeChecklist(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    if (out.length >= 100) break;
    if (!item || typeof item !== 'object') continue;
    const text = typeof item.text === 'string' ? item.text.trim().slice(0, 200) : '';
    if (!text) continue;
    let id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : makeId('chk');
    if (seen.has(id)) id = makeId('chk');
    seen.add(id);
    out.push({ id, text, done: Boolean(item.done) });
  }
  return out;
}

export function normalizeDependsOn(list, selfId) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const id = item.trim();
    if (!id || id === selfId || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function classifyPhase(phase) {
  if (phase.kind && VALID_KINDS.has(phase.kind)) return phase.kind;
  const name = (phase.name || '').trim();
  const aps = phase.aps || [];
  const allEntfallen = aps.length > 0 && aps.every((a) => a.status === 'entfallen');
  if (/\(entfallen\)/i.test(name) || phase.status === 'entfallen' || allEntfallen) {
    return 'entfallen';
  }
  if (/^(Begleitend|DRV)\b/i.test(name)) {
    return 'side';
  }
  return 'main';
}

export function shortLabel(name, maxLen = 28) {
  const clean = (name || '').trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen - 2).trimEnd() + '…';
}

// Meldung für abgelehnte Datumsänderungen (wird von der Oberfläche als Hinweis angezeigt)
export const WARN_START_AFTER_DUE = 'Startdatum darf nicht nach dem Fälligkeitsdatum liegen – Änderung nicht übernommen.';
export function predecessorWarning(name, isoDate) {
  const n = (name || '').trim();
  const short = n.length > 32 ? n.slice(0, 31).trimEnd() + '…' : n;
  const parts = isoDate.split('-');
  return 'Termin darf nicht vor Vorgänger-Termin (' + short + ', ' + parts[2] + '.' + parts[1] + '.' + parts[0] + ') liegen.';
}

// Wendet Start/Fällig aus einem Patch an; lehnt Start > Fällig ab. Gibt eine Warnung oder null zurück.
function applyDatePatch(target, patch) {
  let nextStart = target.startDate || null;
  let nextDue = target.due || null;
  if (patch.startDate !== undefined) nextStart = isValidDate(patch.startDate) ? patch.startDate : null;
  if (patch.due !== undefined) nextDue = isValidDate(patch.due) ? patch.due : null;
  if (nextStart && nextDue && nextStart > nextDue) {
    // Nur ablehnen, wenn die Änderung die Reihenfolge verletzt (Altbestände bleiben unangetastet)
    const changed = (patch.startDate !== undefined && nextStart !== (target.startDate || null)) ||
      (patch.due !== undefined && nextDue !== (target.due || null));
    if (changed) return WARN_START_AFTER_DUE;
  }
  if (patch.startDate !== undefined) target.startDate = nextStart;
  if (patch.due !== undefined) target.due = nextDue;
  return null;
}

function makeId(prefix) {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
}

export function buildSeedSnapshot() {
  if (rawSeed && Array.isArray(rawSeed.projects) && Array.isArray(rawSeed.tradeRoutes)) {
    const normalized = validateAndNormalizeSnapshot(rawSeed);
    if (normalized.ok) return normalized.snapshot;
  }
  const projects = (rawSeed.projects || []).map((p) => {
    const pos = null;
    return {
      id: String(p.id),
      name: String(p.name || 'Unbenanntes Projekt'),
      shortName: p.shortName || shortLabel(p.name, 26),
      color: p.color || '#4f8cff',
      description: String(p.description || ''),
      pos,
      phases: (p.phases || []).map((ph) => ({
        id: String(ph.id),
        name: String(ph.name || 'Unbenannte Phase'),
        kind: classifyPhase(ph),
        description: String(ph.description || ''),
        aps: (ph.aps || []).map((ap) => ({
          id: String(ap.id),
          name: String(ap.name || 'Arbeitspaket'),
          status: VALID_STATUSES.has(ap.status) ? ap.status : 'offen',
          due: isValidDate(ap.due) ? ap.due : null,
          description: String(ap.description || ''),
          note: String(ap.note || ''),
          priority: VALID_PRIORITIES.has(ap.priority) ? ap.priority : '',
          checklist: normalizeChecklist(ap.checklist),
          isMilestone: Boolean(ap.isMilestone),
          startDate: isValidDate(ap.startDate) ? ap.startDate : null,
          blocked: Boolean(ap.blocked),
          blockedReason: typeof ap.blockedReason === 'string' ? ap.blockedReason.trim().slice(0, 200) : '',
          dependsOn: normalizeDependsOn(ap.dependsOn, String(ap.id)),
          statusLog: Array.isArray(ap.statusLog) ? ap.statusLog.slice(0, 50) : [],
        })),
      })),
    };
  });

  const tradeRoutes = [];

  return {
    app: APP_ID,
    schemaVersion: SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    projects,
    tradeRoutes,
  };
}

export function validateAndNormalizeSnapshot(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Die Datei enthält kein gültiges JSON-Objekt.' };
  }
  if (!Array.isArray(raw.projects)) {
    return { ok: false, error: 'Feld „projects“ fehlt oder ist keine Liste.' };
  }

  const projects = [];
  const projectIds = new Set();
  const phaseIds = new Set();
  const apIds = new Set();

  for (const p of raw.projects) {
    if (!p || typeof p !== 'object') continue;
    let pid = typeof p.id === 'string' && p.id.trim() ? p.id.trim() : makeId('proj');
    if (projectIds.has(pid)) pid = makeId('proj');
    projectIds.add(pid);

    const name = typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Unbenanntes Projekt';
    const color = typeof p.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color : '#4f8cff';
    const pos = (p.pos && typeof p.pos.x === 'number' && Number.isFinite(p.pos.x) && typeof p.pos.z === 'number' && Number.isFinite(p.pos.z))
      ? { x: Math.round(p.pos.x * 10) / 10, z: Math.round(p.pos.z * 10) / 10 }
      : null;

    const phases = [];
    for (const ph of (Array.isArray(p.phases) ? p.phases : [])) {
      if (!ph || typeof ph !== 'object') continue;
      let phId = typeof ph.id === 'string' && ph.id.trim() ? ph.id.trim() : makeId('ph');
      if (phaseIds.has(phId)) phId = makeId('ph');
      phaseIds.add(phId);

      const aps = [];
      for (const ap of (Array.isArray(ph.aps) ? ph.aps : [])) {
        if (!ap || typeof ap !== 'object') continue;
        let apId = typeof ap.id === 'string' && ap.id.trim() ? ap.id.trim() : makeId('ap');
        if (apIds.has(apId)) apId = makeId('ap');
        apIds.add(apId);

        const status = VALID_STATUSES.has(ap.status) ? ap.status : 'offen';
        const due = isValidDate(ap.due) ? ap.due : null;
        const statusLog = [];
        if (Array.isArray(ap.statusLog)) {
          for (const entry of ap.statusLog.slice(0, 100)) {
            if (!entry || typeof entry !== 'object') continue;
            statusLog.push({
              at: typeof entry.at === 'string' ? entry.at : new Date().toISOString(),
              from: typeof entry.from === 'string' ? entry.from : '',
              to: typeof entry.to === 'string' ? entry.to : '',
              note: typeof entry.note === 'string' ? entry.note : '',
            });
          }
        }
        aps.push({
          id: apId,
          name: typeof ap.name === 'string' && ap.name.trim() ? ap.name.trim() : 'Arbeitspaket',
          status,
          due,
          description: typeof ap.description === 'string' ? ap.description : '',
          note: typeof ap.note === 'string' ? ap.note : '',
          priority: VALID_PRIORITIES.has(ap.priority) ? ap.priority : '',
          checklist: normalizeChecklist(ap.checklist),
          isMilestone: Boolean(ap.isMilestone),
          startDate: isValidDate(ap.startDate) ? ap.startDate : null,
          blocked: Boolean(ap.blocked),
          blockedReason: typeof ap.blockedReason === 'string' ? ap.blockedReason.trim().slice(0, 200) : '',
          dependsOn: normalizeDependsOn(ap.dependsOn, apId),
          effortHours: normalizeNumberField(ap.effortHours),
          budgetEur: normalizeNumberField(ap.budgetEur),
          links: normalizeLinks(ap.links),
          decisions: normalizeDecisions(ap.decisions),
          statusLog,
        });
      }

      phases.push({
        id: phId,
        name: typeof ph.name === 'string' && ph.name.trim() ? ph.name.trim() : 'Phase',
        kind: classifyPhase({ name: ph.name, kind: ph.kind, status: ph.status, aps }),
        description: typeof ph.description === 'string' ? ph.description : '',
        startDate: isValidDate(ph.startDate) ? ph.startDate : null,
        due: isValidDate(ph.due) ? ph.due : null,
        links: normalizeLinks(ph.links),
        decisions: normalizeDecisions(ph.decisions),
        aps,
      });
    }

    projects.push({
      id: pid,
      name,
      shortName: typeof p.shortName === 'string' && p.shortName.trim() ? p.shortName.trim() : shortLabel(name, 26),
      color,
      category: typeof p.category === 'string' ? p.category.trim().slice(0, 60) : '',
      description: typeof p.description === 'string' ? p.description : '',
      startDate: isValidDate(p.startDate) ? p.startDate : null,
      due: isValidDate(p.due) ? p.due : null,
      links: normalizeLinks(p.links),
      decisions: normalizeDecisions(p.decisions),
      pos,
      phases,
    });
  }

  const tradeRoutes = [];
  for (const r of (Array.isArray(raw.tradeRoutes) ? raw.tradeRoutes : [])) {
    if (!r || typeof r !== 'object') continue;
    if (!projectIds.has(r.fromProjectId) || !projectIds.has(r.toProjectId)) continue;
    if (r.fromProjectId === r.toProjectId) continue;
    tradeRoutes.push({
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : makeId('route'),
      fromProjectId: r.fromProjectId,
      fromPhaseId: (typeof r.fromPhaseId === 'string' && phaseIds.has(r.fromPhaseId)) ? r.fromPhaseId : null,
      toProjectId: r.toProjectId,
      toPhaseId: (typeof r.toPhaseId === 'string' && phaseIds.has(r.toPhaseId)) ? r.toPhaseId : null,
      label: typeof r.label === 'string' && r.label.trim() ? r.label.trim() : 'Handelsroute',
      kind: typeof r.kind === 'string' ? r.kind : 'Schnittstelle',
      isExample: Boolean(r.isExample),
    });
  }

  return {
    ok: true,
    snapshot: {
      app: APP_ID,
      schemaVersion: SCHEMA_VERSION,
      savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : new Date().toISOString(),
      projects,
      tradeRoutes,
      customTemplates: normalizeCustomTemplates(raw.customTemplates),
    },
  };
}

export class InselweltModel {
  constructor(snapshot) {
    this.loadSnapshot(snapshot || buildSeedSnapshot());
  }

  loadSnapshot(snapshot) {
    this.lastWarning = null;
    this.raw = structuredClone(snapshot);
    this._rebuildDerived();
  }

  _rebuildDerived() {
    this.today = todayIso();
    this.projectById = new Map();
    this.phaseById = new Map();
    this.apById = new Map();
    this.allAps = [];

    this.projects = this.raw.projects.map((p) => {
      const allAps = [];
      const phases = p.phases.map((ph, idx) => {
        const aps = ph.aps.map((ap, apIdx) => {
          const tState = termState(ap, this.today);
          const cl = Array.isArray(ap.checklist) ? ap.checklist : [];
          let clDone = 0;
          for (const c of cl) if (c.done) clDone++;
          const item = {
            ...ap,
            priority: VALID_PRIORITIES.has(ap.priority) ? ap.priority : '',
            checklist: cl,
            checklistDone: clDone,
            checklistTotal: cl.length,
            isMilestone: Boolean(ap.isMilestone),
            startDate: isValidDate(ap.startDate) ? ap.startDate : null,
            blocked: Boolean(ap.blocked),
            blockedReason: typeof ap.blockedReason === 'string' ? ap.blockedReason : '',
            dependsOn: normalizeDependsOn(ap.dependsOn, ap.id),
            openDependsOn: [],
            isBlockedEffective: Boolean(ap.blocked),
            effortHours: normalizeNumberField(ap.effortHours),
            budgetEur: normalizeNumberField(ap.budgetEur),
            links: Array.isArray(ap.links) ? ap.links : [],
            decisions: Array.isArray(ap.decisions) ? ap.decisions : [],
            termState: tState,
            projectId: p.id,
            phaseId: ph.id,
            index: apIdx,
          };
          allAps.push(item);
          this.allAps.push(item);
          this.apById.set(item.id, item);
          return item;
        });
        const summary = summarizeAps(aps, this.today);
        const isComplete = summary.total > 0 && summary.done === summary.total;
        let phEffortTotal = 0, phEffortDone = 0, phBudgetTotal = 0, phBudgetDone = 0;
        for (const a of aps) {
          if (a.status === 'entfallen') continue;
          if (a.effortHours) { phEffortTotal += a.effortHours; if (a.status === 'erledigt') phEffortDone += a.effortHours; }
          if (a.budgetEur) { phBudgetTotal += a.budgetEur; if (a.status === 'erledigt') phBudgetDone += a.budgetEur; }
        }
        const phItem = {
          ...ph,
          shortName: shortLabel(ph.name, 28),
          order: idx,
          aps,
          summary,
          isComplete,
          effortTotal: Math.round(phEffortTotal * 100) / 100,
          effortDone: Math.round(phEffortDone * 100) / 100,
          budgetTotal: Math.round(phBudgetTotal * 100) / 100,
          budgetDone: Math.round(phBudgetDone * 100) / 100,
          startDate: isValidDate(ph.startDate) ? ph.startDate : null,
          due: isValidDate(ph.due) ? ph.due : null,
          links: Array.isArray(ph.links) ? ph.links : [],
          decisions: Array.isArray(ph.decisions) ? ph.decisions : [],
          projectId: p.id,
        };
        this.phaseById.set(phItem.id, phItem);
        return phItem;
      });

      const summary = summarizeAps(allAps, this.today);
      let pEffortTotal = 0, pEffortDone = 0, pBudgetTotal = 0, pBudgetDone = 0;
      for (const phItem of phases) {
        pEffortTotal += phItem.effortTotal; pEffortDone += phItem.effortDone;
        pBudgetTotal += phItem.budgetTotal; pBudgetDone += phItem.budgetDone;
      }
      const projItem = {
        ...p,
        shortName: p.shortName || shortLabel(p.name, 26),
        category: typeof p.category === 'string' ? p.category : '',
        startDate: isValidDate(p.startDate) ? p.startDate : null,
        due: isValidDate(p.due) ? p.due : null,
        effortTotal: Math.round(pEffortTotal * 100) / 100,
        effortDone: Math.round(pEffortDone * 100) / 100,
        budgetTotal: Math.round(pBudgetTotal * 100) / 100,
        budgetDone: Math.round(pBudgetDone * 100) / 100,
        links: Array.isArray(p.links) ? p.links : [],
        decisions: Array.isArray(p.decisions) ? p.decisions : [],
        phases,
        summary,
      };
      this.projectById.set(projItem.id, projItem);
      return projItem;
    });

    // Zweiter Durchlauf: Abhängigkeiten (dependsOn) auflösen & offene Vorgänger markieren
    for (const item of this.allAps) {
      item.dependsOn = item.dependsOn.filter((depId) => depId !== item.id && this.apById.has(depId));
      item.openDependsOn = item.dependsOn.filter((depId) => {
        const dep = this.apById.get(depId);
        return dep && dep.status !== 'erledigt' && dep.status !== 'entfallen';
      });
      item.isBlockedEffective = Boolean(item.blocked || item.openDependsOn.length > 0);
    }

    if (!Array.isArray(this.raw.customTemplates)) this.raw.customTemplates = [];
    this.customTemplates = this.raw.customTemplates.slice();
    this.tradeRoutes = this.raw.tradeRoutes.slice();
  }

  exportSnapshot() {
    this.raw.app = APP_ID;
    this.raw.schemaVersion = SCHEMA_VERSION;
    this.raw.savedAt = new Date().toISOString();
    return structuredClone(this.raw);
  }

  exportJsonString() {
    return JSON.stringify(this.exportSnapshot(), null, 2);
  }

  importJsonString(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return { ok: false, error: 'Ungültige JSON-Datei (Syntaxfehler beim Lesen).' };
    }
    const res = validateAndNormalizeSnapshot(parsed);
    if (!res.ok) return res;
    this.loadSnapshot(res.snapshot);
    return { ok: true };
  }

  resetToSeed() {
    this.loadSnapshot(buildSeedSnapshot());
  }

  // --- CRUD ---
  getAllTemplates() {
    return [...BUILTIN_PROJECT_TEMPLATES, ...(this.raw.customTemplates || [])];
  }

  getCategories() {
    const set = new Set(PROJECT_CATEGORIES);
    for (const p of this.raw.projects) {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    }
    return Array.from(set);
  }

  createProject({ name, color, description, category, templateId }) {
    const cleanName = (name || '').trim();
    if (!cleanName) return null;
    const id = makeId('proj');
    const col = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : PROJECT_PALETTE[this.raw.projects.length % PROJECT_PALETTE.length].hex;
    const tpl = this.getAllTemplates().find((t) => t.id === templateId) || BUILTIN_PROJECT_TEMPLATES[0];
    const cleanCat = typeof category === 'string' && category.trim() ? category.trim().slice(0, 60) : (tpl.category || '');
    const phases = (tpl.phases || []).map((ph) => ({
      id: makeId('ph'),
      name: ph.name || 'Phase 1',
      kind: VALID_KINDS.has(ph.kind) ? ph.kind : 'main',
      description: '',
      links: [],
      decisions: [],
      aps: (ph.aps || []).map((ap) => ({
        id: makeId('ap'),
        name: ap.name || 'Arbeitspaket',
        status: 'offen',
        due: null,
        startDate: null,
        description: ap.description || '',
        note: '',
        priority: VALID_PRIORITIES.has(ap.priority) ? ap.priority : '',
        checklist: [],
        isMilestone: Boolean(ap.isMilestone),
        blocked: false,
        blockedReason: '',
        dependsOn: [],
        effortHours: null,
        budgetEur: null,
        links: [],
        decisions: [],
        statusLog: [],
      })),
    }));
    this.raw.projects.push({
      id,
      name: cleanName,
      shortName: shortLabel(cleanName, 26),
      color: col,
      category: cleanCat,
      description: (description || '').trim(),
      links: [],
      decisions: [],
      pos: null,
      phases,
    });
    this._rebuildDerived();
    return this.projectById.get(id);
  }

  saveProjectAsTemplate(projectId, customName) {
    const p = this.raw.projects.find((x) => x.id === projectId);
    if (!p) return null;
    const name = (typeof customName === 'string' && customName.trim()) ? customName.trim().slice(0, 80) : ('Vorlage: ' + (p.shortName || p.name)).slice(0, 80);
    if (!Array.isArray(this.raw.customTemplates)) this.raw.customTemplates = [];
    const tpl = {
      id: makeId('tpl'),
      name,
      category: p.category || '',
      builtin: false,
      phases: (p.phases || []).map((ph) => ({
        name: ph.name,
        kind: ph.kind || 'main',
        aps: (ph.aps || []).map((ap) => ({
          name: ap.name,
          description: ap.description || '',
          priority: ap.priority || '',
          isMilestone: Boolean(ap.isMilestone),
        })),
      })),
    };
    this.raw.customTemplates.push(tpl);
    this._rebuildDerived();
    return tpl;
  }

  deleteCustomTemplate(templateId) {
    if (!Array.isArray(this.raw.customTemplates)) return false;
    const idx = this.raw.customTemplates.findIndex((t) => t.id === templateId);
    if (idx < 0) return false;
    this.raw.customTemplates.splice(idx, 1);
    this._rebuildDerived();
    return true;
  }

  updateProject(projectId, patch) {
    this.lastWarning = null;
    const p = this.raw.projects.find((x) => x.id === projectId);
    if (!p) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) {
      p.name = patch.name.trim();
      p.shortName = shortLabel(p.name, 26);
    }
    if (typeof patch.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(patch.color)) {
      p.color = patch.color;
    }
    if (typeof patch.description === 'string') {
      p.description = patch.description.trim();
    }
    if (typeof patch.category === 'string') {
      p.category = patch.category.trim().slice(0, 60);
    }
    this.lastWarning = applyDatePatch(p, patch);
    if (patch.pos && typeof patch.pos.x === 'number' && typeof patch.pos.z === 'number') {
      p.pos = { x: Math.round(patch.pos.x * 10) / 10, z: Math.round(patch.pos.z * 10) / 10 };
    }
    this._rebuildDerived();
    return this.projectById.get(projectId);
  }

  deleteProject(projectId) {
    const idx = this.raw.projects.findIndex((x) => x.id === projectId);
    if (idx < 0) return false;
    this.raw.projects.splice(idx, 1);
    this.raw.tradeRoutes = this.raw.tradeRoutes.filter(
      (r) => r.fromProjectId !== projectId && r.toProjectId !== projectId
    );
    this._rebuildDerived();
    return true;
  }

  createPhase({ projectId, name, kind, description }) {
    const p = this.raw.projects.find((x) => x.id === projectId);
    const cleanName = (name || '').trim();
    if (!p || !cleanName) return null;
    const id = makeId('ph');
    p.phases.push({
      id,
      name: cleanName,
      kind: VALID_KINDS.has(kind) ? kind : 'main',
      description: (description || '').trim(),
      aps: [],
    });
    this._rebuildDerived();
    return this.phaseById.get(id);
  }

  updatePhase(phaseId, patch) {
    this.lastWarning = null;
    for (const p of this.raw.projects) {
      const ph = p.phases.find((x) => x.id === phaseId);
      if (!ph) continue;
      if (typeof patch.name === 'string' && patch.name.trim()) ph.name = patch.name.trim();
      if (VALID_KINDS.has(patch.kind)) ph.kind = patch.kind;
      if (typeof patch.description === 'string') ph.description = patch.description.trim();
      this.lastWarning = applyDatePatch(ph, patch);
      this._rebuildDerived();
      return this.phaseById.get(phaseId);
    }
    return null;
  }

  deletePhase(phaseId) {
    for (const p of this.raw.projects) {
      const idx = p.phases.findIndex((x) => x.id === phaseId);
      if (idx >= 0) {
        p.phases.splice(idx, 1);
        for (const r of this.raw.tradeRoutes) {
          if (r.fromPhaseId === phaseId) r.fromPhaseId = null;
          if (r.toPhaseId === phaseId) r.toPhaseId = null;
        }
        this._rebuildDerived();
        return true;
      }
    }
    return false;
  }

  createAp({ projectId, phaseId, name, status, due, startDate, description, note, priority, checklist, isMilestone, blocked, blockedReason, dependsOn, effortHours, budgetEur }) {
    this.lastWarning = null;
    const p = this.raw.projects.find((x) => x.id === projectId);
    if (!p) return null;
    const ph = p.phases.find((x) => x.id === phaseId);
    const cleanName = (name || '').trim();
    if (!ph || !cleanName) return null;
    if (isValidDate(startDate) && isValidDate(due) && startDate > due) {
      this.lastWarning = WARN_START_AFTER_DUE;
      return null;
    }
    const id = makeId('ap');
    const st = VALID_STATUSES.has(status) ? status : 'offen';
    const cleanNote = (note || '').trim();
    const statusLog = cleanNote
      ? [{ at: new Date().toISOString(), from: '', to: st, note: cleanNote }]
      : [];
    ph.aps.push({
      id,
      name: cleanName,
      status: st,
      due: isValidDate(due) ? due : null,
      description: (description || '').trim(),
      note: cleanNote,
      priority: VALID_PRIORITIES.has(priority) ? priority : '',
      checklist: normalizeChecklist(checklist),
      isMilestone: Boolean(isMilestone),
      startDate: isValidDate(startDate) ? startDate : null,
      blocked: Boolean(blocked),
      blockedReason: typeof blockedReason === 'string' ? blockedReason.trim().slice(0, 200) : '',
      dependsOn: normalizeDependsOn(dependsOn, id),
      effortHours: normalizeNumberField(effortHours),
      budgetEur: normalizeNumberField(budgetEur),
      links: [],
      decisions: [],
      statusLog,
    });
    this._rebuildDerived();
    return this.apById.get(id);
  }

  updateAp(apId, patch) {
    this.lastWarning = null;
    for (const p of this.raw.projects) {
      for (const ph of p.phases) {
        const ap = ph.aps.find((x) => x.id === apId);
        if (!ap) continue;
        const prevStatus = ap.status;
        if (typeof patch.name === 'string' && patch.name.trim()) ap.name = patch.name.trim();
        if (patch.status !== undefined && VALID_STATUSES.has(patch.status)) ap.status = patch.status;
        const constraint = this.getPredecessorDateConstraint(apId);
        const datePatch = {};
        if (patch.due !== undefined) {
          const nextDue = isValidDate(patch.due) ? patch.due : null;
          if (nextDue && constraint.minDate && nextDue < constraint.minDate && nextDue !== ap.due) {
            this.lastWarning = predecessorWarning(constraint.predecessorName, constraint.minDate);
          } else {
            datePatch.due = nextDue;
          }
        }
        if (patch.startDate !== undefined) {
          const nextStart = isValidDate(patch.startDate) ? patch.startDate : null;
          if (nextStart && constraint.minDate && nextStart < constraint.minDate && nextStart !== ap.startDate) {
            this.lastWarning = predecessorWarning(constraint.predecessorName, constraint.minDate);
          } else {
            datePatch.startDate = nextStart;
          }
        }
        if (this.lastWarning) {
          // Termine nur gemeinsam übernehmen, damit Start/Fällig nicht auseinanderlaufen
          delete datePatch.due;
          delete datePatch.startDate;
        }
        const orderWarn = applyDatePatch(ap, datePatch);
        if (orderWarn) this.lastWarning = orderWarn;
        if (typeof patch.description === 'string') ap.description = patch.description.trim();
        if (patch.priority !== undefined && VALID_PRIORITIES.has(patch.priority)) ap.priority = patch.priority;
        if (patch.checklist !== undefined) ap.checklist = normalizeChecklist(patch.checklist);
        if (patch.isMilestone !== undefined) ap.isMilestone = Boolean(patch.isMilestone);
        if (patch.effortHours !== undefined) ap.effortHours = normalizeNumberField(patch.effortHours);
        if (patch.budgetEur !== undefined) ap.budgetEur = normalizeNumberField(patch.budgetEur);
        if (patch.blocked !== undefined) ap.blocked = Boolean(patch.blocked);
        if (typeof patch.blockedReason === 'string') ap.blockedReason = patch.blockedReason.trim().slice(0, 200);
        if (patch.dependsOn !== undefined) ap.dependsOn = normalizeDependsOn(patch.dependsOn, ap.id);

        const statusChanged = ap.status !== prevStatus;
        const incomingNote = typeof patch.logNote === 'string' ? patch.logNote.trim() : '';
        if (incomingNote) ap.note = incomingNote;

        if (statusChanged || incomingNote) {
          if (!Array.isArray(ap.statusLog)) ap.statusLog = [];
          ap.statusLog.unshift({
            at: new Date().toISOString(),
            from: statusChanged ? prevStatus : ap.status,
            to: ap.status,
            note: incomingNote,
          });
        }
        this._rebuildDerived();
        return this.apById.get(apId);
      }
    }
    return null;
  }

  addChecklistItem(apId, text) {
    const clean = typeof text === 'string' ? text.trim().slice(0, 200) : '';
    if (!clean) return null;
    for (const p of this.raw.projects) {
      for (const ph of p.phases) {
        const ap = ph.aps.find((x) => x.id === apId);
        if (!ap) continue;
        if (!Array.isArray(ap.checklist)) ap.checklist = [];
        if (ap.checklist.length >= 100) return null;
        ap.checklist.push({ id: makeId('chk'), text: clean, done: false });
        this._rebuildDerived();
        return this.apById.get(apId);
      }
    }
    return null;
  }

  toggleChecklistItem(apId, itemId) {
    for (const p of this.raw.projects) {
      for (const ph of p.phases) {
        const ap = ph.aps.find((x) => x.id === apId);
        if (!ap || !Array.isArray(ap.checklist)) continue;
        const item = ap.checklist.find((c) => c.id === itemId);
        if (!item) continue;
        item.done = !item.done;
        this._rebuildDerived();
        return this.apById.get(apId);
      }
    }
    return null;
  }

  deleteChecklistItem(apId, itemId) {
    for (const p of this.raw.projects) {
      for (const ph of p.phases) {
        const ap = ph.aps.find((x) => x.id === apId);
        if (!ap || !Array.isArray(ap.checklist)) continue;
        const idx = ap.checklist.findIndex((c) => c.id === itemId);
        if (idx < 0) continue;
        ap.checklist.splice(idx, 1);
        this._rebuildDerived();
        return this.apById.get(apId);
      }
    }
    return null;
  }

  getPredecessorDateConstraint(apId) {
    const ap = this.apById.get(apId);
    if (!ap || !Array.isArray(ap.dependsOn) || ap.dependsOn.length === 0) {
      return { minDate: null, predecessorName: '', predecessorId: null };
    }
    let minDate = null;
    let predecessorName = '';
    let predecessorId = null;
    for (const depId of ap.dependsOn) {
      const dep = this.apById.get(depId);
      if (!dep || !isValidDate(dep.due)) continue;
      if (!minDate || dep.due > minDate) {
        minDate = dep.due;
        predecessorName = dep.name;
        predecessorId = dep.id;
      }
    }
    return { minDate, predecessorName, predecessorId };
  }

  _findRawEntity(entityType, entityId) {
    if (entityType === 'project') return this.raw.projects.find((p) => p.id === entityId) || null;
    if (entityType === 'phase') {
      for (const p of this.raw.projects) {
        const ph = p.phases.find((x) => x.id === entityId);
        if (ph) return ph;
      }
      return null;
    }
    if (entityType === 'ap') {
      for (const p of this.raw.projects) {
        for (const ph of p.phases) {
          const ap = ph.aps.find((x) => x.id === entityId);
          if (ap) return ap;
        }
      }
    }
    return null;
  }

  addLink(entityType, entityId, { label, url }) {
    const ent = this._findRawEntity(entityType, entityId);
    if (!ent) return { ok: false, error: 'Element nicht gefunden.' };
    const cleanUrl = typeof url === 'string' ? url.trim().slice(0, 500) : '';
    if (!cleanUrl || classifyLinkUrl(cleanUrl) === 'unsafe') {
      return { ok: false, error: 'Unsichere oder leere URL (nur http(s), file oder lokaler Pfad erlaubt).' };
    }
    if (!Array.isArray(ent.links)) ent.links = [];
    if (ent.links.length >= 50) return { ok: false, error: 'Maximal 50 Links möglich.' };
    const cleanLabel = typeof label === 'string' && label.trim() ? label.trim().slice(0, 120) : cleanUrl.slice(0, 60);
    ent.links.push({ id: makeId('lnk'), label: cleanLabel, url: cleanUrl });
    this._rebuildDerived();
    return { ok: true };
  }

  removeLink(entityType, entityId, linkId) {
    const ent = this._findRawEntity(entityType, entityId);
    if (!ent || !Array.isArray(ent.links)) return false;
    const idx = ent.links.findIndex((x) => x.id === linkId);
    if (idx < 0) return false;
    ent.links.splice(idx, 1);
    this._rebuildDerived();
    return true;
  }

  addDecision(entityType, entityId, { date, text }) {
    const ent = this._findRawEntity(entityType, entityId);
    const cleanText = typeof text === 'string' ? text.trim().slice(0, 500) : '';
    if (!ent || !cleanText) return false;
    if (!Array.isArray(ent.decisions)) ent.decisions = [];
    if (ent.decisions.length >= 100) return false;
    ent.decisions.unshift({ id: makeId('dec'), date: isValidDate(date) ? date : todayIso(), text: cleanText });
    this._rebuildDerived();
    return true;
  }

  removeDecision(entityType, entityId, decId) {
    const ent = this._findRawEntity(entityType, entityId);
    if (!ent || !Array.isArray(ent.decisions)) return false;
    const idx = ent.decisions.findIndex((x) => x.id === decId);
    if (idx < 0) return false;
    ent.decisions.splice(idx, 1);
    this._rebuildDerived();
    return true;
  }

  addDependency(apId, depApId) {
    if (!apId || !depApId || apId === depApId) return null;
    if (!this.apById.has(depApId)) return null;
    for (const p of this.raw.projects) {
      for (const ph of p.phases) {
        const ap = ph.aps.find((x) => x.id === apId);
        if (!ap) continue;
        if (!Array.isArray(ap.dependsOn)) ap.dependsOn = [];
        if (!ap.dependsOn.includes(depApId)) ap.dependsOn.push(depApId);
        this._rebuildDerived();
        const c = this.getPredecessorDateConstraint(apId);
        let adjustedTo = null;
        if (c.minDate) {
          if (isValidDate(ap.due) && ap.due < c.minDate) { ap.due = c.minDate; adjustedTo = c.minDate; }
          if (isValidDate(ap.startDate) && ap.startDate < c.minDate) { ap.startDate = c.minDate; adjustedTo = c.minDate; }
          if (adjustedTo) this._rebuildDerived();
        }
        return { ap: this.apById.get(apId), adjustedTo, predecessorName: c.predecessorName };
      }
    }
    return null;
  }

  removeDependency(apId, depApId) {
    for (const p of this.raw.projects) {
      for (const ph of p.phases) {
        const ap = ph.aps.find((x) => x.id === apId);
        if (!ap || !Array.isArray(ap.dependsOn)) continue;
        const idx = ap.dependsOn.indexOf(depApId);
        if (idx < 0) continue;
        ap.dependsOn.splice(idx, 1);
        this._rebuildDerived();
        return this.apById.get(apId);
      }
    }
    return null;
  }

  deleteAp(apId) {
    for (const p of this.raw.projects) {
      for (const ph of p.phases) {
        const idx = ph.aps.findIndex((x) => x.id === apId);
        if (idx >= 0) {
          ph.aps.splice(idx, 1);
          for (const pp of this.raw.projects) {
            for (const pph of pp.phases) {
              for (const aap of pph.aps) {
                if (Array.isArray(aap.dependsOn)) {
                  aap.dependsOn = aap.dependsOn.filter((x) => x !== apId);
                }
              }
            }
          }
          this._rebuildDerived();
          return true;
        }
      }
    }
    return false;
  }

  createTradeRoute({ fromProjectId, toProjectId, label }) {
    if (!fromProjectId || !toProjectId || fromProjectId === toProjectId) return null;
    if (!this.projectById.has(fromProjectId) || !this.projectById.has(toProjectId)) return null;
    const id = makeId('route');
    const route = {
      id,
      fromProjectId,
      fromPhaseId: null,
      toProjectId,
      toPhaseId: null,
      label: (label || '').trim() || 'Verbindung',
      kind: 'Schnittstelle',
      isExample: false,
    };
    this.raw.tradeRoutes.push(route);
    this._rebuildDerived();
    return route;
  }

  deleteTradeRoute(routeId) {
    const idx = this.raw.tradeRoutes.findIndex((r) => r.id === routeId);
    if (idx < 0) return false;
    this.raw.tradeRoutes.splice(idx, 1);
    this._rebuildDerived();
    return true;
  }
}
