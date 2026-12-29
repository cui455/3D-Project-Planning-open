// WebKit-Test (file://): Willkommensfenster beim ersten Start, Sprachwahl, Muster- und leere Welt,
// Aufruf über die Anleitung und Schutz vorhandener Daten
import { webkit } from 'playwright';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const htmlUrl = pathToFileURL(path.join(process.cwd(), '3d-project-planning.html')).href;
const shotDir = process.env.WELCOME_SHOTS || ''; // optional: Ordner für Bildschirmfotos
const results = [];
const ok = (name, cond, detail = '') => { results.push(Boolean(cond)); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' :: ' + detail : '')); };

// ---------- Lizenzhinweise in der ausgelieferten Datei ----------
const plain = (s) => s.replace(/^ \*/gm, '').replace(/\s+/g, ' ').trim();
const html = plain(readFileSync('3d-project-planning.html', 'utf8'));
ok('HTML contains the app licence with disclaimer and the three.js licence', html.includes(plain(readFileSync('LICENSE', 'utf8'))) && html.includes(plain(readFileSync('node_modules/three/LICENSE', 'utf8'))));

const browser = await webkit.launch();
const errors = [];
const shots = [];
async function freshPage(w = 1280, h = 800) {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  await page.goto(htmlUrl, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__INSELWELT__);
  await page.waitForTimeout(300);
  return page;
}
const reload = async (page) => { await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__INSELWELT__); await page.waitForTimeout(300); };
const info = (page) => page.evaluate(() => {
  const m = document.getElementById('app-modal');
  const r = m.getBoundingClientRect();
  return {
    open: !document.getElementById('app-modal-backdrop').hidden, text: m.innerText,
    ids: [...m.querySelectorAll('[id^="welcome-"]')].map((e) => e.id).join(','),
    lang: [...m.querySelectorAll('.hmm-lang-btn')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.lang).join(),
    fits: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && m.scrollWidth <= m.clientWidth,
    projects: window.__INSELWELT__.model.projects.length,
    guide: !document.getElementById('guide-backdrop').hidden,
  };
});
const openViaGuide = async (page) => {
  await page.click('#btn-hud-more'); await page.click('#btn-guide'); await page.click('#btn-guide-welcome'); await page.waitForTimeout(150);
};

// ---------- Erster Start, Sprache, Musterwelt ----------
const page = await freshPage();
const a = await info(page);
ok('First start shows the welcome window in English with both start options and help', a.open && a.lang === 'en' && a.ids === 'welcome-sample,welcome-empty,welcome-guide' && /better overview/.test(a.text) && /Guide & Help/.test(a.text) && !/[äöüß]|Welt/.test(a.text), JSON.stringify(a));
await page.click('#app-modal [data-lang="de"]'); await page.waitForTimeout(200);
const b = await info(page);
ok('Language switch inside the window translates it live', b.open && b.lang === 'de' && /bessere Übersicht/.test(b.text) && /leeren Welt/.test(b.text), b.text);
await page.click('#welcome-guide'); await page.waitForTimeout(150);
const g = await info(page);
await page.keyboard.press('Escape'); await page.waitForTimeout(100);
const g2 = await info(page);
ok('Help opens above the window; Escape returns to it', g.guide && g.open && !g2.guide && g2.open);
await reload(page);
ok('Still shown after reload while nothing was chosen', (await info(page)).open);
await page.click('#welcome-sample'); await page.waitForTimeout(150);
const c = await info(page);
await reload(page);
const c2 = await info(page);
ok('Sample world: window closes, four projects stay, not shown again', !c.open && c.projects === 4 && !c2.open && c2.projects === 4);

// ---------- Aufruf über die Anleitung, leere Welt ----------
await openViaGuide(page);
const d = await info(page);
ok('Reachable through Guide & Help (guide closes)', d.open && !d.guide);
await page.click('#welcome-empty'); await page.waitForTimeout(500);
const e = await info(page);
const manage = await page.evaluate(() => !document.getElementById('manage-panel').hidden);
ok('Empty world starts at once from the untouched sample and opens Manage', !e.open && e.projects === 0 && manage);
for (const v of ['terminliste', 'kanban', 'zeitleiste', 'inselwelt']) await page.evaluate((x) => window.__INSELWELT__.ui.switchView(x), v);
await page.evaluate(() => { const u = window.__INSELWELT__.ui; u.setCockpitOpen(true); u.setFilterOpen(true); u.setFilterOpen(false); u.setCockpitOpen(false); });
await reload(page);
const e2 = await info(page);
ok('Empty world survives a reload', !e2.open && e2.projects === 0);

// ---------- Eigene Daten sind geschützt ----------
await page.evaluate(() => window.__INSELWELT__.actions.createProject({ name: 'Mein Projekt' })); await page.waitForTimeout(300);
await openViaGuide(page);
const f = await info(page);
await page.click('#welcome-empty'); await page.waitForTimeout(100);
const f1 = await info(page);
await page.click('#welcome-continue'); await page.waitForTimeout(100);
const f2 = await info(page);
ok('Own world: "continue" offered, one click replaces nothing', f.ids.startsWith('welcome-continue,') && f1.open && f1.projects === 1 && !f2.open && f2.projects === 1);
await page.evaluate(() => { const { actions, model } = window.__INSELWELT__; actions.saveProjectAsTemplate(model.projects[0].id, 'Meine Vorlage'); }); await page.waitForTimeout(200);
await openViaGuide(page);
await page.click('#welcome-sample'); await page.click('#welcome-sample'); await page.waitForTimeout(400);
const h = await info(page);
ok('Own templates survive the switch', await page.evaluate(() => window.__INSELWELT__.model.raw.customTemplates.length === 1));
const backup = await page.evaluate(() => window.__INSELWELT__.actions.listBackups()[0]);
await page.evaluate(() => window.__INSELWELT__.actions.undo()); await page.waitForTimeout(300);
const h2 = await info(page);
ok('Second click replaces it, with backup and undo', h.projects === 4 && backup.reason === 'reset' && backup.projects === 1 && h2.projects === 1, JSON.stringify(backup));

// ---------- Bestehende Nutzer ohne Merker ----------
await page.evaluate(() => localStorage.removeItem('3d-project-planning.welcomeSeen'));
await reload(page);
ok('Not shown automatically when a saved world exists', !(await info(page)).open);

// ---------- Passt in kleine Fenster ----------
for (const [w, hh] of [[1280, 800], [640, 800], [375, 667]]) {
  const p = await freshPage(w, hh);
  await p.click('#app-modal [data-lang="de"]'); await p.waitForTimeout(150);
  const i = await info(p);
  ok('Window fits ' + w + 'x' + hh, i.open && i.fits);
  shots.push([p, w]);
}
ok('0 console errors/warnings', errors.length === 0, JSON.stringify(errors));
if (shotDir) for (const [p, w] of shots) await p.screenshot({ path: path.join(shotDir, 'welcome-' + w + '.png') });

await browser.close();
const passed = results.filter(Boolean).length;
console.log('\nWELCOME SUMMARY: ' + passed + '/' + results.length + ' passed');
process.exit(passed === results.length ? 0 : 1);
