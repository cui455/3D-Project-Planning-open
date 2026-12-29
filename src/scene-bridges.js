// Steinbrücken: Phasenbrücken zwischen Plateaus und große Handelsbrücken zwischen Inseln.
// Jede Brücke ist ein durchgehender Körper (Belag + Mauerwerk) mit echten Bögen darunter: 2 Zeichenaufrufe.
// Lokale Koordinaten: z entlang der Brücke (0 … len), x quer, y = Höhe.
import { Color, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { hash2 } from './scene-common.js';
import { Part, bevel, geometryCache } from './scene-parts.js';

const V = (x, y, z) => new Vector3(x, y, z);
const UP = V(0, 1, 0);
const DOWN = V(0, -1, 0);
const STONE = new Color('#e2d6c0');
const tone = (k, c = STONE) => c.clone().multiplyScalar(k);
const MASON = 0.85; // Texturkacheln je Welteinheit

// Mauerkrone: Steine mit gefaster Oberkante, folgen der Brückenwölbung
function capStone(part, x0, x1, z0, z1, yAt, h, col) {
  const c = 0.02;
  const ring = (x, z, dy) => V(x, yAt(z) + dy, z);
  const bot = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => ring(x, z, 0));
  const mid = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => ring(x, z, h - c));
  const top = [[x0 + c, z0 + c], [x1 - c, z0 + c], [x1 - c, z1 - c], [x0 + c, z1 - c]].map(([x, z]) => ring(x, z, h));
  const dirs = [V(0, 0, -1), V(1, 0, 0), V(0, 0, 1), V(-1, 0, 0)];
  const u = z0 * 0.37 + x0;
  const f = (pts, n, col2) => part.face(pts, { normals: n, uvs: [[u, u], [u + 0.12, u], [u + 0.12, u + 0.06], [u, u + 0.06]], colors: [col2, col2, col, col] });
  const low = col.clone().multiplyScalar(0.74);
  for (let k = 0; k < 4; k++) {
    const j = (k + 1) % 4;
    f([bot[k], bot[j], mid[j], mid[k]], dirs[k], low);
    f([mid[k], mid[j], top[j], top[k]], dirs[k].clone().add(UP).normalize(), col);
  }
  f(top, UP, col);
}

