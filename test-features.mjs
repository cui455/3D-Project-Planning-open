// WebKit-Tests (file://) für Rückgängig/Wiederholen, Import-Rückfrage, Sicherungen, Tastaturkürzel,
// Schutz eigener Texte vor Übersetzung, Zeichnen bei Bedarf und vollständige englische Oberfläche
import { webkit } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const htmlUrl = pathToFileURL(path.join(root, '3d-project-planning.html')).href;
const results = [];
const ok = (name, cond, detail = '') => { results.push(Boolean(cond)); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' :: ' + detail : '')); };

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('request', (req) => { if (!/^(file|data|blob):/.test(req.url())) errors.push('external: ' + req.url()); });
await page.addInitScript(() => { try { localStorage.setItem('3d-project-planning.welcomeSeen', '1'); } catch (_) {} }); // Willkommensfenster: siehe test-welcome.mjs
await page.goto(htmlUrl, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (_) {} });
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1200);

const W = (fn, arg) => page.evaluate(fn, arg);
const toast = () => W(() => document.getElementById('app-toast').textContent);

// ---------- Rückgängig / Wiederholen ----------
const apId = 'sw-wp-6';
const st0 = await W((id) => window.__INSELWELT__.model.apById.get(id).status, apId);
const undoDisabledAtStart = await W(() => document.getElementById('btn-undo').disabled);
await W((id) => window.__INSELWELT__.actions.updateAp(id, { status: 'erledigt' }), apId);
await page.waitForTimeout(100);
const undoEnabled = await W(() => !document.getElementById('btn-undo').disabled);
await page.click('body', { position: { x: 700, y: 500 } }).catch(() => {});
await page.keyboard.press('Meta+z');
await page.waitForTimeout(150);
const stUndo = await W((id) => window.__INSELWELT__.model.apById.get(id).status, apId);
await page.keyboard.press('Meta+Shift+z');
await page.waitForTimeout(150);
const stRedo = await W((id) => window.__INSELWELT__.model.apById.get(id).status, apId);
const stored = await W(() => JSON.parse(localStorage.getItem('3d-project-planning.v1')).projects.flatMap((p) => p.phases.flatMap((h) => h.aps)).find((a) => a.id === 'sw-wp-6').status);
ok('Undo/redo via ⌘Z / ⇧⌘Z restores and re-applies a change (and saves it)', undoDisabledAtStart && undoEnabled && stUndo === st0 && stRedo === 'erledigt' && stored === 'erledigt', JSON.stringify({ undoDisabledAtStart, undoEnabled, st0, stUndo, stRedo, stored }));
await page.click('#btn-hud-more'); await page.waitForTimeout(150);
await page.click('#btn-undo'); await page.waitForTimeout(150);
const stMenuUndo = await W((id) => window.__INSELWELT__.model.apById.get(id).status, apId);
await page.keyboard.press('Escape');
ok('Undo button in the ⋯ menu works', stMenuUndo === st0, stMenuUndo);

// Texteingaben behalten ihr eigenes ⌘Z
await W(() => window.__INSELWELT__.ui.setFilterOpen(true));
await page.waitForTimeout(150);
await W((id) => window.__INSELWELT__.actions.updateAp(id, { priority: 'hoch' }), apId);
await page.focus('#filter-query');
await page.keyboard.press('Meta+z');
await page.waitForTimeout(100);
const prioAfterFieldUndo = await W((id) => window.__INSELWELT__.model.apById.get(id).priority, apId);
ok('⌘Z inside a text field does not undo app changes', prioAfterFieldUndo === 'hoch', prioAfterFieldUndo);
await page.keyboard.press('Escape');
await W(() => { window.__INSELWELT__.ui.setFilterOpen(false); document.activeElement && document.activeElement.blur(); });

// ---------- Start nach Fälligkeit: Hinweis statt stiller Übernahme ----------
await W((id) => window.__INSELWELT__.actions.updateAp(id, { startDate: '2027-04-01', due: '2027-04-10' }), apId);
await W((id) => window.__INSELWELT__.actions.updateAp(id, { startDate: '2027-04-20' }), apId);
await page.waitForTimeout(100);
const afterBad = await W((id) => window.__INSELWELT__.model.apById.get(id).startDate, apId);
const badToast = await toast();
ok('Start after due: rejected and explained in a toast (EN)', afterBad === '2027-04-01' && /start date must not be after the due date/i.test(badToast), badToast);

