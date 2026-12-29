// Einstiegspunkt der eigenständigen Inselwelt-App: Datenmodell, Auto-Save/Datei-Export, 3D-Szene & UI
import { InselweltModel, validateAndNormalizeSnapshot, PROJECT_CATEGORIES } from './data.js';
import { computeArchipelagoLayout } from './layout.js';
import { InselweltScene } from './scene.js';
import { InselweltUI } from './ui.js';
import { loadSavedState, saveStateAuto, saveJsonToFile, createBackup, getBackup, listBackups, markFileExported, getLastFileExport, isWelcomeSeen, markWelcomeSeen } from './store.js';
import { todayIso } from './dates.js';
import { initI18n, onLangChange, setUserStrings, getLang } from './i18n.js';
import { buildIcsCalendar, downloadIcsFile } from './ics.js';

function showWebGlFallback(container) {
  const box = document.createElement('div');
  box.className = 'webgl-fallback';
  box.textContent = getLang() === 'en'
    ? 'WebGL is not available in this browser. Please open the file in a current browser such as Safari, Chrome or Firefox.'
    : 'WebGL ist in diesem Browser nicht verfügbar. Bitte öffne die Datei in einem aktuellen Browser wie Safari, Chrome oder Firefox.';
  container.appendChild(box);
}

function previewSnapshotText(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (_) {
    return { ok: false, error: 'Ungültige JSON-Datei (Syntaxfehler beim Lesen).' };
  }
  const res = validateAndNormalizeSnapshot(parsed);
  if (!res.ok) return res;
  let aps = 0;
  for (const p of res.snapshot.projects) for (const ph of p.phases) aps += ph.aps.length;
  return { ok: true, snapshot: res.snapshot, projects: res.snapshot.projects.length, aps, savedAt: res.snapshot.savedAt };
}

// Alles, was die 3D-Welt sichtbar beeinflusst. Bleibt sie gleich, genügt ein Datenabgleich statt Neuaufbau.
function sceneSignature(model) {
  const parts = [model.today];
  for (const p of model.projects) {
    parts.push('P', p.id, p.name, p.shortName, p.color, p.pos ? p.pos.x + ',' + p.pos.z : '');
    for (const ph of p.phases) {
      parts.push('H', ph.id, ph.name, ph.kind, ph.isComplete ? 1 : 0);
      for (const ap of ph.aps) {
        parts.push('A', ap.id, ap.name, ap.status, ap.termState, ap.isMilestone ? 1 : 0, ap.priority, ap.isBlockedEffective ? 1 : 0);
      }
    }
  }
  for (const r of model.tradeRoutes) parts.push('R', r.id, r.fromProjectId, r.toProjectId, r.fromPhaseId || '', r.toPhaseId || '', r.label);
  return parts.join('\u0001');
}

function collectUserStrings(model) {
  const set = new Set();
  const add = (v) => { if (typeof v === 'string' && v.trim()) set.add(v.trim()); };
  const addCommon = (e) => {
    add(e.name); add(e.shortName); add(e.description);
    // Vorgegebene Kategorien sind Oberflächentexte und dürfen übersetzt werden
    if (!PROJECT_CATEGORIES.includes(e.category)) add(e.category);
    for (const l of e.links || []) { add(l.label); add(l.url); }
    for (const d of e.decisions || []) add(d.text);
  };
  for (const p of model.projects) {
    addCommon(p);
    for (const ph of p.phases) {
      addCommon(ph);
      for (const ap of ph.aps) {
        addCommon(ap);
        add(ap.note); add(ap.blockedReason);
        for (const c of ap.checklist || []) add(c.text);
        for (const e of ap.statusLog || []) add(e.note);
      }
    }
  }
  for (const r of model.tradeRoutes) if (r.label !== 'Handelsroute') add(r.label);
  for (const t of model.customTemplates || []) add(t.name);
  return set;
}

