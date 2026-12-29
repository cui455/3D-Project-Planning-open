// WebKit-Tests (file://) für die Rückmeldungen aus dem Praxistest: Bodenhaftung, Objektnummer, Klickbereiche,
// Menü-Hilfe, Zentrierung neben dem Seitenpanel, Farbwahl, aufklappbare Einträge, „Bewegung aus“, Panels schließen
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
await page.addInitScript(() => { try { localStorage.setItem('3d-project-planning.welcomeSeen', '1'); } catch (_) {} }); // Willkommensfenster: siehe test-welcome.mjs
await page.goto(htmlUrl, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (_) {} });
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1200);
const W = (fn, arg) => page.evaluate(fn, arg);

// ---------- 1. Nichts versinkt im Boden ----------
const ground = await W(() => {
  const { scene } = window.__INSELWELT__;
  const L = window.__INSELWELT__.layout();
  const rc = new scene.raycaster.constructor();
  const V = scene.camera.position.constructor;
  const bad = [];
  let checked = 0;
  for (const isl of L.islands) {
    const terrain = scene.islandBaseMeshes.find((m) => m.userData.projectId === isl.project.id);
    terrain.updateMatrixWorld(true);
    const groundAt = (x, z) => {
      rc.set(new V(x, 50, z), new V(0, -1, 0));
      const h = rc.intersectObject(terrain, false)[0];
      return h ? h.point.y : -Infinity;
    };
    for (const t of isl.terraces) {
      if (t.phase.kind === 'side') continue;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        for (const k of [0, 0.5, 0.95]) {
          const y = groundAt(t.worldX + Math.cos(a) * t.radius * k, t.worldZ + Math.sin(a) * t.radius * k);
          checked++;
          if (y > t.worldY - 0.02) bad.push({ phase: t.phase.name, top: t.worldY, ground: Math.round(y * 100) / 100 });
        }
      }
      for (const b of t.buildings) {
        const y = groundAt(b.worldX, b.worldZ);
        checked++;
        if (y > b.worldY - 0.02) bad.push({ ap: b.ap.name, base: b.worldY, ground: Math.round(y * 100) / 100 });
      }
    }
  }
  return { checked, bad: bad.slice(0, 5), nBad: bad.length };
});
ok('All plateaus and buildings stand above the island surface (incl. cancelled Phase 5)', ground.checked > 500 && ground.nBad === 0, JSON.stringify(ground));

// ---------- 2. Objektnummer im Seitenpanel ----------
const nums = [];
for (const [fn, id] of [['focusAp', 'sw-wp-14'], ['focusPhase', 'proj-solar-watch-ph5'], ['focusIsland', 'proj-solar-watch']]) {
  await W(([f, x]) => window.__INSELWELT__.scene[f](x, true), [fn, id]);
  await page.waitForTimeout(250);
  nums.push(await W(() => { const b = document.getElementById('sp-obj-number'); return b ? b.textContent : null; }));
}
const apCrumb = await W(() => { window.__INSELWELT__.scene.focusAp('sw-wp-14', true); return new Promise((r) => setTimeout(() => r(document.querySelector('.sp-crumb span:last-child').textContent), 200)); });
ok('Side panel shows the object number (WP 5.2, phase 5, project P1) and a crumb for WPs', nums.join('|') === '5.2|5|P1' && /Solar Watch/.test(apCrumb), JSON.stringify({ nums, apCrumb }));

