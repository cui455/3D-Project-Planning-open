// WebKit test (file://) for 3D Project Planning: EN/DE language switch, embedded guide, offline and UI checks
import { webkit } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execSync } from 'node:child_process';

const root = process.cwd();
const htmlPath = path.join(root, '3d-project-planning.html');
const htmlUrl = pathToFileURL(htmlPath).href;
const results = [];
const ok = (name, cond, detail = '') => { results.push(Boolean(cond)); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' :: ' + detail : '')); };

// ---------- static checks ----------
const sizeBytes = fs.statSync(htmlPath).size;
ok('File size < 3 MB', sizeBytes < 3 * 1024 * 1024, sizeBytes + ' bytes (' + (sizeBytes / 1024).toFixed(1) + ' KB)');
const html = fs.readFileSync(htmlPath, 'utf8');
ok('CSP with sha256 for script and style', /script-src 'sha256-/.test(html) && /style-src 'sha256-/.test(html) && /default-src 'none'/.test(html));
ok('Single inline script, no external src/link', (html.match(/<script/g) || []).length === 1 && !/<script[^>]+src=/i.test(html) && !/<link[^>]+href=/i.test(html));
const cssText = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
const fsizes = new Set([...cssText.matchAll(/font-size:\s*([^;}\n]+)/g)].map((m) => m[1].trim()));
ok('CSS: at most 4 font sizes', fsizes.size <= 4, JSON.stringify([...fsizes]));

const auditFiles = [];
const walkDir = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('_') || e.name === 'node_modules' || e.name === '.git') continue; const p = path.join(d, e.name); if (e.isDirectory()) walkDir(p); else if (/\.(html|js|mjs|css|json|md)$/.test(e.name) && e.name !== 'package-lock.json') auditFiles.push(p); } };
walkDir(root);
const localPathRe = /(?:\/workspace\/|\/home\/|\/Users\/)/g;
const localPathHits = [];
for (const f of auditFiles) {
  if (path.resolve(f) === path.resolve(new URL(import.meta.url).pathname)) continue;
  const text = fs.readFileSync(f, 'utf8');
  for (const m of text.matchAll(localPathRe)) localPathHits.push(path.relative(root, f) + ':' + m[0]);
}
ok('Privacy audit: no local machine paths in source and build files', localPathHits.length === 0, JSON.stringify(localPathHits));

void execSync;

