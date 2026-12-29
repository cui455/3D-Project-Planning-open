// WebKit-Test (file://): Beim Anklicken eines Objekts bleibt ein selbst gewählter Blickwinkel erhalten,
// nur der Abstand springt auf den Standardwert. Ohne Nutzereingriff bzw. nach der Welt-Übersicht gilt die Standardsicht.
import { webkit } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const htmlUrl = pathToFileURL(path.join(process.cwd(), '3d-project-planning.html')).href;
const results = [];
const ok = (name, cond, detail = '') => { results.push(Boolean(cond)); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' :: ' + detail : '')); };

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript(() => { try { localStorage.setItem('3d-project-planning.welcomeSeen', '1'); } catch (_) {} }); // Willkommensfenster: siehe test-welcome.mjs
await page.goto(htmlUrl, { waitUntil: 'load' });
await page.waitForTimeout(1000);
const W = (fn, arg) => page.evaluate(fn, arg);

// Blickrichtung (Azimut/Neigung in Grad) und Abstand Kamera → Ziel
const view = () => W(() => {
  const s = window.__INSELWELT__.scene;
  const d = s.camera.position.clone().sub(s.controls.target);
  const r = d.length();
  return { az: Math.atan2(d.x, d.z) * 180 / Math.PI, pol: Math.acos(d.y / r) * 180 / Math.PI, dist: r };
});
const focus = async (id) => { await W((x) => window.__INSELWELT__.scene.focusAp(x), id); await page.waitForTimeout(1300); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// Abweichung der Kamera von der Standardposition des Objekts (wie bisher: Gebäude + (4 | 10,2 | 12,2))
const offStd = (id) => W((x) => {
  const s = window.__INSELWELT__.scene; const b = s.layout.buildingMap.get(x);
  return Math.hypot(s.camera.position.x - (b.worldX + 4.0), s.camera.position.y - (b.worldY + 10.2), s.camera.position.z - (b.worldZ + 12.2));
}, id);

// 1. Ohne Eingriff: Standardsicht
await focus('sw-wp-4');
const off4 = await offStd('sw-wp-4');
await focus('sw-wp-6');
const off6 = await offStd('sw-wp-6');
const std = await view();
ok('Without user rotation, clicking an object uses the standard view', off4 < 0.01 && off6 < 0.01, JSON.stringify({ off4, off6 }));

// 2. Nutzer dreht und zoomt, dann Klick auf ein anderes Objekt
await page.mouse.move(640, 420);
await page.mouse.down();
await page.mouse.move(820, 360, { steps: 12 });
await page.mouse.up();
await page.mouse.wheel(0, 400);
await page.waitForTimeout(900);
const user = await view();
await focus('sw-wp-6');
const kept = await view();
ok('User rotation really changed the angle (precondition)', !near(user.az, std.az, 5) || !near(user.pol, std.pol, 3), JSON.stringify({ user }));
ok('Clicking an object keeps the user\'s angle and resets only the distance to standard', near(kept.az, user.az, 1) && near(kept.pol, user.pol, 1) && near(kept.dist, std.dist, 0.05), JSON.stringify({ user, kept, stdDist: std.dist }));

// 3. Welt-Übersicht setzt zurück → nächster Klick wieder Standardsicht
await W(() => window.__INSELWELT__.scene.goToWorld());
await page.waitForTimeout(1300);
await focus('sw-wp-6');
const reset = await view();
const offReset = await offStd('sw-wp-6');
ok('After the world overview, the standard view applies again', offReset < 0.01, JSON.stringify({ reset, offReset }));

// 4. Mausrad-Zoom gleitet über mehrere Bilder (kein Sprung pro Raste) und jedes Bild wird auch gezeichnet –
//    insbesondere bei „Puls aus“, wo sonst keine Animation das Zeichnen anstößt
for (const pulseOff of [false, true]) {
  await W((x) => { const s = window.__INSELWELT__.scene; s.goToWorld(true); s.setPulseOff(x); }, pulseOff);
  await page.waitForTimeout(500);
  await W(() => {
    const s = window.__INSELWELT__.scene;
    const rec = window.__zoomRec = { drawn: [], start: s.camera.position.distanceTo(s.controls.target) };
    const orig = s.renderer.render;
    s.renderer.render = function (...a) { rec.drawn.push(s.camera.position.distanceTo(s.controls.target)); return orig.apply(this, a); };
    rec.stop = () => { s.renderer.render = orig; };
  });
  await page.mouse.move(640, 420);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(900);
  const z = await W(() => {
    const s = window.__INSELWELT__.scene; const r = window.__zoomRec; r.stop();
    const seq = [r.start, ...r.drawn]; const steps = seq.slice(1).map((d, i) => seq[i] - d);
    return { start: r.start, end: s.camera.position.distanceTo(s.controls.target), lastDrawn: seq[seq.length - 1],
      moving: steps.filter((d) => d > 1e-6).length, back: steps.some((d) => d < -1e-6), maxShare: Math.max(0, ...steps) / (r.start - s.camera.position.distanceTo(s.controls.target)) };
  });
  ok('Wheel zoom glides and every step is drawn (pulse ' + (pulseOff ? 'off' : 'on') + ')',
    z.moving >= 6 && !z.back && z.maxShare < 0.6 && near(z.lastDrawn, z.end, 1e-6) && near(z.end / z.start, Math.pow(0.95, 4), 0.002), JSON.stringify(z));
}
// Am Anschlag darf sich kein Zoom-Rest aufstauen: Gegenrichtung wirkt sofort
await page.mouse.wheel(0, -20000);
await page.waitForTimeout(900);
const atMin = (await view()).dist;
await page.mouse.wheel(0, 200);
await page.waitForTimeout(600);
const backOut = (await view()).dist;
ok('Zoom stops at the minimum distance and reverses immediately', near(atMin, 8, 0.01) && backOut > 8.5, JSON.stringify({ atMin, backOut }));
await W(() => window.__INSELWELT__.scene.setPulseOff(false));

// 5. Welt-Übersicht zeigt alle Inseln vollständig: Beispielwelt und 12 Inseln, verschiedene Fensterformate
const framing = () => W(() => {
  const { scene: s } = window.__INSELWELT__;
  s.camera.updateMatrixWorld(true);
  const V = s.camera.position.constructor, w = s.container.clientWidth, h = s.container.clientHeight, e = { l: 1e9, r: 1e9, t: 1e9, b: 1e9 };
  const see = (v) => {
    const q = v.project(s.camera), x = (q.x + 1) / 2 * w, y = (1 - q.y) / 2 * h;
    e.l = Math.min(e.l, x); e.r = Math.min(e.r, w - x); e.t = Math.min(e.t, y); e.b = Math.min(e.b, h - y);
  };
  s.worldRoot.updateMatrixWorld(true);
  for (const m of s.islandBaseMeshes) { // sichtbarer Strand (über Wasser)
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = m.localToWorld(new V().fromBufferAttribute(p, i)); if (v.y > -0.16) see(v); }
  }
  s.worldRoot.traverse((o) => { if (o.userData.flagKind === 'projekt') see(o.localToWorld(new V(0, 1.2, 0))); });
  for (const b of s.boats) see(b.group.getWorldPosition(new V()));
  return { islands: s.layout.islands.length, l: Math.round(e.l), r: Math.round(e.r), t: Math.round(e.t), b: Math.round(e.b), dist: Math.round(s.camera.position.distanceTo(s.controls.target)) };
});
const frames = [];
for (const many of [false, true]) {
  if (many) await W(() => { const { actions } = window.__INSELWELT__; for (let i = 0; i < 8; i++) actions.createProject({ name: 'Insel ' + i }); });
  for (const [width, height] of [[1280, 800], [1920, 900], [1000, 760]]) {
    await page.setViewportSize({ width, height });
    await W(() => window.__INSELWELT__.scene.goToWorld(true));
    await page.waitForTimeout(150);
    frames.push({ width, ...(await framing()) });
  }
}
ok('World overview shows every island completely (4 and 12 islands, 3 window sizes)',
  frames[0].islands === 4 && frames[5].islands === 12 && frames.every((f) => f.l >= 0 && f.r >= 0 && f.t >= 58 && f.b >= 0), JSON.stringify(frames));
// Fenster verkleinern, ohne die Übersicht neu aufzurufen
await page.setViewportSize({ width: 900, height: 700 });
await page.waitForTimeout(300);
const small = await framing();
ok('World overview adapts when the window is resized', small.l >= 0 && small.r >= 0 && small.t >= 58 && small.b >= 0, JSON.stringify(small));

ok('0 page/console errors', errors.length === 0, JSON.stringify(errors));
await page.evaluate(() => { try { localStorage.clear(); } catch (_) {} });
await browser.close();
const passed = results.filter(Boolean).length;
console.log('\nCAMERA SUMMARY: ' + passed + '/' + results.length + ' passed');
process.exit(passed === results.length ? 0 : 1);