// ---------- 3. Klickbereich & anklickbare Beschriftungen ----------
await W(() => window.__INSELWELT__.scene.focusPhase('proj-solar-watch-ph2', true));
await page.waitForTimeout(900);
const roof = await W(() => {
  const { scene } = window.__INSELWELT__;
  const out = [];
  for (const [apId, g] of scene.buildingGroups) {
    if (!scene.layout.buildingMap.get(apId) || scene.layout.buildingMap.get(apId).ap.phaseId !== 'proj-solar-watch-ph2') continue;
    g.updateMatrixWorld(true);
    // höchster sichtbarer Punkt des Gebäudes (Dach/Kran), weit über dem alten Klick-Zylinder
    let top = null;
    g.traverse((o) => { if (o.isMesh && o.material && o.material.visible !== false && o.geometry) { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (!top || bb.max.y > top.y) top = { x: (bb.min.x + bb.max.x) / 2, y: bb.max.y - 0.08, z: (bb.min.z + bb.max.z) / 2 }; } });
    const base = scene.layout.buildingMap.get(apId);
    if (!top || top.y - base.worldY < 1.0) continue;
    if (!['haus', 'meilenstein'].includes(g.userData.buildStage)) continue;
    // Dachbereich senkrecht über der Gebäudemitte (80 % der Höhe) – weit über dem alten Klick-Zylinder (0,92)
    const roofY = base.worldY + (top.y - base.worldY) * 0.8;
    const v = new (scene.camera.position.constructor)(base.worldX, roofY, base.worldZ).project(scene.camera);
    const r = scene.renderer.domElement.getBoundingClientRect();
    out.push({ apId, x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, h: Math.round((top.y - base.worldY) * 100) / 100 });
  }
  return out;
});
let roofHits = 0;
for (const t of roof) {
  const pick = await W((p) => { const s = window.__INSELWELT__.scene; const pk = s._pickFromEvent({ clientX: p.x, clientY: p.y }); return pk && pk.apId; }, t);
  if (pick === t.apId) roofHits++;
}
ok('Clicking the roof of a building selects exactly that WP', roof.length >= 2 && roofHits === roof.length, JSON.stringify({ tested: roof.length, roofHits }));
const labelClick = await W(() => {
  const l = [...document.querySelectorAll('.map-label.label-ap')].find((e) => e.getClientRects().length && !e.hidden);
  if (!l) return null;
  const r = l.getBoundingClientRect();
  return { id: l.dataset.apId, x: r.left + r.width / 2, y: r.top + r.height / 2, pe: getComputedStyle(l).pointerEvents };
});
if (labelClick) await page.mouse.click(labelClick.x, labelClick.y);
await page.waitForTimeout(300);
const selAfterLabel = await W(() => window.__INSELWELT__.scene.state.selectedApId);
ok('Floating labels are clickable and focus their object', labelClick && labelClick.pe === 'auto' && selAfterLabel === labelClick.id, JSON.stringify({ labelClick, selAfterLabel }));

// ---------- 5. 3D-Ansicht zentriert sich neben dem Seitenpanel ----------
await W(() => window.__INSELWELT__.scene.focusAp('sw-wp-6'));
await page.waitForTimeout(1500);
const center = await W(() => {
  const { scene } = window.__INSELWELT__;
  const b = scene.layout.buildingMap.get('sw-wp-6');
  const v = new (scene.camera.position.constructor)(scene.controls.target.x, scene.controls.target.y, scene.controls.target.z).project(scene.camera);
  const x = (v.x * 0.5 + 0.5) * innerWidth;
  const panel = document.getElementById('detail-bar').getBoundingClientRect();
  return { x: Math.round(x), freeCenter: Math.round(panel.left / 2), panelLeft: Math.round(panel.left), hasB: Boolean(b) };
});
ok('With the side panel open, the focused object sits in the middle of the free area', Math.abs(center.x - center.freeCenter) <= 12, JSON.stringify(center));

// ---------- 6. Farbwahl ----------
await W(() => window.__INSELWELT__.scene.focusIsland('proj-solar-watch', true));
await page.waitForTimeout(300);
const colorUi = await W(() => {
  const g = document.getElementById('obj-proj-color');
  if (!g) return null;
  const sw = [...g.querySelectorAll('button.color-swatch')];
  return { n: sw.length, noText: sw.every((b) => b.textContent.trim() === ''), custom: Boolean(g.querySelector('input[type="color"]')) };
});
await page.click('#obj-proj-color button.color-swatch[data-hex="#db2777"]');
await page.waitForTimeout(250);
const colAfter = await W(() => window.__INSELWELT__.model.projectById.get('proj-solar-watch').color);
await W(() => { const i = document.querySelector('#obj-proj-color input[type="color"]'); i.value = '#123456'; i.dispatchEvent(new Event('change', { bubbles: true })); });
await page.waitForTimeout(250);
const colCustom = await W(() => window.__INSELWELT__.model.projectById.get('proj-solar-watch').color);
ok('Colour picker: ≥16 swatches without text, click applies, + opens a colour palette for custom colours', colorUi && colorUi.n >= 16 && colorUi.noText && colorUi.custom && colAfter === '#db2777' && colCustom === '#123456', JSON.stringify({ colorUi, colAfter, colCustom }));
await W(() => window.__INSELWELT__.actions.undo()); await W(() => window.__INSELWELT__.actions.undo());