// ---------- Kein 3D-Neuaufbau bei reinen Textänderungen ----------
const rb0 = await W(() => window.__INSELWELT__.scene.rebuildCount || 0);
await W((id) => window.__INSELWELT__.actions.updateAp(id, { description: 'Nur eine Beschreibung' }), apId);
await W((id) => window.__INSELWELT__.actions.updateAp(id, { effortHours: 3 }), apId);
const rb1 = await W(() => window.__INSELWELT__.scene.rebuildCount || 0);
await W((id) => window.__INSELWELT__.actions.updateAp(id, { status: 'offen' }), apId);
const rb2 = await W(() => window.__INSELWELT__.scene.rebuildCount || 0);
ok('3D world is rebuilt only for visible changes', rb1 === rb0 && rb2 === rb0 + 1, JSON.stringify({ rb0, rb1, rb2 }));

// ---------- Zeichnen bei Bedarf ----------
await W(() => window.__INSELWELT__.scene.goToWorld(true));
await W(() => window.__INSELWELT__.scene.setPulseOff(true));
await page.waitForTimeout(600);
const r0 = await W(() => window.__INSELWELT__.scene.renderCount);
await page.waitForTimeout(1500);
const r1 = await W(() => window.__INSELWELT__.scene.renderCount);
await W(() => window.__INSELWELT__.scene.setPulseOff(false));
await W(() => window.__INSELWELT__.ui.switchView('kanban'));
await page.waitForTimeout(300);
const r2 = await W(() => window.__INSELWELT__.scene.renderCount);
await page.waitForTimeout(1000);
const r3 = await W(() => window.__INSELWELT__.scene.renderCount);
await W(() => window.__INSELWELT__.ui.switchView('inselwelt'));
await page.waitForTimeout(400);
const r4 = await W(() => window.__INSELWELT__.scene.renderCount);
ok('Idle scene with "Pulse off" draws ≤ 3 frames in 1.5 s; hidden behind 2D views it draws none; resumes afterwards', r1 - r0 <= 3 && r3 === r2 && r4 > r3, JSON.stringify({ idle: r1 - r0, in2D: r3 - r2, resumed: r4 - r3 }));

// ---------- Tastaturkürzel ----------
await page.click('body', { position: { x: 700, y: 500 } }).catch(() => {});
await W(() => document.activeElement && document.activeElement.blur());
await page.keyboard.press('3');
const v3 = await W(() => window.__INSELWELT__.ui.activeView);
await page.keyboard.press('4');
const v4 = await W(() => window.__INSELWELT__.ui.activeView);
await page.keyboard.press('1');
const v1 = await W(() => window.__INSELWELT__.ui.activeView);
await page.keyboard.press('f');
await page.waitForTimeout(150);
const filterOpen = await W(() => window.__INSELWELT__.ui.filterOpen && document.activeElement && document.activeElement.id === 'filter-query');
await page.keyboard.type('2');
const vTyping = await W(() => window.__INSELWELT__.ui.activeView);
await W(() => { window.__INSELWELT__.ui.setFilterOpen(false); document.activeElement && document.activeElement.blur(); });
await page.keyboard.press('t');
const cockpit = await W(() => window.__INSELWELT__.ui.cockpitOpen);
await page.keyboard.press('t');
await page.keyboard.press('Shift+?');
await page.waitForTimeout(200);
const guide = await W(() => !document.getElementById('guide-backdrop').hidden);
await page.keyboard.press('Escape');
ok('Shortcuts: 1–4 views, F search (typing stays in field), T cockpit, ? guide', v3 === 'kanban' && v4 === 'zeitleiste' && v1 === 'inselwelt' && filterOpen && vTyping === 'inselwelt' && cockpit && guide, JSON.stringify({ v3, v4, v1, filterOpen, vTyping, cockpit, guide }));