// bays: [{ z0, z1 }] = Bogenöffnungen; under(z) = Unterkante des Mauerwerks; deck(z) = Oberkante des Belags
function bridgeGeometries({ len, hw, pw, parapet, deck, under, bays, piers = [], posts, seed }) {
  const stone = new Part(), floor = new Part();
  // Stützstellen: an den Bogenansätzen dichter, dort ist die Krümmung am größten
  const zs = new Set([0, len]);
  for (const b of bays) for (let i = 0; i <= 18; i++) zs.add(+(b.z0 + (b.z1 - b.z0) * (0.5 - 0.5 * Math.cos((i / 18) * Math.PI))).toFixed(4));
  const z = [...zs].sort((a, b) => a - b);
  const inner = hw - pw;
  const slopeN = (a) => { const d = (deck(Math.min(len, a + 0.05)) - deck(Math.max(0, a - 0.05))) / (Math.min(len, a + 0.05) - Math.max(0, a - 0.05)); return V(0, 1, -d).normalize(); };

  for (let i = 0; i < z.length - 1; i++) {
    const a = z[i], b = z[i + 1];
    if (b - a < 1e-3) continue;
    // Belag in drei Streifen: zu den Brüstungen hin dunkler
    const xs = [-inner, -inner + 0.13, inner - 0.13, inner];
    const shade = [0.58, 1, 1, 0.58].map((k) => new Color(k, k, k));
    for (let k = 0; k < 3; k++) {
      const pts = [V(xs[k], deck(a), a), V(xs[k + 1], deck(a), a), V(xs[k + 1], deck(b), b), V(xs[k], deck(b), b)];
      floor.face(pts, { normals: [slopeN(a), slopeN(a), slopeN(b), slopeN(b)], uvs: pts.map((p) => [p.x * 0.55 + 0.5, p.z * 0.55]), colors: [shade[k], shade[k + 1], shade[k + 1], shade[k]] });
    }
    // Außenwand, Brüstung innen
    for (const s of [-1, 1]) {
      const wall = (x, n, lo, hi, kLo, kHi) => {
        const pts = [V(x, lo(a), a), V(x, lo(b), b), V(x, hi(b), b), V(x, hi(a), a)];
        stone.face(pts, { normals: n, uvs: pts.map((p) => [p.z * MASON, p.y * MASON]), colors: [tone(kLo), tone(kLo), tone(kHi), tone(kHi)] });
      };
      wall(s * hw, V(s, 0, 0), under, deck, 0.66, 0.92);
      wall(s * hw, V(s, 0, 0), deck, (q) => deck(q) + parapet, 0.92, 1);
      wall(s * inner, V(-s, 0, 0), deck, (q) => deck(q) + parapet, 0.6, 0.98);
    }
    // Bogenuntersicht
    const pts = [V(-hw, under(a), a), V(hw, under(a), a), V(hw, under(b), b), V(-hw, under(b), b)];
    stone.face(pts, { normals: DOWN, uvs: pts.map((p) => [p.x * MASON, p.z * MASON]), colors: pts.map(() => tone(0.55)) });
  }

  // Mauerkrone
  const n = Math.max(4, Math.round(len / 0.34));
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const z0 = (i / n) * len + 0.006, z1 = ((i + 1) / n) * len - 0.006;
    const x0 = s > 0 ? inner - 0.02 : -hw - 0.025, x1 = s > 0 ? hw + 0.025 : -inner + 0.02;
    capStone(stone, x0, x1, z0, z1, (q) => deck(q) + parapet, 0.06, tone(0.84 + hash2(i + seed, s * 3) * 0.22));
  }

  // Keilsteine entlang der Bögen, leicht vorstehend
  for (const b of bays) {
    const w = b.z1 - b.z0;
    const pt = (t) => { const q = b.z0 + w * (0.5 - 0.5 * Math.cos(t * Math.PI)); return V(0, under(q), q); };
    let arc = 0;
    for (let i = 0; i < 20; i++) arc += pt(i / 20).distanceTo(pt((i + 1) / 20));
    const m = Math.max(7, Math.round(arc / 0.24)) | 1; // ungerade: Schlussstein in der Mitte
    const h = Math.min(0.17, hw * 0.24);
    for (let i = 0; i < m; i++) {
      const p = pt(i / m), q = pt((i + 1) / m);
      const nrm = V(0, q.z - p.z, -(q.y - p.y)).normalize(); // vom Bogen weg
      const top = (k) => { const r = k.clone().addScaledVector(nrm, h * (i === (m - 1) / 2 ? 1.25 : 1)); r.y = Math.min(r.y, deck(Math.min(len, Math.max(0, r.z))) - 0.02); return r; };
      const pt2 = top(p), qt = top(q);
      const c = tone((i % 2 ? 0.86 : 1.02) + (hash2(i, seed) - 0.5) * 0.12);
      for (const s of [-1, 1]) {
        const x = s * (hw + 0.022), xi = s * (hw - 0.01);
        const at = (v, xx) => V(xx, v.y, v.z);
        const uv = [[i * 0.31, 0.1], [i * 0.31 + 0.13, 0.1], [i * 0.31 + 0.13, 0.2], [i * 0.31, 0.2]];
        stone.face([at(p, x), at(q, x), at(qt, x), at(pt2, x)], { normals: V(s, 0, 0), uvs: uv, colors: [c, c, c, c] });
        const d = c.clone().multiplyScalar(0.7);
        stone.face([at(pt2, x), at(qt, x), at(qt, xi), at(pt2, xi)], { normals: nrm, uvs: uv, colors: [d, d, d, d] });
        stone.face([at(p, x), at(q, x), at(q, xi), at(p, xi)], { normals: nrm.clone().negate(), uvs: uv, colors: [d, d, d, d] });
      }
    }
  }

  // Pfeiler mit spitzen Vorköpfen (teilen die Strömung), an der Wasserlinie dunkel und bemoost
  for (const p of piers) {
    const hz = p.half, hx = hw + 0.05, tip = hx + 0.42;
    const plan = [[-tip, 0], [-hx, -hz], [hx, -hz], [tip, 0], [hx, hz], [-hx, hz]];
    const wet = tone(0.5, new Color('#9fae86')), dry = tone(0.92);
    const levels = [[-0.95, wet], [0.02, wet], [0.3, dry], [p.top, dry]];
    let run = 0;
    for (let k = 0; k < 6; k++) {
      const [ax, az] = plan[k], [bx, bz] = plan[(k + 1) % 6];
      const l = Math.hypot(bx - ax, bz - az), nn = V(bz - az, 0, ax - bx).normalize();
      if (nn.x * (ax + bx) + nn.z * (az + bz) < 0) nn.negate();
      for (let j = 0; j < 3; j++) {
        const [y0, c0] = levels[j], [y1, c1] = levels[j + 1];
        const pts = [V(ax, y0, p.z + az), V(bx, y0, p.z + bz), V(bx, y1, p.z + bz), V(ax, y1, p.z + az)];
        stone.face(pts, { normals: nn, uvs: [[run * MASON, y0 * MASON], [(run + l) * MASON, y0 * MASON], [(run + l) * MASON, y1 * MASON], [run * MASON, y1 * MASON]], colors: [c0, c0, c1, c1] });
      }
      run += l;
    }
    for (const s of [-1, 1]) for (const e of [-1, 1]) { // Schräge Abdeckung der Vorköpfe
      const pts = [V(s * tip, p.top, p.z), V(s * hx, p.top, p.z + e * hz), V(s * (hw - 0.01), p.top + 0.34, p.z)];
      stone.face(pts, { normals: V(s * 0.6, 0.75, e * 0.35).normalize(), uvs: pts.map((q) => [q.z * 0.3, q.y * 0.3]), colors: pts.map(() => tone(1)) });
    }
  }

  // Pfosten mit Abdeckplatte
  const pwid = pw * 1.75;
  for (const q of posts) for (const s of [-1, 1]) {
    const x = s * (hw - pw / 2), y = deck(q), h = parapet + 0.12;
    stone.add(bevel(pwid, h + 0.3, pwid, 0.012), { at: [x, y + h / 2 - 0.15, q], color: tone(0.98), uv: 'box', scale: MASON });
    stone.add(bevel(pwid + 0.06, 0.055, pwid + 0.06, 0.016), { at: [x, y + h + 0.025, q], color: tone(0.88), uv: 'box', scale: 0.3 });
  }
  return { stone: stone.build(), floor: floor.build() };
}