// Farbfenster bleibt offen: Es hängt am <input>, das bei Farbänderungen also dasselbe Element in der Seite bleiben muss
const keep = await W(async () => {
  const { model, actions } = window.__INSELWELT__;
  const col = () => model.projectById.get('proj-solar-watch').color;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const input = document.querySelector('#obj-proj-color input[type="color"]');
  const before = col();
  const seen = [];
  input.addEventListener('click', (e) => e.preventDefault(), { once: true });
  input.click();
  for (const [hex, type] of [['#224466', 'input'], ['#335577', 'change'], ['#446688', 'change']]) {
    input.value = hex; input.dispatchEvent(new Event(type, { bubbles: true }));
    await wait(250);
    seen.push(input.isConnected && col() === hex);
  }
  const dot = getComputedStyle(document.querySelector('#detail-bar .detail-dot')).backgroundColor;
  actions.undo();
  const afterUndo = col();
  actions.redo();
  const afterRedo = col();
  actions.undo();
  return { seen, dot, before, afterUndo, afterRedo };
});
ok('Colour palette stays open while picking, colours apply live, one undo step per palette session',
  keep.seen.every(Boolean) && keep.dot === 'rgb(68, 102, 136)' && keep.afterUndo === keep.before && keep.afterRedo === '#446688', JSON.stringify(keep));

// ---------- 7. Einträge aufklappen & dauerhafter Scrollbalken ----------
const longText = 'Dies ist ein sehr langer Checklisten-Eintrag, der in einer Zeile nicht vollständig lesbar ist und deshalb aufgeklappt werden muss';
await W((t) => { const A = window.__INSELWELT__.actions; for (let i = 0; i < 6; i++) A.addChecklistItem('sw-wp-6', i === 0 ? t : 'Kurz ' + i); }, longText);
await W(() => window.__INSELWELT__.scene.focusAp('sw-wp-6', true));
await page.waitForTimeout(250);
await page.click('#detail-bar .sp-tab[data-tab="tasks"]');
await page.waitForTimeout(200);
const before = await W((t) => { const it = [...document.querySelectorAll('#obj-checklist [data-entry-key]')].find((e) => e.textContent.includes(t.slice(0, 20))); const tx = it.querySelector('.obj-check-text'); return { h: Math.round(tx.getBoundingClientRect().height), ws: getComputedStyle(tx).whiteSpace, key: it.dataset.entryKey }; }, longText);
await page.click('#obj-checklist [data-entry-key="' + before.key + '"] .obj-check-text');
await page.waitForTimeout(150);
const after = await W((k) => { const it = document.querySelector('[data-entry-key="' + k + '"]'); const tx = it.querySelector('.obj-check-text'); const list = document.getElementById('obj-checklist'); return { expanded: it.classList.contains('is-expanded'), h: Math.round(tx.getBoundingClientRect().height), ws: getComputedStyle(tx).whiteSpace, overflowing: list.scrollHeight > list.clientHeight, ov: getComputedStyle(list).overflowY }; }, before.key);
ok('Click expands a one-line entry to show the full text; overflowing list scrolls', after.expanded && after.ws === 'normal' && after.h > before.h * 1.8 && after.overflowing && /auto|scroll/.test(after.ov), JSON.stringify({ before, after }));
const scrollbarCss = await W(() => [...document.styleSheets].some((s) => [...s.cssRules].some((r) => /::-webkit-scrollbar-thumb/.test(r.selectorText || '') && /obj-check-list/.test(r.selectorText || ''))));
ok('Lists use a styled (permanently visible) scrollbar', scrollbarCss);

