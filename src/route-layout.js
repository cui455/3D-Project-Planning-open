// Ordnet Inseln so an, dass keine Handelsroute über eine dazwischenliegende Insel führt (ohne three.js).
// Verschoben wird nur, wenn wirklich eine Route blockiert ist, und dann so wenig wie möglich.
//
// node: { id, x, z, radius, outerRadius, islets: [{ x, z, r }] } – Nebeninseln relativ zur Inselmitte
// route: { a, b } – Indizes in nodes

const BRIDGE = 0.95;     // halbe Brückenbreite
const SHORE = 1.2;       // Strand außerhalb des Inselradius
const CLEAR = 2.5;       // Wasser zwischen Brücke und fremder Insel
const WATER_GAP = 15.5;  // Abstand zwischen Inseln wie bei der freien Platzierung (layout.js)
const SLACK = 0.5;       // Reserve beim Umordnen, damit Rundungen nicht erneut auslösen

function segDist(px, pz, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
}

// Wie tief ragt die Route in Insel n (0 = frei)? Eigene Nebeninseln zählen auch bei Start und Ziel.
function intrusion(route, n, i, nodes, slack) {
  const a = nodes[route.a], b = nodes[route.b];
  const own = i === route.a || i === route.b;
  let depth = 0;
  if (!own) depth = Math.max(0, n.radius + SHORE + BRIDGE + CLEAR + slack - segDist(n.x, n.z, a, b));
  for (const s of n.islets) depth = Math.max(depth, s.r + BRIDGE + (own ? 0.4 : CLEAR) + slack - segDist(n.x + s.x, n.z + s.z, a, b));
  return depth;
}

export function blockedRoutes(nodes, routes, slack = 0) {
  const out = [];
  routes.forEach((r) => nodes.forEach((n, i) => { if (intrusion(r, n, i, nodes, slack) > 0) out.push({ route: r, node: i }); }));
  return out;
}

const side = (a, b, p) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
function bridgesClash(r, s, nodes) {
  const [a, b, c, d] = [nodes[r.a], nodes[r.b], nodes[s.a], nodes[s.b]];
  const shared = r.a === s.a || r.a === s.b ? r.a : (r.b === s.a || r.b === s.b ? r.b : -1);
  if (shared >= 0) { // gemeinsame Insel: Brücken sollen nicht fast parallel ansetzen
    const o = nodes[shared], p = nodes[r.a === shared ? r.b : r.a], q = nodes[s.a === shared ? s.b : s.a];
    const cos = ((p.x - o.x) * (q.x - o.x) + (p.z - o.z) * (q.z - o.z)) / (Math.hypot(p.x - o.x, p.z - o.z) * Math.hypot(q.x - o.x, q.z - o.z) || 1);
    return cos > 0.95;
  }
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function cost(nodes, routes, origin, baseGap) {
  let c = 0;
  for (const r of routes) {
    nodes.forEach((n, i) => { const d = intrusion(r, n, i, nodes, SLACK); if (d > 0) c += 2000 + 200 * d; });
    c += 0.25 * Math.hypot(nodes[r.a].x - nodes[r.b].x, nodes[r.a].z - nodes[r.b].z);
  }
  let cx = 0, cz = 0;
  for (const n of nodes) { cx += n.x / nodes.length; cz += n.z / nodes.length; }
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    c += 0.6 * Math.hypot(n.x - origin[i].x, n.z - origin[i].z) + 0.3 * Math.hypot(n.x - cx, n.z - cz);
    for (let j = i + 1; j < nodes.length; j++) {
      const m = nodes[j];
      const short = baseGap[i][j] - (Math.hypot(n.x - m.x, n.z - m.z) - n.outerRadius - m.outerRadius);
      if (short > 0.01) c += 1000 + 150 * short;
      // Nebeninseln ragen über den Außenradius hinaus
      for (const [p, q] of [[n, m], [m, n]]) for (const s of p.islets) {
        const g = 5 - (Math.hypot(p.x + s.x - q.x, p.z + s.z - q.z) - s.r - q.radius - SHORE);
        if (g > 0) c += 1000 + 150 * g;
      }
    }
  }
  for (let i = 0; i < routes.length; i++) for (let j = i + 1; j < routes.length; j++) if (bridgesClash(routes[i], routes[j], nodes)) c += 120;
  return c;
}

