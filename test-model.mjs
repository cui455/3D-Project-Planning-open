// Logiktests für Datenmodell und Datumsregeln (ohne Browser, schnell)
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');

// data.js importiert sample-data.json – daher als ESM-Bündel in einen Temp-Ordner bauen
const out = await esbuild.build({
  stdin: { contents: "export * from './data.js'; export * from './dates.js'; export * from './route-layout.js'; export * from './layout.js';", resolveDir: path.join(root, 'src'), loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'warning',
});
const dir = mkdtempSync(path.join(tmpdir(), '3dpp-model-'));
const file = path.join(dir, 'bundle.mjs');
writeFileSync(file, out.outputFiles[0].text);
const M = await import(pathToFileURL(file).href);
rmSync(dir, { recursive: true, force: true });

const results = [];
const ok = (name, cond, detail = '') => { results.push(Boolean(cond)); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' :: ' + detail : '')); };

// 1. Datumsprüfung
ok('isValidDate rejects impossible days', !M.isValidDate('2026-02-31') && !M.isValidDate('2026-04-31') && !M.isValidDate('2026-13-01') && !M.isValidDate('2026-00-10') && !M.isValidDate('2026-01-00'));
ok('isValidDate accepts real days incl. leap day', M.isValidDate('2028-02-29') && M.isValidDate('2026-12-31') && !M.isValidDate('2027-02-29'));
const imp = M.validateAndNormalizeSnapshot({ projects: [{ id: 'p', name: 'P', phases: [{ id: 'h', name: 'H', aps: [{ id: 'a', name: 'A', due: '2026-02-31', startDate: '2026-02-30' }] }] }] });
ok('Import drops impossible dates', imp.ok && imp.snapshot.projects[0].phases[0].aps[0].due === null && imp.snapshot.projects[0].phases[0].aps[0].startDate === null);

// 2./3. Start nach Fälligkeit wird abgelehnt und gemeldet
const model = new M.InselweltModel();
const ap = model.allAps.find((a) => a.dependsOn.length === 0 && a.status !== 'entfallen');
model.updateAp(ap.id, { startDate: '2027-03-01', due: '2027-03-10' });
let cur = model.apById.get(ap.id);
ok('Valid start/due pair is applied', cur.startDate === '2027-03-01' && cur.due === '2027-03-10' && model.lastWarning === null);
model.updateAp(ap.id, { startDate: '2027-03-20' });
cur = model.apById.get(ap.id);
ok('WP: start after due is rejected with warning', cur.startDate === '2027-03-01' && model.lastWarning === M.WARN_START_AFTER_DUE, String(model.lastWarning));
model.updateAp(ap.id, { due: '2027-02-01' });
cur = model.apById.get(ap.id);
ok('WP: due before start is rejected with warning', cur.due === '2027-03-10' && model.lastWarning === M.WARN_START_AFTER_DUE);
model.updateAp(ap.id, { description: 'nur Text' });
ok('Unrelated change clears the warning', model.lastWarning === null);

const ph = model.projects[0].phases[0];
model.updatePhase(ph.id, { startDate: '2027-05-01', due: '2027-05-31' });
model.updatePhase(ph.id, { startDate: '2027-06-15' });
ok('Phase: start after due is rejected with warning', model.phaseById.get(ph.id).startDate === '2027-05-01' && model.lastWarning === M.WARN_START_AFTER_DUE);
const pr = model.projects[0];
model.updateProject(pr.id, { startDate: '2027-01-01', due: '2027-12-31' });
model.updateProject(pr.id, { due: '2026-06-01' });
ok('Project: due before start is rejected with warning', model.projectById.get(pr.id).due === '2027-12-31' && model.lastWarning === M.WARN_START_AFTER_DUE);