// ---------- 4. Menü-Hilfe beim Überfahren ----------
await page.click('#btn-hud-more'); await page.waitForTimeout(150);
await page.hover('#btn-manage'); await page.waitForTimeout(500);
const tip1 = await W(() => { const t = document.getElementById('menu-help-tip'); return { shown: !t.hidden, text: t.textContent }; });
await page.click('#btn-menu-help'); await page.waitForTimeout(150);
await page.hover('#btn-filter'); await page.waitForTimeout(500);
const tip2 = await W(() => ({ shown: !document.getElementById('menu-help-tip').hidden, on: document.getElementById('btn-menu-help').classList.contains('is-on') }));
await page.keyboard.press('Escape');
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1000);
const persisted = await W(() => document.getElementById('btn-menu-help').getAttribute('aria-checked') === 'false' || !window.__INSELWELT__.ui.menuHelpOn);
await W(() => localStorage.removeItem('3d-project-planning.menuHelp'));
ok('Menu hover help: on by default, explains items in English, toggle below Guide & Help turns it off (persisted)', tip1.shown && /Create or delete projects/.test(tip1.text) && !tip2.shown && !tip2.on && persisted, JSON.stringify({ tip1, tip2, persisted }));

// ---------- 8. „Bewegung aus“ (Deutsch) ----------
await page.click('#btn-hud-more'); await page.waitForTimeout(150);
await page.click('#btn-lang-de'); await page.waitForTimeout(300);
const pulseDe = await W(() => document.querySelector('#btn-pulse .hmm-label').textContent);
await page.click('#btn-lang-en'); await page.waitForTimeout(200);
const pulseEn = await W(() => document.querySelector('#btn-pulse .hmm-label').textContent);
await page.keyboard.press('Escape');
ok('German label is "Bewegung aus" (English stays "Pulse off")', pulseDe === 'Bewegung aus' && pulseEn === 'Pulse off', JSON.stringify({ pulseDe, pulseEn }));

// ---------- 9. Verwalten-Panel schließt bei Klick daneben / Esc ----------
await W(() => window.__INSELWELT__.ui.setManageOpen(true, 'project'));
await page.waitForTimeout(150);
await page.mouse.click(700, 700);
await page.waitForTimeout(150);
const manageAfterClick = await W(() => window.__INSELWELT__.ui.manageOpen);
await W(() => window.__INSELWELT__.ui.setManageOpen(true, 'ap'));
await page.click('#inp-ap-due'); await page.waitForTimeout(150);
await page.click('#dp-popover').catch(() => {}); await page.waitForTimeout(100);
const manageAfterPicker = await W(() => window.__INSELWELT__.ui.manageOpen);
await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
const manageAfterEsc = await W(() => window.__INSELWELT__.ui.manageOpen);
ok('Manage panel closes on outside click and Esc, but not when using its date picker', manageAfterClick === false && manageAfterPicker === true && manageAfterEsc === false, JSON.stringify({ manageAfterClick, manageAfterPicker, manageAfterEsc }));

// ---------- 10. Filter: Esc, × und kein Überlappen mit dem Seitenpanel ----------
await W(() => window.__INSELWELT__.scene.focusAp('sw-wp-6', true));
await W(() => window.__INSELWELT__.ui.setFilterOpen(true));
await page.waitForTimeout(200);
const geo = await W(() => { const f = document.getElementById('filter-bar').getBoundingClientRect(); const p = document.getElementById('detail-bar').getBoundingClientRect(); return { filterRight: Math.round(f.right), panelLeft: Math.round(p.left), closeBtn: Boolean(document.getElementById('filter-close-btn')) }; });
await page.keyboard.press('Escape'); await page.waitForTimeout(100);
const afterEsc = await W(() => window.__INSELWELT__.ui.filterOpen);
await W(() => window.__INSELWELT__.ui.setFilterOpen(true)); await page.waitForTimeout(100);
await page.click('#filter-close-btn'); await page.waitForTimeout(100);
const afterX = await W(() => window.__INSELWELT__.ui.filterOpen);
ok('Filter bar closes with Esc and ×, and stays clear of the side panel', geo.closeBtn && geo.filterRight <= geo.panelLeft && afterEsc === false && afterX === false, JSON.stringify({ geo, afterEsc, afterX }));