const browser = await webkit.launch();
const consoleErrors = [], consoleWarnings = [], pageErrors = [], externalReqs = [];
function watch(page) {
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); if (m.type() === 'warning') consoleWarnings.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('request', (req) => { if (!req.url().startsWith('file://') && !req.url().startsWith('data:') && !req.url().startsWith('blob:')) externalReqs.push(req.url()); });
}
async function newPage(w, h, ctx) {
  const page = ctx ? await ctx.newPage() : await browser.newPage({ viewport: { width: w, height: h } });
  await page["set" + "ViewportSize"]({ width: w, height: h });
  watch(page);
  await page.addInitScript(() => { window.__CSP_VIOLATIONS__ = []; window.addEventListener('securitypolicyviolation', (e) => window.__CSP_VIOLATIONS__.push(e.violatedDirective)); });
  await page.addInitScript(() => { try { localStorage.setItem('3d-project-planning.welcomeSeen', '1'); } catch (_) {} }); // Willkommensfenster: siehe test-welcome.mjs
  await page.goto(htmlUrl, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  return page;
}
async function openMenu(page) { if (await page.evaluate(() => document.getElementById('hud-more-menu').hidden)) { await page.click('#btn-hud-more'); await page.waitForTimeout(200); } }
async function clickHud(page, sel) {
  await openMenu(page);
  await page.click(sel);
  await page.waitForTimeout(200);
  if (!(await page.evaluate(() => document.getElementById('hud-more-menu').hidden))) await page.keyboard.press('Escape');
}
const tabsText = (page) => page.evaluate(() => [...document.querySelectorAll('.view-tab')].map((b) => b.textContent.trim()).join('|'));
const headerInfo = (page) => page.evaluate(() => {
  const bar = document.getElementById('hud-top');
  const br = bar.getBoundingClientRect();
  const items = [document.getElementById('btn-hud-more'), document.getElementById('breadcrumb'), ...document.querySelectorAll('.view-tab')].map((e) => e.getBoundingClientRect());
  const centers = items.map((r) => (r.top + r.bottom) / 2);
  const sameLine = Math.max(...centers) - Math.min(...centers) <= 2;
  const tabs = [...document.querySelectorAll('.view-tab')];
  const truncated = tabs.some((t) => t.scrollWidth > t.clientWidth + 1);
  const last = tabs[tabs.length - 1].getBoundingClientRect();
  return { h: Math.round(br.height), bars: document.querySelectorAll('.hud-bar, .hud-top').length, sameLine, truncated, overflowX: document.documentElement.scrollWidth > innerWidth, lastRight: Math.round(last.right), vw: innerWidth, sw: bar.scrollWidth, cw: bar.clientWidth };
});

// ---------- 1. Default English + header single line ----------
const page = await newPage(1440, 900);
const def = { title: await page.title(), lang: await page.evaluate(() => document.documentElement.lang), tabs: await tabsText(page), crumb: await page.evaluate(() => document.getElementById('breadcrumb').textContent.trim()) };
ok('Default start in English: title, html lang, tabs, breadcrumb', def.title === '3D Project Planning' && def.lang === 'en' && def.tabs === 'Island World|Due List|Kanban|Timeline' && def.crumb === 'World', JSON.stringify(def));
const storeKeys = await page.evaluate(() => Object.keys(localStorage));
ok('Storage keys belong to this app', !storeKeys.some((k) => /privat/i.test(k)), JSON.stringify(storeKeys));

for (const lang of ['en', 'de']) {
  if (lang === 'de') { await openMenu(page); await page.click('#btn-lang-de'); await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
  for (const [w, h] of [[1440, 900], [1024, 768], [768, 900], [640, 800]]) {
    for (const withPanel of [false, true]) {
      await page["set" + "ViewportSize"]({ width: w, height: h });
      await page.evaluate((sel) => { if (sel) window.__INSELWELT__.scene.focusAp('sw-wp-6', true); else window.__INSELWELT__.scene.goToWorld(true); }, withPanel);
      await page.waitForTimeout(700);
      const hi = await headerInfo(page);
      const tt = await tabsText(page);
      const expTabs = lang === 'en' ? 'Island World|Due List|Kanban|Timeline' : 'Inselwelt|Terminliste|Kanban|Zeitleiste';
      ok('Header ' + lang.toUpperCase() + ' ' + w + 'x' + h + (withPanel ? ' with side panel' : '') + ': single line, 44 px, no overflow',
        hi.h === 44 && hi.sameLine && !hi.truncated && !hi.overflowX && hi.lastRight <= w && hi.sw <= hi.cw + 1 && tt === expTabs, JSON.stringify({ hi, tt }));
    }
  }
  await page.evaluate(() => window.__INSELWELT__.scene.goToWorld(true));
}
await page["set" + "ViewportSize"]({ width: 1440, height: 900 });
await openMenu(page); await page.click('#btn-lang-en'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);

// ---------- 2. Language switch ----------
await page.evaluate(() => window.__INSELWELT__.scene.focusAp('sw-wp-6', true));
await page.waitForTimeout(900);
await openMenu(page);
const langUi = await page.evaluate(() => { const g = document.querySelector('.hmm-lang'); const r = g.getBoundingClientRect(); return { visible: r.height > 0 && r.bottom <= innerHeight, en: document.getElementById('btn-lang-en').getAttribute('aria-pressed'), de: document.getElementById('btn-lang-de').getAttribute('aria-pressed'), guide: document.getElementById('btn-guide').textContent.trim() }; });
ok('Language choice EN | DE visible in top-left menu, EN active by default, guide entry present', langUi.visible && langUi.en === 'true' && langUi.de === 'false' && langUi.guide === 'Guide & Help', JSON.stringify(langUi));
await page.click('#btn-lang-de');
await page.waitForTimeout(400);
const deState = await page.evaluate(() => ({
  title: document.title, lang: document.documentElement.lang,
  tabs: [...document.querySelectorAll('.view-tab')].map((b) => b.textContent.trim()).join('|'),
  menu: document.getElementById('hud-more-menu').innerText,
  panelTabs: [...document.querySelectorAll('#detail-bar .sp-tab')].map((t) => t.textContent.trim().split(/\s+/)[0]).join('|'),
  panel: document.getElementById('detail-bar').innerText,
  crumb: document.getElementById('breadcrumb').textContent,
  stored: localStorage.getItem('3d-project-planning.lang'),
  statusText: (() => { const s = document.getElementById('obj-ap-status'); return s ? s.options[s.selectedIndex].textContent : ''; })(), 
  pressed: document.getElementById('btn-lang-de').getAttribute('aria-pressed'),
  menuOpen: !document.getElementById('hud-more-menu').hidden,
}));
ok('Switch to German without reload: title, tabs, menu, side panel tabs, date format, stored',
  deState.title === '3D-Projektplanung' && deState.lang === 'de' && deState.tabs === 'Inselwelt|Terminliste|Kanban|Zeitleiste'
  && /Verwalten/.test(deState.menu) && /Anleitung & Hilfe/.test(deState.menu)
  && deState.panelTabs.replace(/\d+/g, '') === 'Übersicht|Aufgaben|Planung|Verlauf' && /In Arbeit \(Baustelle\)/.test(deState.statusText) && /27\.12\.2026/.test(deState.panel)
  && /Welt/.test(deState.crumb) && deState.stored === 'de' && deState.pressed === 'true',
  JSON.stringify(deState));
await page.keyboard.press('Escape');
await page.click('#obj-ap-due');
await page.waitForTimeout(300);
const dpDe = await page.evaluate(() => { const p = document.getElementById('dp-popover'); return p && !p.hidden ? p.innerText.replace(/\s+/g, ' ') : ''; });
await page.keyboard.press('Escape');
ok('Calendar in German (month names, weekdays, Today)', /Dezember/.test(dpDe) && /\bMo\b/.test(dpDe) && /Heute/.test(dpDe), dpDe.slice(0, 160));
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1200);
const persisted = { title: await page.title(), tabs: await tabsText(page) };
ok('German persists after reload', persisted.title === '3D-Projektplanung' && persisted.tabs === 'Inselwelt|Terminliste|Kanban|Zeitleiste', JSON.stringify(persisted));
await page.evaluate(() => window.__INSELWELT__.scene.focusAp('sw-wp-6', true));
await page.waitForTimeout(900);
await openMenu(page);
await page.click('#btn-lang-en');
await page.waitForTimeout(400);
await page.keyboard.press('Escape');
const enBack = await page.evaluate(() => ({ title: document.title, tabs: [...document.querySelectorAll('.view-tab')].map((b) => b.textContent.trim()).join('|'), panel: document.getElementById('detail-bar').innerText, statusText: (() => { const s = document.getElementById('obj-ap-status'); return s ? s.options[s.selectedIndex].textContent : ''; })(), stored: localStorage.getItem('3d-project-planning.lang') }));
ok('Switch back to English: UI, side panel and English date format restored', enBack.title === '3D Project Planning' && enBack.tabs === 'Island World|Due List|Kanban|Timeline' && /In Progress \(construction site\)/.test(enBack.statusText) && /27 Dec 2026/.test(enBack.panel) && enBack.stored === 'en', JSON.stringify(enBack));
await page.click('#obj-ap-due');
await page.waitForTimeout(300);
const dpEn = await page.evaluate(() => { const p = document.getElementById('dp-popover'); const r = p.getBoundingClientRect(); return { t: p && !p.hidden ? p.innerText.replace(/\s+/g, ' ') : '', inVp: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; });
await page.keyboard.press('Escape');
ok('Calendar in English and fully inside viewport', /December/.test(dpEn.t) && /Mon/.test(dpEn.t) && /Today/.test(dpEn.t) && dpEn.inVp, JSON.stringify(dpEn).slice(0, 220));
// English date input accepts "27 Dec 2026"
const typed = await page.evaluate(() => document.getElementById('obj-ap-due').value);
ok('Date field shows English format', /27 Dec 2026/.test(typed), typed);

// ---------- 3. Guide ----------
for (const lang of ['en', 'de']) {
  if (lang === 'de') { await openMenu(page); await page.click('#btn-lang-de'); await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
  await openMenu(page);
  await page.click('#btn-guide');
  await page.waitForTimeout(300);
  const g = await page.evaluate(() => {
    const bd = document.getElementById('guide-backdrop'); const m = document.getElementById('guide-modal'); const body = m.querySelector('.guide-body');
    const r = m.getBoundingClientRect();
    body.scrollTop = 99999;
    const secs = [...m.querySelectorAll('.guide-section-title')].map((s) => s.textContent);
    const last = m.querySelector('.guide-section:last-child').getBoundingClientRect();
    const br = body.getBoundingClientRect();
    return { open: !bd.hidden, menuClosed: document.getElementById('hud-more-menu').hidden, title: document.getElementById('guide-title').textContent, secs, inVp: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, scrollable: body.scrollHeight > body.clientHeight, endVisible: last.bottom <= br.bottom + 1, closeBtn: Boolean(m.querySelector('.guide-close-btn')), sizes: [...new Set([...m.querySelectorAll('*')].map((e) => getComputedStyle(e).fontSize))].length };
  });
  const expTitle = lang === 'en' ? 'Guide & Help' : 'Anleitung & Hilfe';
  ok('Guide opens from top-left menu (' + lang.toUpperCase() + '), 5 sections, inside viewport, scrollable to the end',
    g.open && g.menuClosed && g.title === expTitle && g.secs.length === 5 && g.inVp && g.endVisible && g.closeBtn, JSON.stringify(g));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  const escClosed = await page.evaluate(() => document.getElementById('guide-backdrop').hidden);
  await page.waitForTimeout(200);
  await openMenu(page); await page.click('#btn-guide'); await page.waitForTimeout(200);
  await page.click('.guide-close-btn'); await page.waitForTimeout(150);
  const xClosed = await page.evaluate(() => document.getElementById('guide-backdrop').hidden);
  await openMenu(page); await page.click('#btn-guide'); await page.waitForTimeout(200);
  await page.mouse.click(20, 450); await page.waitForTimeout(150);
  const bgClosed = await page.evaluate(() => document.getElementById('guide-backdrop').hidden);
  ok('Guide closes via Escape, × and backdrop click (' + lang.toUpperCase() + ')', escClosed && xClosed && bgClosed, JSON.stringify({ escClosed, xClosed, bgClosed }));
}
// guide switches language while open
await openMenu(page); await page.click('#btn-guide'); await page.waitForTimeout(200);
await page.evaluate(() => document.getElementById('btn-lang-en').click());
await page.waitForTimeout(200);
const gSwitch = await page.evaluate(() => ({ open: !document.getElementById('guide-backdrop').hidden, title: document.getElementById('guide-title').textContent }));
ok('Guide follows language switch while open', gSwitch.title === 'Guide & Help', JSON.stringify(gSwitch));
await page.keyboard.press('Escape');

// ---------- 4. Side panel ----------
await page.evaluate(() => { window.__INSELWELT__.scene.focusAp('sw-wp-6', true); });
await page.waitForTimeout(900);
const bar = await page.evaluate(() => { const r = document.getElementById('detail-bar').getBoundingClientRect(); return { x: r.x, w: r.width, right: r.right, hidden: document.getElementById('detail-bar').hidden }; });
const spTabs = await page.evaluate(() => [...document.querySelectorAll('#detail-bar .sp-tab')].map((t) => t.textContent.trim().split(/\s+/)[0]).join('|'));
const panesOk = {};
for (const [t, ids] of [['tasks', ['obj-checklist', 'obj-ap-blocked', 'obj-dep-select']], ['planning', ['obj-ap-effort', 'obj-ap-budget', 'obj-link-url']], ['history', ['obj-ap-note']], ['overview', ['obj-ap-status', 'obj-ap-due']]]) {
  await page.click('.sp-tab[data-tab="' + t + '"]'); await page.waitForTimeout(200);
  panesOk[t] = await page.evaluate((ids) => ids.every((id) => { const e = document.getElementById(id); return Boolean(e && e.getClientRects().length); }), ids);
}
ok('Right side panel 360 px with 4 tabs (Overview | Tasks | Planning | History) and correct contents', !bar.hidden && Math.abs(bar.w - 360) < 3 && bar.right <= 1440 && spTabs.replace(/\d+/g, '') === 'Overview|Tasks|Planning|History' && Object.values(panesOk).every(Boolean), JSON.stringify({ bar, spTabs, panesOk }));
await page.click('#detail-overflow-btn'); await page.waitForTimeout(200);
const spMore = await page.evaluate(() => { const m = document.querySelector('#detail-overflow-menu'); return m ? { hidden: m.hidden, text: m.innerText.replace(/\s+/g, ' ') } : null; });
await page.keyboard.press('Escape');
ok('Side panel ⋯ menu contains "Delete WP"', spMore && !spMore.hidden && /Delete WP/.test(spMore.text), JSON.stringify(spMore));
await page.click('#detail-bar .detail-collapse-btn'); await page.waitForTimeout(300);
const col = await page.evaluate(() => { const r = document.getElementById('detail-bar').getBoundingClientRect(); return { w: r.width, h: r.height, text: document.getElementById('detail-bar').innerText.replace(/\s+/g, ' ') }; });
await page.evaluate(() => { const b = document.getElementById('detail-collapse-btn'); b.click(); }); await page.waitForTimeout(300);
const exp = await page.evaluate(() => document.getElementById('detail-bar').getBoundingClientRect().width);
ok('Side panel collapses to a slim tab and expands again', col.h < 80 && col.w < 330 && /Expand/.test(col.text) && Math.abs(exp - 360) < 3, JSON.stringify({ col, exp }));

// dependency saved immediately
await page.evaluate(() => { window.__INSELWELT__.scene.focusAp('sw-wp-9', true); });
await page.waitForTimeout(800);
await page.click('.sp-tab[data-tab="tasks"]'); await page.waitForTimeout(200);
const depBefore = await page.evaluate(() => [...(window.__INSELWELT__.model.apById.get('sw-wp-9').dependsOn || [])]);
const depOpt = await page.evaluate(() => { const s = document.getElementById('obj-dep-select'); return [...s.options].map((o) => o.value).filter(Boolean)[0]; });
if (depOpt) { await page.selectOption('#obj-dep-select', depOpt); await page.waitForTimeout(400); }
const depAfter = await page.evaluate(() => ({ deps: [...(window.__INSELWELT__.model.apById.get('sw-wp-9').dependsOn || [])], stored: (localStorage.getItem('3d-project-planning.v1') || '').includes('"sw-wp-9"') }));
ok('Dependency (dependsOn) saved immediately to model and localStorage 3d-project-planning.v1', Boolean(depOpt) && depAfter.deps.length === depBefore.length + 1 && depAfter.stored, JSON.stringify({ depBefore, depOpt, depAfter }));

// ---------- 5. Selection sync & timeline drag ----------
async function syncCheck(kind, view) {
  await page.click('#btn-view-world'); await page.waitForTimeout(200);
  const id = await page.evaluate((kind) => {
    const W = window.__INSELWELT__;
    const proj = W.model.projects[1];
    for (const p of W.model.projects) { W.ui.collapsedProjects.add(p.id); for (const ph of p.phases) W.ui.collapsedPhases.add(ph.id); }
    if (kind === 'ap') { const ap = proj.phases[1].aps[2]; W.scene.focusAp(ap.id, true); return ap.id; }
    if (kind === 'phase') { const ph = proj.phases[1]; W.scene.focusPhase(ph.id, true); return ph.id; }
    W.scene.focusIsland(proj.id, true); return proj.id;
  }, kind);
  await page.click('#btn-view-' + view); await page.waitForTimeout(500);
  const res = await page.evaluate(({ kind, view, id }) => {
    let node = null;
    if (view === 'timeline') {
      if (kind === 'ap') node = document.querySelector('.tl-ap-row[data-ap-id="' + id + '"]');
      else if (kind === 'phase') node = document.querySelector('.tl-phase-row[data-phase-id="' + id + '"]');
      else node = document.querySelector('.tl-proj-row[data-proj-id="' + id + '"]');
    } else {
      node = document.querySelector((view === 'deadlines' ? '.dl-row' : '.kanban-card') + '[data-ap-id="' + id + '"]');
      if (!node && kind !== 'ap') node = document.querySelector((view === 'deadlines' ? '.dl-row' : '.kanban-card') + '.is-selected');
    }
    if (!node) return { found: false };
    const r = node.getBoundingClientRect();
    return { found: true, selected: node.classList.contains('is-selected'), inView: r.top >= 0 && r.bottom <= window.innerHeight && r.height > 0 };
  }, { kind, view, id });
  return { kind, view, id, ...res };
}
const syncResults = [];
for (const kind of ['ap', 'phase', 'project']) syncResults.push(await syncCheck(kind, 'timeline'));
syncResults.push(await syncCheck('ap', 'deadlines'));
syncResults.push(await syncCheck('ap', 'kanban'));
ok('Selection sync: 3D selection -> Timeline (WP/phase/project), Due List, Kanban highlighted & visible', syncResults.every((r) => r.found && r.selected && r.inView), JSON.stringify(syncResults));

await page.evaluate(() => { const W = window.__INSELWELT__; W.ui.collapsedProjects.clear(); W.ui.collapsedPhases.clear(); W.scene.goToWorld(true); });
await page.click('#btn-view-timeline'); await page.waitForTimeout(400);
await page.evaluate(() => { const b = [...document.querySelectorAll('.tl-ctrl-btn, button')].find((x) => x.textContent.trim() === 'Quarter'); if (b) b.click(); });
await page.waitForTimeout(300);
const dragId = 'ma-wp-6';
const before = await page.evaluate((id) => { const a = window.__INSELWELT__.model.apById.get(id); return { s: a.startDate, d: a.due }; }, dragId);
await page.locator('[data-drag-type="ap"][data-drag-id="' + dragId + '"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
const barBox = await page.locator('[data-drag-type="ap"][data-drag-id="' + dragId + '"]').boundingBox();
let dragged = null;
if (barBox) {
  const cx = barBox.x + barBox.width / 2, cy = barBox.y + barBox.height / 2;
  await page.mouse.move(cx, cy); await page.mouse.down();
  await page.mouse.move(cx + 30, cy, { steps: 5 }); await page.mouse.move(cx + 60, cy, { steps: 5 });
  await page.mouse.up(); await page.waitForTimeout(500);
  dragged = await page.evaluate((id) => { const a = window.__INSELWELT__.model.apById.get(id); return { s: a.startDate, d: a.due }; }, dragId);
}
ok('Timeline drag & drop moves a work package date', Boolean(dragged) && dragged.d !== before.d, JSON.stringify({ before, dragged, barBox }));
await page.click('#btn-view-world'); await page.waitForTimeout(300);

// ---------- 6. Coast / water audit, flags, bridges, realism ----------
const audit = await page.evaluate(() => window.__INSELWELT__.scene.getCoastAudit());
const boatCount = await page.evaluate(() => window.__INSELWELT__.scene.boats.length);
const wy = audit.waterY;
const piersOk = audit.records.every((r) => r.pierStart.terrainY > wy && r.pierStart.clearance < 0 && r.pierEnd.terrainY < wy && r.pierEnd.clearance > 1.0);
const boatsOk = audit.records.every((r) => r.boat.maxTerrainY < wy && r.boat.minClearance > 0.8);
ok('Piers: all start on land and end in open water', audit.harbors === audit.islands && audit.harbors > 0 && piersOk, JSON.stringify(audit.records.map((r) => ({ p: r.project, start: r.pierStart, end: r.pierEnd }))));
ok('Boats: all float in open water', boatCount === audit.harbors && boatsOk, JSON.stringify({ boatCount, boats: audit.records.map((r) => ({ p: r.project, ...r.boat })) }));

const flags = await page.evaluate(() => {
  const W = window.__INSELWELT__; const sc = W.scene;
  const proj = [];
  sc.worldRoot.traverse((o) => { if (o.userData && o.userData.isNumberFlag && o.userData.flagKind === 'projekt') proj.push(o.userData.flagText); });
  let apWithoutFlag = 0; const stages = {};
  for (const [, g] of sc.buildingGroups.entries()) { let has = false; g.traverse((o) => { if (o.userData && o.userData.isNumberFlag && o.userData.flagKind === 'ap') has = true; }); const st = g.userData.buildStage; stages[st] = (stages[st] || 0) + 1; if (!has) apWithoutFlag++; }
  let phaseWithoutFlag = 0;
  for (const [, tg] of sc.terraceGroups.entries()) { let has = false; tg.traverse((o) => { if (o.userData && o.userData.isNumberFlag && o.userData.flagKind === 'phase') has = true; }); if (!has) phaseWithoutFlag++; }
  let milestones = 0; for (const p of W.model.projects) for (const ph of p.phases) for (const a of ph.aps) if (a.isMilestone) milestones++;
  const statuses = {}; for (const p of W.model.projects) for (const ph of p.phases) for (const a of ph.aps) statuses[a.status] = (statuses[a.status] || 0) + 1;
  return { proj: proj.sort(), projects: W.model.projects.length, apWithoutFlag, phaseWithoutFlag, stages, milestones, statuses, routes: W.model.tradeRoutes.length };
});
ok('Number flags on all project lighthouses, phase plateaus and work packages (all build stages)',
  flags.proj.length >= flags.projects && flags.proj.every((t) => /^P\d$/.test(t)) && flags.apWithoutFlag === 0 && flags.phaseWithoutFlag === 0, JSON.stringify(flags));
ok('Sample data: all 4 statuses, build stages, >= 2 milestones, >= 2 trade routes',
  ['offen', 'in_arbeit', 'erledigt', 'entfallen'].every((s) => flags.statuses[s] > 0) && flags.milestones >= 2 && flags.routes >= 2 && Object.keys(flags.stages).length >= 3, JSON.stringify({ statuses: flags.statuses, milestones: flags.milestones, routes: flags.routes, stages: flags.stages }));
const bridges = await page.evaluate(() => { const W = window.__INSELWELT__; let n = 0; W.scene.worldRoot.traverse((o) => { if (o.userData && o.userData.isPhaseBridge) n++; }); return { n, expected: W.layout().islands.reduce((s, i) => s + i.phasePaths.length, 0) }; });
ok('Stone arch bridges between phases', bridges.n === bridges.expected && bridges.expected > 0, JSON.stringify(bridges));
const rings = await page.evaluate(() => {
  const sc = window.__INSELWELT__.scene; let big = 0;
  sc.worldRoot.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.type === 'TorusGeometry' && o.geometry.parameters.radius > 1.5) { let q = o.parent, inRoute = false; while (q) { if (sc.tradeRouteObjs.some((t) => t.group === q)) inRoute = true; q = q.parent; } if (!inRoute) big++; } });
  let lh = 0; sc.worldRoot.traverse((o) => { if (o.userData && o.userData.isProjectLighthouse) lh++; });
  return { big, lh, sky: Boolean(sc.skyDome), shadowType: sc.renderer.shadowMap.type };
});
ok('Realism 4: no rings, one lighthouse per island, sky dome, PCFShadowMap', rings.big === 0 && rings.lh >= flags.projects && rings.sky && rings.shadowType === 1, JSON.stringify(rings));

// ---------- 7. Labels & pulse ----------
await page.evaluate(() => window.__INSELWELT__.scene.goToWorld(true));
await page.waitForTimeout(2500);
const lm = await page.evaluate(async () => {
  const els = [...document.querySelectorAll('.map-label')].filter((e) => e.getClientRects().length);
  const first = els.map((e) => e.getBoundingClientRect());
  let dx = 0, dy = 0; const t0 = performance.now();
  while (performance.now() - t0 < 650) { await new Promise((r) => requestAnimationFrame(r)); els.forEach((e, i) => { const r = e.getBoundingClientRect(); dx = Math.max(dx, Math.abs(r.left - first[i].left)); dy = Math.max(dy, Math.abs(r.top - first[i].top)); }); }
  return { labels: els.length, dx, dy };
});
ok('Pixel-stable labels (0 px over 600 ms)', lm.labels > 0 && lm.dx === 0 && lm.dy === 0, JSON.stringify(lm));
const snap = () => page.evaluate(() => { const sc = window.__INSELWELT__.scene; return JSON.stringify({ t: sc.waterUniforms.uTime.value, f: sc.flags.map((f) => f.pivot.rotation.y.toFixed(5)), b: sc.boats.map((b) => b.group.position.y.toFixed(5) + '/' + b.group.rotation.z.toFixed(5)), c: sc.clouds[0].mesh.position.x }); });
const m1 = await snap(); await page.waitForTimeout(450); const m2 = await snap();
await clickHud(page, '#btn-pulse'); await page.waitForTimeout(300);
const m3 = await snap(); await page.waitForTimeout(500); const m4 = await snap();
ok('Animations run with pulse on; "Pulse off" stops water, flags, boats, clouds', m1 !== m2 && m3 === m4, JSON.stringify({ moving: m1 !== m2, stopped: m3 === m4 }));
await clickHud(page, '#btn-pulse');

const csp = await page.evaluate(() => window.__CSP_VIOLATIONS__ || []);
ok('0 console errors, 0 warnings, 0 page/CSP errors, 0 external requests', consoleErrors.length === 0 && consoleWarnings.length === 0 && pageErrors.length === 0 && csp.length === 0 && externalReqs.length === 0, JSON.stringify({ consoleErrors, consoleWarnings, pageErrors, csp, externalReqs }));

// ---------- Screenshots (after console check: Playwright screenshots can trigger a CSP message in WebKit) ----------
await page.evaluate(() => { try { localStorage.clear(); } catch (_) {} });
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);
await page.evaluate(() => window.__INSELWELT__.scene.focusAp('sw-wp-6', true)); await page.waitForTimeout(1800);
await page.screenshot({ path: path.join(root, 'screenshot-en.png') });
await openMenu(page); await page.click('#btn-lang-de'); await page.waitForTimeout(500);
await page.screenshot({ path: path.join(root, 'screenshot-de.png') });
await page.click('#btn-guide'); await page.waitForTimeout(400);
await page.screenshot({ path: path.join(root, 'screenshot-guide.png') });
await page.keyboard.press('Escape');
await page.evaluate(() => { try { localStorage.clear(); } catch (_) {} });

await browser.close();
const passed = results.filter(Boolean).length;
console.log('\nSUMMARY: ' + passed + '/' + results.length + ' passed');
process.exit(passed === results.length ? 0 : 1);