// Vorgänger-Grenze meldet statt still zu verwerfen
const phase = model.projects[0].phases[0];
const a1 = model.createAp({ projectId: pr.id, phaseId: phase.id, name: 'Vorgänger', due: '2027-08-10' });
const a2 = model.createAp({ projectId: pr.id, phaseId: phase.id, name: 'Nachfolger', dependsOn: [a1.id] });
model.updateAp(a2.id, { due: '2027-08-01' });
ok('Predecessor limit: rejected with readable warning', model.apById.get(a2.id).due === null && /Vorgänger-Termin \(Vorgänger, 10\.08\.2027\)/.test(model.lastWarning || ''), String(model.lastWarning));

// 5. Aufwand & Budget bei Neuanlage
const a3 = model.createAp({ projectId: pr.id, phaseId: phase.id, name: 'Mit Zahlen', effortHours: 2.5, budgetEur: 1500 });
ok('createAp keeps effort and budget', a3.effortHours === 2.5 && a3.budgetEur === 1500 && model.raw.projects[0].phases[0].aps.some((x) => x.id === a3.id && x.effortHours === 2.5 && x.budgetEur === 1500));
const a4 = model.createAp({ projectId: pr.id, phaseId: phase.id, name: 'Falsch', startDate: '2027-09-10', due: '2027-09-01' });
ok('createAp rejects start after due', a4 === null && model.lastWarning === M.WARN_START_AFTER_DUE);

// 6. Handelsrouten: Zufallswelten werden frei geräumt, ohne Überlappung; Unbeteiligtes bleibt stehen
{
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let triggered = 0, left = 0, overlaps = 0, maxMs = 0, maxSpan = 0, unstable = 0;
  for (let k = 0; k < 60; k++) {
    const n = 3 + Math.floor(rnd() * 8), nodes = [];
    for (let i = 0; i < n; i++) {
      const radius = 10.5 + rnd() * 6, islet = rnd() < 0.3, outerRadius = radius + (islet ? 5.5 : 1.5);
      nodes.push({ id: 'p' + i, radius, outerRadius, islets: islet ? [{ x: Math.cos(2.7) * (radius + 6), z: Math.sin(2.7) * (radius + 6), r: 4.4 }] : [], ...M.findOrganicIslandPos(nodes, outerRadius, 'k' + k + i) });
    }
    const routes = [], seen = new Set();
    for (let i = 0; i < n; i++) { const a = Math.floor(rnd() * n), b = Math.floor(rnd() * n), key = Math.min(a, b) + '-' + Math.max(a, b); if (a !== b && !seen.has(key)) { seen.add(key); routes.push({ a, b }); } }
    if (!M.blockedRoutes(nodes, routes).length) { if (M.resolveRoutes(nodes, routes).length) unstable++; continue; }
    triggered++;
    const t = performance.now();
    M.resolveRoutes(nodes, routes);
    maxMs = Math.max(maxMs, performance.now() - t);
    left += M.blockedRoutes(nodes, routes).length;
    if (M.resolveRoutes(nodes, routes).length) unstable++;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z); maxSpan = Math.max(maxSpan, d); if (d < nodes[i].outerRadius + nodes[j].outerRadius) overlaps++; }
  }
  ok('Trade routes never cross an island in between (60 random worlds)', triggered > 15 && left === 0 && overlaps === 0 && unstable === 0, JSON.stringify({ triggered, left, overlaps, unstable, maxMs: Math.round(maxMs), maxSpan: Math.round(maxSpan) }));
}

// Export/Import-Rundlauf behält alles
const again = new M.InselweltModel();
const res = again.importJsonString(model.exportJsonString());
ok('Export → import round trip is lossless', res.ok && JSON.stringify({ ...again.raw, savedAt: '' }) === JSON.stringify({ ...M.validateAndNormalizeSnapshot(JSON.parse(model.exportJsonString())).snapshot, savedAt: '' }));

const passed = results.filter(Boolean).length;
console.log('\nMODEL SUMMARY: ' + passed + '/' + results.length + ' passed');
process.exit(passed === results.length ? 0 : 1);