// ---------- 11. 2D-Ansichten: × schließt, alle Panels liegen im selben Raster ----------
const box = () => W(() => {
  const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
  const x = document.getElementById('view-close-btn'); const xb = x.getBoundingClientRect();
  return { hud: r('hud-top'), view: r('view-overlay'), side: r('detail-bar'), x: { t: xb.top, r: xb.right },
    sideX: document.querySelector('#detail-bar .detail-close').getBoundingClientRect().top, title: x.title,
    hit: document.elementFromPoint(xb.left + xb.width / 2, xb.top + xb.height / 2) === x };
});
const same = (...v) => Math.max(...v) - Math.min(...v) <= 1;
for (const [w, h] of [[1440, 900], [1000, 700]]) {
  await page.setViewportSize({ width: w, height: h });
  for (const v of ['terminliste', 'kanban', 'zeitleiste']) {
    await W((n) => { const u = window.__INSELWELT__.ui; u.detailBarCollapsed = false; u._renderDetailBar(u.currentState); u.switchView(n); }, v);
    await page.waitForTimeout(150);
    const g = await box();
    const aligned = same(g.view.t, g.side.t) && same(g.view.b, g.side.b) && same(g.view.l, g.hud.l) && same(g.side.r, g.hud.r)
      && same(g.side.l - g.view.r, g.view.t - g.hud.b) && same(g.x.t, g.sideX);
    await W(() => { const u = window.__INSELWELT__.ui; u.detailBarCollapsed = true; u._renderDetailBar(u.currentState); });
    await page.waitForTimeout(100);
    const c = await box();
    await page.click('#view-close-btn');
    const closed = await W(() => document.getElementById('view-overlay').hidden && window.__INSELWELT__.ui.activeView === 'inselwelt');
    ok(v + ' at ' + w + 'px: aligned with the side panel, × reachable (also with collapsed panel) and closes the view',
      aligned && g.hit && c.hit && c.view.t >= c.side.b && closed, JSON.stringify({ aligned, closed, g, c }));
  }
}
await W(() => { const u = window.__INSELWELT__.ui; u.detailBarCollapsed = false; u._renderDetailBar(u.currentState); });

// ---------- 12. Detaillierte Häuser: wenige Zeichenaufrufe, Detailstufen, kein Speicherleck, Filter wirkt ----------
const houses = await W(async () => {
  const { scene, model } = window.__INSELWELT__;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const list = () => { const a = []; scene.worldRoot.traverse((o) => { if (o.userData.isHouse) a.push(o); }); return a; };
  const drawn = (h) => { const m = []; h.traverseVisible((o) => { if (o.isMesh) m.push(o); }); return m; };
  const tris = (h) => drawn(h).reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0);
  const done = [...model.apById.values()].filter((a) => a.status === 'erledigt' && !a.isMilestone);
  scene.goToWorld(true); scene.requestRender(); await wait(200);
  const far = list().map((h) => ({ n: drawn(h).length, t: tris(h) }));
  scene.focusAp(done[0].id, true); scene.requestRender(); await wait(200);
  const nearHouse = scene.buildingGroups.get(done[0].id).children.find((c) => c.userData.isHouse);
  const near = { n: drawn(nearHouse).length, t: tris(nearHouse) };
  const settle = async () => { scene.rebuild(model, scene.layout); scene.goToWorld(true); scene.requestRender(); await wait(200); return scene.renderer.info.memory.geometries; };
  await settle(); const g1 = await settle(); await settle(); const g2 = await settle();
  scene.setFilteredApIds([]); // nichts passt: alle Häuser blass
  const dim = list().every((h) => drawn(h).every((m) => m.material.transparent && m.material.opacity <= 0.22));
  scene.setFilteredApIds(null);
  const back = list().every((h) => drawn(h).filter((m) => m.castShadow).every((m) => m.material.opacity === 1 && !m.material.transparent));
  return { count: list().length, expected: done.length, maxCalls: Math.max(near.n, ...far.map((f) => f.n)), farTris: Math.max(...far.map((f) => f.t)), nearTris: near.t, g1, g2, dim, back };
});
ok('Houses: ≤ 6 draw calls each, simpler at a distance, no geometry leak on rebuild, filter dims and restores them',
  houses.count === houses.expected && houses.maxCalls <= 6 && houses.farTris < houses.nearTris / 2 && houses.g2 <= houses.g1 && houses.dim && houses.back, JSON.stringify(houses));