const cache = geometryCache(80);

function bridgeMeshes(textures, geo, completed) {
  const stone = new Mesh(geo.stone, new MeshStandardMaterial({
    color: completed ? '#eef4e6' : '#ffffff', vertexColors: true, map: textures.masonryMap, normalMap: textures.masonryNormal, roughness: 0.96,
  }));
  const floor = new Mesh(geo.floor, new MeshStandardMaterial({
    color: completed ? '#a9cf9c' : '#e2d9c8', vertexColors: true,
    map: textures.cobbleMap, normalMap: textures.cobbleNormal, roughnessMap: textures.cobbleRough, roughness: 1.0,
  }));
  stone.castShadow = true;
  floor.castShadow = true;
  for (const m of [stone, floor]) {
    m.receiveShadow = true;
    m.raycast = () => {}; // Klicks gehen an Plateau bzw. Insel dahinter
  }
  return [stone, floor];
}

// Brücke zwischen zwei Plateaus; yA/yB = Belagshöhe an den Enden, completed = grünlicher Belag
export function buildPhaseBridge(textures, { len, yA, yB, completed }) {
  const geo = cache.get(['p', len.toFixed(3), yA.toFixed(3), yB.toFixed(3)].join('|'), () => {
    const rise = Math.min(0.42, len * 0.08);
    const deck = (z) => yA + (yB - yA) * (z / len) + Math.sin((z / len) * Math.PI) * rise;
    // Flacher Bogen: in der Mitte schlank, zu den Plateaus hin kräftig
    const under = (z) => deck(z) - 0.22 - 0.75 * Math.pow(Math.abs((2 * z) / len - 1), 2.4);
    return bridgeGeometries({ len, hw: 0.47, pw: 0.1, parapet: 0.2, deck, under, bays: [{ z0: 0, z1: len }], posts: [0.09, len - 0.09], seed: len });
  });
  return bridgeMeshes(textures, geo, completed);
}

// Handelsbrücke über das Wasser; deck(z) = Belagshöhe, peak nur für den Zwischenspeicher
export function buildTradeBridge(textures, { len, deck, peak }) {
  const geo = cache.get(['t', len.toFixed(3), peak.toFixed(3)].join('|'), () => {
    const count = Math.max(2, Math.min(6, Math.round(len / 5)));
    const bay = len / count, half = 0.42, spring = 0.3;
    const bays = [], piers = [], posts = [];
    for (let k = 0; k <= count; k++) {
      if (k < count) bays.push({ z0: k * bay + half, z1: (k + 1) * bay - half });
      piers.push({ z: k * bay, half, top: spring + 0.08 });
      posts.push(k === 0 ? 0.16 : (k === count ? len - 0.16 : k * bay));
    }
    const under = (z) => {
      const b = bays.find((q) => z > q.z0 && z < q.z1);
      if (!b) return spring;
      const v = (2 * (z - b.z0)) / (b.z1 - b.z0) - 1;
      return spring + Math.max(0.05, deck(z) - 0.42 - spring) * Math.sqrt(Math.max(0, 1 - v * v));
    };
    return bridgeGeometries({ len, hw: 0.86, pw: 0.18, parapet: 0.32, deck, under, bays, piers, posts, seed: len });
  });
  const g = new Group();
  g.add(...bridgeMeshes(textures, geo, false));
  // Leuchtband im Belag zeigt die Verbindung an
  const strip = new Mesh(cache.get(['s', len.toFixed(3), peak.toFixed(3)].join('|'), () => {
    const part = new Part(), n = 36, w = new Color('#ffffff');
    for (let i = 0; i < n; i++) {
      const a = (i / n) * len, b = ((i + 1) / n) * len;
      part.face([V(-0.09, deck(a) + 0.018, a), V(0.09, deck(a) + 0.018, a), V(0.09, deck(b) + 0.018, b), V(-0.09, deck(b) + 0.018, b)], { normals: UP, uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], colors: [w, w, w, w] });
    }
    return { strip: part.build() };
  }).strip, new MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 1.05, roughness: 0.3 }));
  strip.userData = { isBridgeFloorRoute: true };
  strip.raycast = () => {};
  g.add(strip);
  return g;
}