async function init() {
  const container = document.getElementById('canvas-host');
  const model = new InselweltModel();
  let dirtyUnsaved = false;

  // Gespeicherten Stand aus localStorage / IndexedDB laden, falls vorhanden
  const loaded = await loadSavedState();
  if (loaded.raw) {
    try {
      const parsed = JSON.parse(loaded.raw);
      const val = validateAndNormalizeSnapshot(parsed);
      if (val.ok) model.loadSnapshot(val.snapshot);
    } catch (_) {
      // Beschädigter Speicher wird ignoriert, Ausgangsstand bleibt aktiv
    }
  }

  let layout = computeArchipelagoLayout(model);
  let ui = null;
  let scene = null;

  // Eigene Texte (Namen, Beschreibungen, Notizen …) dürfen von der Übersetzung nicht angetastet werden
  const syncUserStrings = () => setUserStrings(collectUserStrings(model));
  syncUserStrings();

  // ---------- Rückgängig / Wiederholen ----------
  const HISTORY_LIMIT = 60;
  const undoStack = [];
  const redoStack = [];
  const contentJson = () => JSON.stringify({ ...model.raw, savedAt: '' });
  let committedJson = contentJson();
  let lastMergeKey = null; // gleiche Farbpaletten-Sitzung = ein gemeinsamer Rückgängig-Schritt
  let lastSceneSig = sceneSignature(model);

  // Unveränderte Musterwelt? Dann gibt es beim Umschalten nichts zu verlieren
  // (IDs zählen nicht: fehlende werden beim Laden zufällig vergeben)
  const worldJson = (m) => JSON.stringify([m.raw.projects, m.raw.tradeRoutes], (k, v) => (k === 'id' ? undefined : v));
  const sampleModel = new InselweltModel();
  computeArchipelagoLayout(sampleModel); // vergibt dieselben Inselpositionen wie beim echten Start
  const sampleJson = worldJson(sampleModel);

  // Sicherung beim Start (eine pro Sitzung, sofern sich etwas geändert hat)
  createBackup(model.exportJsonString(), 'start', { force: true });

  const persistAndRebuild = async (focusAction, opts = {}) => {
    const nowJson = contentJson();
    if (!opts.fromHistory && nowJson !== committedJson) {
      if (!opts.mergeKey || opts.mergeKey !== lastMergeKey) {
        undoStack.push(committedJson);
        if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
      }
      redoStack.length = 0;
    }
    lastMergeKey = opts.mergeKey || null;
    layout = computeArchipelagoLayout(model);
    committedJson = contentJson(); // inklusive neu vergebener Inselpositionen, sonst entsteht später ein leerer Rückgängig-Schritt
    syncUserStrings();
    // 3D-Welt nur neu aufbauen, wenn sich etwas Sichtbares geändert hat (Notizen, Links, Aufwand … nicht)
    const sig = sceneSignature(model);
    if (scene) {
      if (sig !== lastSceneSig || opts.forceScene) scene.rebuild(model, layout);
      else scene.refreshData(model, layout);
    }
    lastSceneSig = sig;
    if (ui) ui.refreshAllFromModel();
    if (typeof focusAction === 'function') focusAction();
    else if (scene && layout.moved.length) scene.refocus(); // Inseln wurden für eine Handelsroute umgeordnet
    if (ui) ui.setHistoryState(undoStack.length > 0, redoStack.length > 0);
    const json = model.exportJsonString();
    const res = await saveStateAuto(json);
    if (res.ok) createBackup(json, 'interval');
    dirtyUnsaved = !res.ok;
    if (ui) ui.setSaveStatus(res);
  };

  // Abgelehnte Änderungen (z. B. Start nach Fälligkeit) als Hinweis zeigen statt still zu verwerfen
  const reportWarning = () => {
    if (model.lastWarning && ui) ui.showToast(model.lastWarning, true);
  };

  const applyHistory = (fromStack, toStack) => {
    if (fromStack.length === 0) return false;
    toStack.push(committedJson);
    const target = fromStack.pop();
    model.loadSnapshot(JSON.parse(target));
    persistAndRebuild(null, { fromHistory: true });
    return true;
  };

  const actions = {
    createProject: (payload) => {
      const created = model.createProject(payload);
      if (created) {
        persistAndRebuild(() => {
          if (scene) scene.focusIsland(created.id);
        });
      }
      return created;
    },
    updateProject: (id, patch, opts = {}) => {
      const updated = model.updateProject(id, patch);
      if (updated) persistAndRebuild(null, { mergeKey: opts.mergeKey });
      reportWarning();
      return updated;
    },
    deleteProject: (id) => {
      const ok = model.deleteProject(id);
      if (ok) persistAndRebuild(() => { if (scene) scene.goToWorld(); });
      return ok;
    },
    createPhase: (payload) => {
      const created = model.createPhase(payload);
      if (created) {
        persistAndRebuild(() => {
          if (scene) scene.focusPhase(created.id);
        });
      }
      return created;
    },
    updatePhase: (id, patch) => {
      const updated = model.updatePhase(id, patch);
      if (updated) persistAndRebuild();
      reportWarning();
      return updated;
    },
    deletePhase: (id) => {
      const projId = model.phaseById.get(id)?.projectId || null;
      const ok = model.deletePhase(id);
      if (ok) {
        persistAndRebuild(() => {
          if (scene && projId && model.projectById.has(projId)) scene.focusIsland(projId);
        });
      }
      return ok;
    },
    createAp: (payload) => {
      const created = model.createAp(payload);
      reportWarning();
      if (created) {
        persistAndRebuild(() => {
          if (scene) scene.focusAp(created.id);
        });
      }
      return created;
    },
    updateAp: (id, patch) => {
      const updated = model.updateAp(id, patch);
      if (updated) persistAndRebuild();
      reportWarning();
      return updated;
    },
    addChecklistItem: (apId, text) => {
      const updated = model.addChecklistItem(apId, text);
      if (updated) persistAndRebuild();
      return updated;
    },
    toggleChecklistItem: (apId, itemId) => {
      const updated = model.toggleChecklistItem(apId, itemId);
      if (updated) persistAndRebuild();
      return updated;
    },
    deleteChecklistItem: (apId, itemId) => {
      const updated = model.deleteChecklistItem(apId, itemId);
      if (updated) persistAndRebuild();
      return updated;
    },
    saveProjectAsTemplate: (projectId, customName) => {
      const tpl = model.saveProjectAsTemplate(projectId, customName);
      if (tpl) persistAndRebuild();
      return tpl;
    },
    deleteCustomTemplate: (templateId) => {
      const ok = model.deleteCustomTemplate(templateId);
      if (ok) persistAndRebuild();
      return ok;
    },
    addLink: (entityType, entityId, payload) => {
      const res = model.addLink(entityType, entityId, payload);
      if (res && res.ok) persistAndRebuild();
      return res;
    },
    removeLink: (entityType, entityId, linkId) => {
      const ok = model.removeLink(entityType, entityId, linkId);
      if (ok) persistAndRebuild();
      return ok;
    },
    addDecision: (entityType, entityId, payload) => {
      const ok = model.addDecision(entityType, entityId, payload);
      if (ok) persistAndRebuild();
      return ok;
    },
    removeDecision: (entityType, entityId, decId) => {
      const ok = model.removeDecision(entityType, entityId, decId);
      if (ok) persistAndRebuild();
      return ok;
    },
    addDependency: (apId, depApId) => {
      const updated = model.addDependency(apId, depApId);
      if (updated) persistAndRebuild();
      return updated;
    },
    removeDependency: (apId, depApId) => {
      const updated = model.removeDependency(apId, depApId);
      if (updated) persistAndRebuild();
      return updated;
    },
    exportIcs: (options = {}) => {
      const scope = options.scope || 'all';
      const targetId = options.targetId || null;
      const { icsText, count } = buildIcsCalendar(model, { scope, targetId });
      const suffix = scope === 'all' ? 'alle' : scope;
      const filename = '3d-project-planning-dates-' + suffix + '-' + todayIso() + '.ics';
      if (count > 0) downloadIcsFile(icsText, filename);
      return { ok: count > 0, count, filename, icsText, scope };
    },
    deleteAp: (id) => {
      const phId = model.apById.get(id)?.phaseId || null;
      const ok = model.deleteAp(id);
      if (ok) {
        persistAndRebuild(() => {
          if (scene && phId && model.phaseById.has(phId)) scene.focusPhase(phId);
        });
      }
      return ok;
    },
    createTradeRoute: (payload) => {
      const created = model.createTradeRoute(payload);
      if (created) {
        persistAndRebuild(() => {
          if (scene) scene.setShowTradeRoutes(true);
        });
      }
      return created;
    },
    deleteTradeRoute: (id) => {
      const ok = model.deleteTradeRoute(id);
      if (ok) persistAndRebuild();
      return ok;
    },
    saveFile: async () => {
      const filename = '3d-project-planning-state-' + todayIso() + '.json';
      const jsonText = model.exportJsonString();
      const res = await saveJsonToFile(jsonText, filename);
      if (res.ok) {
        markFileExported();
        dirtyUnsaved = false;
        if (ui) ui.setSaveStatus({ ok: true, backend: 'file', at: new Date() });
      }
      return res;
    },
    // Prüft eine Importdatei, ohne etwas zu verändern (für die Rückfrage vor dem Überschreiben)
    previewImport: (text) => previewSnapshotText(text),
    loadFileText: async (text) => {
      const check = previewSnapshotText(text);
      if (!check.ok) return check;
      // Vor dem Überschreiben immer den aktuellen Stand sichern
      createBackup(model.exportJsonString(), 'import', { force: true });
      const res = model.importJsonString(text);
      if (!res.ok) return res;
      await persistAndRebuild(() => {
        if (scene) scene.goToWorld();
      });
      return { ok: true };
    },
    resetToSeed: () => {
      createBackup(model.exportJsonString(), 'reset', { force: true });
      model.resetToSeed();
      persistAndRebuild(() => {
        if (scene) scene.goToWorld();
      });
    },
    // Willkommensfenster: Muster- oder leere Welt laden; eigene Vorlagen bleiben erhalten
    startWorld: (kind) => {
      createBackup(model.exportJsonString(), 'reset', { force: true });
      const { projects, tradeRoutes } = kind === 'empty' ? { projects: [], tradeRoutes: [] } : sampleModel.raw;
      model.loadSnapshot({ ...model.raw, projects, tradeRoutes });
      persistAndRebuild(() => { if (scene) scene.goToWorld(); });
    },
    worldKind: () => (model.projects.length === 0 ? 'empty' : worldJson(model) === sampleJson ? 'sample' : 'own'),
    markWelcomeSeen,
    listBackups: () => listBackups().map(({ json, ...meta }) => meta),
    restoreBackup: async (id) => {
      const bk = getBackup(id);
      if (!bk) return { ok: false, error: 'Sicherung nicht gefunden.' };
      const check = previewSnapshotText(bk.json);
      if (!check.ok) return check;
      createBackup(model.exportJsonString(), 'restore', { force: true });
      model.loadSnapshot(check.snapshot);
      await persistAndRebuild(() => { if (scene) scene.goToWorld(); });
      return { ok: true, at: bk.at };
    },
    undo: () => applyHistory(undoStack, redoStack),
    redo: () => applyHistory(redoStack, undoStack),
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    getLastFileExport: () => getLastFileExport(),
  };

  try {
    scene = new InselweltScene(container, model, layout, {
      onStateChange: (st) => { if (ui) ui.onStateChange(st); },
      onHoverAp: (ap, x, y) => { if (ui) ui.onHoverAp(ap, x, y); },
      onProjectLabels: (proj) => { if (ui) ui.updateLabels(proj); },
    });
  } catch (_) {
    showWebGlFallback(container);
    return;
  }

  ui = new InselweltUI(model, scene, actions);
  ui.setHistoryState(false, false);
  ui.onStateChange({ ...scene.state });
  let lastSaveInfo = { ok: loaded.backend !== 'none', backend: loaded.backend === 'none' ? 'localStorage' : loaded.backend, at: new Date() };
  const origSetSaveStatus = ui.setSaveStatus.bind(ui);
  ui.setSaveStatus = (info) => { lastSaveInfo = info; origSetSaveStatus(info); };
  ui.setSaveStatus(lastSaveInfo);

  // Sprachwechsel: Datumsformate etc. durch Neu-Rendern aktualisieren
  onLangChange(() => {
    ui.refreshAllFromModel();
    ui.switchView(ui.activeView);
    ui.onStateChange({ ...scene.state });
    origSetSaveStatus(lastSaveInfo);
  });
  initI18n();

  window.addEventListener('beforeunload', (e) => {
    if (dirtyUnsaved) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  window.__INSELWELT__ = { model, layout: () => layout, scene, ui, actions };

  // Wer schon einen gespeicherten Stand hat, kennt die App und wird nicht unterbrochen
  if (loaded.backend === 'none' && !isWelcomeSeen()) ui.openWelcomeModal();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