// ---------- 13. Bäume & Plateaus: auf dem Boden, Brücken frei, wenige Zeichenaufrufe ----------
const nature = await W(() => {
  const { scene } = window.__INSELWELT__;
  const L = window.__INSELWELT__.layout();
  const V = scene.camera.position.constructor;
  const rc = new scene.raycaster.constructor();
  scene.worldRoot.updateMatrixWorld(true);
  let trees = 0, maxGap = 0, maxMeshes = 0, plateaus = 0, maxTop = -Infinity, unpickable = 0;
  for (const isl of L.islands) {
    const { group } = scene.islandGroups.get(isl.project.id);
    const terrain = scene.islandBaseMeshes.find((m) => m.userData.projectId === isl.project.id);
    const kinds = group.children.filter((o) => o.userData.isTree);
    maxMeshes = Math.max(maxMeshes, kinds.length);
    for (const m of kinds) for (let i = 0; i < m.count; i++) {
      const x = m.instanceMatrix.array[i * 16 + 12], y = m.instanceMatrix.array[i * 16 + 13], z = m.instanceMatrix.array[i * 16 + 14];
      rc.set(new V(isl.x + x, 50, isl.z + z), new V(0, -1, 0));
      const h = rc.intersectObject(terrain, false)[0];
      trees++; maxGap = Math.max(maxGap, h ? Math.abs(h.point.y - y) : 99);
    }
    for (const t of isl.terraces) {
      const own = scene.clickableMeshes.filter((m) => m.userData.type === 'phase' && m.userData.phaseId === t.phase.id);
      plateaus++;
      if (own.length !== 2) unpickable++;
      for (const m of own) { m.geometry.computeBoundingBox(); maxTop = Math.max(maxTop, m.geometry.boundingBox.max.y - t.worldY); }
    }
  }
  return { trees, maxGap: +maxGap.toFixed(3), maxMeshes, plateaus, maxTop: +maxTop.toFixed(3), unpickable };
});
ok('Trees stand on the ground, plateau tops stay below the bridge decks and remain clickable',
  nature.trees > 40 && nature.maxGap < 0.08 && nature.maxMeshes <= 5 && nature.maxTop <= 0.031 && nature.unpickable === 0, JSON.stringify(nature));