// ---------- Import mit Rückfrage und Sicherung ----------
const importSnap = { app: '3d-project-planning', schemaVersion: 1, savedAt: '2026-11-01T10:00:00.000Z', projects: [{ id: 'imp-1', name: 'Importiertes Projekt', phases: [{ id: 'imp-ph', name: 'Phase A', aps: [{ id: 'imp-ap', name: 'Einziges AP', status: 'offen' }] }] }], tradeRoutes: [] };
const setFile = () => page.setInputFiles('#file-load-input', { name: 'import-test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(importSnap)) });
const projCount = () => W(() => window.__INSELWELT__.model.projects.length);
const before = await projCount();
await setFile();
await page.waitForTimeout(300);
const dlg = await W(() => ({ open: !document.getElementById('app-modal-backdrop').hidden, text: document.getElementById('app-modal').innerText }));
await page.click('#import-cancel-btn');
await page.waitForTimeout(150);
const afterCancel = await projCount();
await setFile();
await page.waitForTimeout(300);
await page.click('#import-confirm-btn');
await page.waitForTimeout(400);
const afterImport = await projCount();
const backups = await W(() => window.__INSELWELT__.actions.listBackups());
ok('Import asks first (shows file and counts); cancel keeps everything', dlg.open && /import-test\.json/.test(dlg.text) && /1 project\b/.test(dlg.text) && afterCancel === before, JSON.stringify({ open: dlg.open, before, afterCancel }));
ok('Confirmed import replaces state and leaves a "before import" backup', afterImport === 1 && backups.some((b) => b.reason === 'import' && b.projects === before), JSON.stringify({ afterImport, reasons: backups.map((b) => b.reason) }));
await page.keyboard.press('Meta+z');
await page.waitForTimeout(300);
ok('Import can be undone with ⌘Z', (await projCount()) === before);

// ---------- Sicherungen wiederherstellen ----------
await W(() => window.__INSELWELT__.actions.resetToSeed());
await page.waitForTimeout(300);
await W((id) => window.__INSELWELT__.actions.updateAp(id, { name: 'Vor dem Wiederherstellen' }), apId);
await page.click('#btn-hud-more'); await page.waitForTimeout(150);
await page.click('#btn-backups'); await page.waitForTimeout(250);
const listInfo = await W(() => ({ n: document.querySelectorAll('#backup-list .backup-item').length, text: document.getElementById('app-modal').innerText }));
const importBackupBtn = await page.$('#backup-list .backup-item:has-text("Before import") .backup-restore-btn');
if (importBackupBtn) { await importBackupBtn.click(); await page.waitForTimeout(100); await importBackupBtn.click(); }
await page.waitForTimeout(500);
const restoredName = await W((id) => { const a = window.__INSELWELT__.model.apById.get(id); return a ? a.name : null; }, apId);
ok('Backups dialog lists snapshots; two clicks restore one', listInfo.n >= 2 && Boolean(importBackupBtn) && restoredName !== 'Vor dem Wiederherstellen' && restoredName !== null, JSON.stringify({ n: listInfo.n, restoredName }));

// ---------- Eigene Texte werden nicht übersetzt ----------
const created = await W(() => {
  const A = window.__INSELWELT__.actions; const m = window.__INSELWELT__.model;
  const p = m.projects[0]; const ph = p.phases[0];
  const ap = A.createAp({ projectId: p.id, phaseId: ph.id, name: 'Offen', description: 'Legende' });
  return ap && ap.id;
});
await W(() => window.__INSELWELT__.ui.switchView('kanban'));
await page.waitForTimeout(300);
const kanbanText = await W((id) => { const c = document.querySelector('[data-ap-id="' + id + '"]'); return c ? c.innerText : null; }, created);
await W(() => window.__INSELWELT__.ui.switchView('inselwelt'));
await W((id) => window.__INSELWELT__.scene.focusAp(id, true), created);
await page.waitForTimeout(500);
const labelText = await W(() => [...document.querySelectorAll('.map-label')].map((e) => e.innerText).join(' | '));
ok('User texts stay untranslated in English UI (work package named "Offen")', kanbanText !== null && /\bOffen\b/.test(kanbanText) && /\bOffen\b/.test(labelText), JSON.stringify({ kanbanText, label: labelText.slice(0, 160) }));

// ---------- Datei-Export-Erinnerung ----------
const hint = await W(() => { const s = document.getElementById('save-status'); return { text: s.textContent, cls: s.classList.contains('is-hint') }; });
ok('Save status recommends a file export when none was made', hint.cls && /file export recommended/i.test(hint.text), JSON.stringify(hint));

// ---------- Englische Oberfläche ohne deutsche Reste ----------
const GERMAN_SCAN = () => {
  const GERMAN = /[äöüÄÖÜß]|\b(und|oder|nicht|mit|für|ohne|noch|keine?|wird|Arbeitspaket|Projekt|löschen|speichern|bearbeiten|wählen|Datum|Beschreibung|Fällig|Sicherung|Aufwand|erledigt|offen|entfernen|hinzufügen|Vorlage|Bemerkung|Entscheidung)\b/i;
  const user = new Set();
  for (const a of window.__INSELWELT__.model.allAps) { user.add(a.name); user.add(a.description); }
  const hits = new Set();
  const isUser = (t) => user.has(t) || [...user].some((u) => u && t.endsWith('…') && u.startsWith(t.slice(0, -1).trimEnd()));
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = tw.nextNode())) {
    const t = n.nodeValue.trim(); const p = n.parentElement;
    if (!t || !p || p.closest('script,style,#guide-modal,.hmm-lang,.hmm-lang-title,[data-no-translate],textarea')) continue;
    if (!p.getClientRects().length) continue;
    if (GERMAN.test(t) && !isUser(t)) hits.add(t.slice(0, 100));
  }
  for (const el of document.querySelectorAll('[title],[placeholder],[aria-label]')) {
    if (el.closest('#guide-modal,.hmm-lang')) continue;
    for (const a of ['title', 'placeholder', 'aria-label']) { const v = el.getAttribute(a); if (v && GERMAN.test(v) && !isUser(v)) hits.add(a + ': ' + v.slice(0, 100)); }
  }
  for (const o of document.querySelectorAll('option')) if (GERMAN.test(o.textContent) && !isUser(o.textContent.trim())) hits.add('option: ' + o.textContent.trim());
  return [...hits];
};
await W(() => window.__INSELWELT__.actions.resetToSeed());
await page.waitForTimeout(400);
const allHits = new Set();
const scan = async () => { for (const h of await W(GERMAN_SCAN)) allHits.add(h); };
await scan();
for (const [fn, arg] of [['focusAp', 'sw-wp-6'], ['focusPhase', 'proj-solar-watch-ph1'], ['focusIsland', 'proj-solar-watch']]) {
  await W(([f, a]) => window.__INSELWELT__.scene[f](a, true), [fn, arg]);
  await page.waitForTimeout(400);
  await scan();
  for (const id of await W(() => [...document.querySelectorAll('#detail-bar [role="tab"]')].map((t) => t.id).filter(Boolean))) {
    await page.click('#' + id).catch(() => {}); await page.waitForTimeout(120); await scan();
  }
}
await W(() => { const ui = window.__INSELWELT__.ui; ui.setFilterOpen(true); ui.setCockpitOpen(true); }); await page.waitForTimeout(200); await scan();
await W(() => { const ui = window.__INSELWELT__.ui; ui.setFilterOpen(false); ui.setCockpitOpen(false); });
for (const t of ['project', 'phase', 'ap', 'route', 'delete']) { await W((x) => window.__INSELWELT__.ui.setManageOpen(true, x), t); await page.waitForTimeout(150); await scan(); }
await W(() => window.__INSELWELT__.ui.setManageOpen(false));
for (const v of ['terminliste', 'kanban', 'zeitleiste']) { await W((x) => window.__INSELWELT__.ui.switchView(x), v); await page.waitForTimeout(250); await scan(); }
await W(() => window.__INSELWELT__.ui.switchView('inselwelt'));
await page.click('#btn-hud-more'); await page.waitForTimeout(150); await scan(); await page.keyboard.press('Escape');
await W(() => window.__INSELWELT__.ui.openBackupsModal()); await page.waitForTimeout(150); await scan(); await page.keyboard.press('Escape');
await W(() => window.__INSELWELT__.ui.openIcsModal()); await page.waitForTimeout(150); await scan(); await page.keyboard.press('Escape');
ok('English UI shows no untranslated German (all panels, views, dialogs)', allHits.size === 0, JSON.stringify([...allHits]));

ok('0 console errors/warnings, 0 page errors, 0 external requests', errors.length === 0, JSON.stringify(errors));

await page.evaluate(() => { try { localStorage.clear(); } catch (_) {} });
await browser.close();
const passed = results.filter(Boolean).length;
console.log('\nFEATURE SUMMARY: ' + passed + '/' + results.length + ' passed');
process.exit(passed === results.length ? 0 : 1);
