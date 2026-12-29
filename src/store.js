// Persistenz: localStorage + IndexedDB-Fallback + Datei-Export (iCloud Drive / macOS) & Import
const STORAGE_KEY = '3d-project-planning.v1';
const IDB_NAME = '3d-project-planning-db';
const IDB_STORE = 'snapshots';
const IDB_KEY = 'current';

function openIdb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB nicht verfügbar'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB-Fehler'));
  });
}

async function idbGet() {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
    req.onsuccess = () => { db.close(); resolve(req.result || null); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

async function idbSet(value) {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const req = tx.objectStore(IDB_STORE).put(value, IDB_KEY);
    req.onsuccess = () => { db.close(); resolve(true); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function loadSavedState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return { raw, backend: 'localStorage' };
  } catch (_) {
    // localStorage gesperrt (z. B. privates Fenster oder Sandbox)
  }
  try {
    const raw = await idbGet();
    if (raw) return { raw, backend: 'indexeddb' };
  } catch (_) {
    // IndexedDB nicht verfügbar
  }
  return { raw: null, backend: 'none' };
}

export async function saveStateAuto(jsonText) {
  try {
    window.localStorage.setItem(STORAGE_KEY, jsonText);
    return { ok: true, backend: 'localStorage', at: new Date() };
  } catch (_) {
    // Fallback auf IndexedDB
  }
  try {
    await idbSet(jsonText);
    return { ok: true, backend: 'indexeddb', at: new Date() };
  } catch (_) {
    return { ok: false, backend: 'memory-only', at: new Date() };
  }
}

export async function saveJsonToFile(jsonText, filename) {
  // 1. Moderner File-System-Picker (falls verfügbar & erlaubt, z. B. direkt in iCloud Drive)
  if (typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{
          description: '3D Project Planning JSON-Stand',
          accept: { 'application/json': ['.json'] },
        }],
      });
      const writable = await handle.createWritable();
      await writable.write(jsonText);
      await writable.close();
      return { ok: true, method: 'picker', filename };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { ok: false, cancelled: true };
      }
      // Fallback auf Blob-Download
    }
  }

  // 2. Zuverlässiger Blob-Download (Safari macOS → Downloads / iCloud Drive)
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1500);
  return { ok: true, method: 'download', filename };
}

// ---------- Automatische Sicherungen (Versionen) ----------
// Bis zu MAX_BACKUPS Stände im Browser, damit ein versehentlicher Import, ein Zurücksetzen
// oder ein Fehlklick nicht alle Daten kostet. Älteste Sicherung fällt zuerst heraus.
const BACKUP_KEY = '3d-project-planning.v1.backups';
const EXPORT_KEY = '3d-project-planning.v1.lastFileExport';
export const MAX_BACKUPS = 12;
export const BACKUP_INTERVAL_MS = 30 * 60 * 1000;

function stripVolatile(jsonText) {
  // savedAt ändert sich bei jedem Export und zählt nicht als inhaltliche Änderung
  return String(jsonText || '').replace(/"savedAt":\s*"[^"]*",?/, '');
}

export function listBackups() {
  try {
    const raw = window.localStorage.getItem(BACKUP_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return arr.filter((b) => b && typeof b.json === 'string' && typeof b.at === 'string');
  } catch (_) {
    return [];
  }
}

function writeBackups(list) {
  // Bei vollem Speicher älteste Sicherungen verwerfen, bis es passt
  let arr = list.slice(0, MAX_BACKUPS);
  while (arr.length > 0) {
    try {
      window.localStorage.setItem(BACKUP_KEY, JSON.stringify(arr));
      return true;
    } catch (_) {
      arr = arr.slice(0, arr.length - 1);
    }
  }
  try { window.localStorage.removeItem(BACKUP_KEY); } catch (_) { /* ignore */ }
  return false;
}

// reason: 'start' | 'interval' | 'import' | 'reset' | 'restore'
// force: auch anlegen, wenn die letzte Sicherung jünger als das Intervall ist
export function createBackup(jsonText, reason, { force = false } = {}) {
  const list = listBackups();
  const last = list[0];
  if (last && stripVolatile(last.json) === stripVolatile(jsonText)) return { ok: true, skipped: 'unchanged' };
  if (!force && last && Date.now() - new Date(last.at).getTime() < BACKUP_INTERVAL_MS) return { ok: true, skipped: 'recent' };
  let projects = 0;
  let aps = 0;
  try {
    const parsed = JSON.parse(jsonText);
    projects = Array.isArray(parsed.projects) ? parsed.projects.length : 0;
    for (const p of parsed.projects || []) for (const ph of p.phases || []) aps += (ph.aps || []).length;
  } catch (_) { /* Zählung optional */ }
  const entry = { id: 'bk-' + Date.now().toString(36), at: new Date().toISOString(), reason, projects, aps, json: jsonText };
  const ok = writeBackups([entry, ...list]);
  return { ok, entry };
}

export function getBackup(id) {
  return listBackups().find((b) => b.id === id) || null;
}

// ---------- Willkommensfenster: nur beim allerersten Öffnen von selbst ----------
const WELCOME_KEY = '3d-project-planning.welcomeSeen';
export function isWelcomeSeen() {
  try { return window.localStorage.getItem(WELCOME_KEY) === '1'; } catch (_) { return false; }
}
export function markWelcomeSeen() {
  try { window.localStorage.setItem(WELCOME_KEY, '1'); } catch (_) { /* ignore */ }
}

export function markFileExported() {
  try { window.localStorage.setItem(EXPORT_KEY, new Date().toISOString()); } catch (_) { /* ignore */ }
}

export function getLastFileExport() {
  try {
    const v = window.localStorage.getItem(EXPORT_KEY);
    return v && !Number.isNaN(new Date(v).getTime()) ? new Date(v) : null;
  } catch (_) {
    return null;
  }
}