// ---------- 14. Brücken, Baustellen, Bauplätze, Meilensteine ----------
const built = await W(() => {
  const { scene } = window.__INSELWELT__;
  const V = scene.camera.position.constructor;
  scene.worldRoot.updateMatrixWorld(true);
  // Belag frei: entlang der Mitte und seitlich davon ist der Belag immer das Oberste der Brücke
  let bridges = 0, samples = 0, bumps = 0, maxStep = 0, bridgeCalls = 0;
  const meshRaycast = Object.getPrototypeOf(scene.islandBaseMeshes[0]).raycast;
  const check = (g, len, half) => {
    bridges++;
    const parts = []; g.traverse((o) => { if (o.isMesh) parts.push(o); });
    bridgeCalls = Math.max(bridgeCalls, parts.filter((m) => m.castShadow).length);
    for (const dx of [-half, 0.12, half]) {
      let last = null;
      for (let i = 1; i < 40; i++) {
        const rc = new scene.raycaster.constructor(g.localToWorld(new V(dx, 40, (i / 40) * len)), new V(0, -1, 0));
        const hits = [];
        for (const m of parts) if (m.castShadow) meshRaycast.call(m, rc, hits);
        hits.sort((a, b) => a.distance - b.distance);
        samples++;
        if (!hits.length || hits[0].object !== parts[1]) { bumps++; continue; }
        if (last !== null) maxStep = Math.max(maxStep, Math.abs(hits[0].point.y - last) / (len / 40));
        last = hits[0].point.y;
      }
    }
  };
  const length = (g) => { const m = g.children[1].geometry; m.computeBoundingBox(); return m.boundingBox.max.z; };
  scene.worldRoot.traverse((o) => { if (o.userData.isPhaseBridge && o.children.length) check(o, length(o), 0.3); });
  for (const t of scene.tradeRouteObjs) check(t.group, length(t.group), 0.5);
  const calls = {};
  for (const g of scene.buildingGroups.values()) {
    const stage = g.userData.buildStage;
    const model = g.children.find((c) => c.isGroup && !c.userData.isBlockerMarker);
    let n = 0; model.traverseVisible((o) => { if (o.isMesh) n++; });
    calls[stage] = Math.max(calls[stage] || 0, n);
  }
  return { bridges, samples, bumps, maxStep: +maxStep.toFixed(2), bridgeCalls, calls };
});
ok('Bridge decks are smooth and free of anything sticking out, 2 draw calls per bridge body',
  built.bridges > 5 && built.bumps === 0 && built.maxStep < 1.6 && built.bridgeCalls === 2, JSON.stringify(built));
ok('Construction sites, plots, ruins and milestones: ≤ 5 draw calls each',
  ['baustelle', 'bauplatz', 'meilenstein', 'entfallen'].every((k) => built.calls[k] > 0 && built.calls[k] <= 5), JSON.stringify(built.calls));

// ---------- 15. Leuchttürme, Stege, Boote, Wolken ----------
const coast = await W(() => {
  const { scene } = window.__INSELWELT__;
  const count = (o, skip = () => false) => { let n = 0; const walk = (x) => { if (!x.visible || skip(x)) return; if (x.isMesh) n++; x.children.forEach(walk); }; walk(o); return n; };
  let lighthouses = 0, maxLh = 0, piers = 0, flags = 0;
  scene.worldRoot.traverse((o) => {
    if (o.userData.isPier) piers++;
    if (!o.userData.isProjectLighthouse) return;
    lighthouses++;
    maxLh = Math.max(maxLh, count(o, (x) => x.userData.isNumberFlag));
    o.traverse((x) => { if (x.userData.flagKind === 'projekt') flags++; });
  });
  const c = scene.clouds[0].mesh.material.map.image;
  const top = c.getContext('2d').getImageData(0, 0, c.width, 37).data; // über dem höchsten Wolkenbausch (ab Zeile 37): leer
  let stray = 0;
  for (let i = 3; i < top.length; i += 4) if (top[i] > 8) stray++;
  return { lighthouses, flags, maxLh, piers, boats: scene.boats.length, boatCalls: Math.max(...scene.boats.map((b) => count(b.group))), stray };
});
ok('Lighthouses (≤ 6 draw calls, with project flag), piers (1) and boats (≤ 3) are cheap to draw',
  coast.lighthouses > 0 && coast.flags === coast.lighthouses && coast.maxLh <= 6 && coast.piers === coast.boats && coast.boatCalls <= 3, JSON.stringify(coast));
ok('Clouds: no stray lines above the cloud', coast.stray === 0, JSON.stringify({ stray: coast.stray }));