const gapOf = (n, m) => Math.hypot(n.x - m.x, n.z - m.z) - n.outerRadius - m.outerRadius;

// Verbessert Schritt für Schritt: beste Einzelverschiebung oder bester Platztausch, bis nichts mehr blockiert ist
function improve(nodes, routes, origin, baseGap) {
  let current = cost(nodes, routes, origin, baseGap);
  for (let iter = 0; iter < 40; iter++) {
    const blocked = blockedRoutes(nodes, routes, SLACK);
    if (!blocked.length) return;
    const involved = new Set();
    for (const b of blocked) { involved.add(b.node); involved.add(b.route.a); involved.add(b.route.b); }
    let best = null;
    const attempt = (apply) => {
      const c = cost(nodes, routes, origin, baseGap);
      if (c < current - 1e-6 && (!best || c < best.c)) best = { c, apply };
    };
    for (const i of involved) {
      const n = nodes[i], { x, z } = n;
      for (let d = 4; d <= 96; d += d < 40 ? 4 : 8) for (let k = 0; k < 24; k++) {
        const nx = x + Math.cos((k / 24) * Math.PI * 2) * d, nz = z + Math.sin((k / 24) * Math.PI * 2) * d;
        n.x = nx; n.z = nz;
        attempt(() => { n.x = nx; n.z = nz; });
      }
      n.x = x; n.z = z;
      for (let j = 0; j < nodes.length; j++) {
        if (j === i) continue;
        const swap = () => { const m = nodes[j], t = { x: n.x, z: n.z }; n.x = m.x; n.z = m.z; m.x = t.x; m.z = t.z; };
        swap(); attempt(swap); swap();
      }
    }
    if (!best) return;
    best.apply();
    current = best.c;
  }
}

// Verschiebt nodes direkt; Rückgabe: Indizes der verschobenen Inseln
export function resolveRoutes(nodes, routes) {
  if (nodes.length < 2 || !blockedRoutes(nodes, routes).length) return [];
  const origin = nodes.map((n) => ({ x: n.x, z: n.z }));
  const set = (list) => list.forEach((p, i) => { nodes[i].x = p.x; nodes[i].z = p.z; });
  const snapshot = () => nodes.map((n) => ({ x: n.x, z: n.z }));
  // Bestehende engere Abstände dürfen bleiben, neue Engstellen entstehen nicht
  const baseGap = nodes.map((n) => nodes.map((m) => (n === m ? 0 : Math.min(WATER_GAP, Math.max(4, gapOf(n, m))))));
  improve(nodes, routes, origin, baseGap);
  let best = { n: blockedRoutes(nodes, routes).length, pos: snapshot() };
  if (best.n) {
    // Rückfall: alle Inseln auf einen Kreis – dort liegt keine Insel zwischen zwei anderen
    const c = origin.reduce((s, p) => ({ x: s.x + p.x / nodes.length, z: s.z + p.z / nodes.length }), { x: 0, z: 0 });
    const step = (2 * Math.PI) / nodes.length;
    const R = Math.max(...nodes.map((n) => n.outerRadius));
    const need = nodes.length > 3 ? (R + SHORE + BRIDGE + CLEAR + 1) / (1 - Math.cos(step)) : 0;
    const rho = Math.max(need, (2 * R + WATER_GAP) / (2 * Math.sin(Math.min(step, Math.PI) / 2)));
    const order = nodes.map((n, i) => i).sort((i, j) => Math.atan2(origin[i].z - c.z, origin[i].x - c.x) - Math.atan2(origin[j].z - c.z, origin[j].x - c.x));
    order.forEach((i, k) => { nodes[i].x = c.x + Math.cos(k * step) * rho; nodes[i].z = c.z + Math.sin(k * step) * rho; });
    improve(nodes, routes, snapshot(), baseGap);
    const n = blockedRoutes(nodes, routes).length;
    if (n < best.n) best = { n, pos: snapshot() };
  }
  set(best.pos.map((p) => ({ x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 })));
  return nodes.map((n, i) => i).filter((i) => Math.hypot(nodes[i].x - origin[i].x, nodes[i].z - origin[i].z) > 0.05);
}