// ---------- 16. Boot bleibt trocken, Reiter passen, Handelsrouten umgehen Inseln ----------
const dry = await W(() => {
  const { scene } = window.__INSELWELT__;
  const V = scene.camera.position.constructor, meshRaycast = Object.getPrototypeOf(scene.islandBaseMeshes[0]).raycast;
  let rays = 0, wet = 0;
  for (let t = 0; t < 30; t += 1.3) {
    scene._applyAnimationsForTime(t);
    for (const b of scene.boats) {
      b.group.updateMatrixWorld(true);
      for (const [x, z] of [[0, -0.7], [0.08, -0.5], [-0.15, -0.3], [0.2, 0], [-0.25, 0.3], [0.25, 0.5], [0, 0.6], [-0.2, 0.9], [0.2, 0.9]]) {
        const rc = new scene.raycaster.constructor(b.group.localToWorld(new V(x, 0.1, z)), new V(0, -1, 0));
        const hits = []; meshRaycast.call(b.group.children[0], rc, hits);
        rays++;
        if (!hits.length || Math.max(...hits.map((h) => h.point.y)) < scene.waterMesh.position.y + 0.01) wet++;
      }
    }
  }
  return { rays, wet };
});
ok('Boats stay dry inside, also while rocking', dry.rays > 500 && dry.wet === 0, JSON.stringify(dry));

const tabFit = await W(async () => {
  const { ui } = window.__INSELWELT__;
  ui.setManageOpen(true, 'project');
  const out = [];
  const bar = document.querySelector('.manage-tabs'), tabs = [...bar.children];
  const label = { project: ['+ Projekt', '+ Project'], phase: ['+ Phase', '+ Phase'], ap: ['+ AP', '+ WP'], route: ['Routen', 'Routes'], delete: ['Löschen', 'Delete'] };
  for (const lang of [0, 1]) {
    tabs.forEach((t) => { t.textContent = label[t.dataset.tab][lang]; });
    const right = bar.getBoundingClientRect().right + 0.5;
    out.push(tabs.every((t) => { const r = document.createRange(); r.selectNodeContents(t); const c = r.getBoundingClientRect(), b = t.getBoundingClientRect(); return r.getClientRects().length === 1 && c.left >= b.left && c.right <= b.right && c.bottom <= b.bottom && b.right <= right; }));
  }
  ui.setManageOpen(false);
  return out;
});
ok('Manage tabs: every label fits on one line inside its button (DE and EN)', tabFit.length === 2 && tabFit.every(Boolean), JSON.stringify(tabFit));

const reroute = await W(async () => {
  const I = window.__INSELWELT__, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const [a, b, c] = I.model.projects.map((p) => p.id);
  // c genau zwischen a und b schieben, dann Route a → b
  const pos = (id) => I.layout().islands.find((i) => i.project.id === id);
  const before = JSON.stringify(I.model.raw.projects.map((p) => p.pos));
  I.actions.updateProject(c, { pos: { x: (pos(a).x + pos(b).x) / 2, z: (pos(a).z + pos(b).z) / 2 } });
  await wait(100);
  if (!I.model.tradeRoutes.some((r) => [r.fromProjectId, r.toProjectId].sort().join() === [a, b].sort().join())) I.actions.createTradeRoute({ fromProjectId: a, toProjectId: b, label: 'Test' });
  await wait(300);
  const L = I.layout().islands, dist = [];
  for (const r of I.model.tradeRoutes) {
    const p = pos(r.fromProjectId), q = pos(r.toProjectId), dx = q.x - p.x, dz = q.z - p.z;
    for (const o of L) if (o !== p && o !== q) { const t = Math.max(0, Math.min(1, ((o.x - p.x) * dx + (o.z - p.z) * dz) / (dx * dx + dz * dz))); dist.push(Math.hypot(o.x - p.x - dx * t, o.z - p.z - dz * t) - o.radius - 1.2); }
  }
  return { minGap: +Math.min(...dist).toFixed(1), changed: before !== JSON.stringify(I.model.raw.projects.map((p) => p.pos)), group: I.scene.islandGroups.get(c).group.position.x === pos(c).x };
});
ok('Trade routes: islands in between are moved out of the way', reroute.minGap > 2 && reroute.changed && reroute.group, JSON.stringify(reroute));

ok('0 console errors/warnings, 0 page errors', errors.length === 0, JSON.stringify(errors));
await page.evaluate(() => { try { localStorage.clear(); } catch (_) {} });
await browser.close();
const passed = results.filter(Boolean).length;
console.log('\nFIXES SUMMARY: ' + passed + '/' + results.length + ' passed');
process.exit(passed === results.length ? 0 : 1);
