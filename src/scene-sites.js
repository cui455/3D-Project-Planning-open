// Baustelle (In Arbeit), Bauplatz (Offen), Ruine (Entfallen) und Meilenstein: zusammengefasste, geteilte Geometrien, je ≤ 5 Zeichenaufrufe.
// Die Baustelle ist der Rohbau des fertigen Hauses (scene-house.js) mit gleichem Grundriss.
import {
  BoxGeometry, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, LOD, Mesh, MeshStandardMaterial,
  OctahedronGeometry, SphereGeometry,
} from 'three';
import { hash2 } from './scene-common.js';
import { contactShadow } from './scene-house.js';
import { Part, bevel } from './scene-parts.js';

const H = 0.52;           // halbe Kantenlänge wie beim Haus
const BASE = 0.16;
const EAVE = 0.94;
const PITCH = 0.74;
const TAN = Math.tan(PITCH);
const LOD_DISTANCE = 42;
const FRESH = '#d9a566';  // frisches Bauholz
const OLD = '#a9763f';

const lit = (hex, k) => new Color(hex).multiplyScalar(k);

// Werkzeugkasten für Holz und Stein in zwei Detailstufen
function tools(fine) {
  const stone = new Part(), wood = new Part(), accent = new Part();
  const box = (w, h, d, r) => (fine ? bevel(w, h, d, r) : new BoxGeometry(w, h, d));
  return {
    stone, wood, accent, fine,
    block: (w, h, d, at, color = '#d8cdb9', rot, r = 0.012) => stone.add(box(w, h, d, r), { at, rot, color, uv: 'box', scale: 1.5 }),
    beam: (w, h, d, at, color = FRESH, rot, r = 0.006) => wood.add(box(w, h, d, r), { at, rot, color, uv: 'grain', scale: 1.6 }),
    pole: (r, h, at, color = OLD, rot) => wood.add(new CylinderGeometry(r, r, h, fine ? 7 : 4), { at, rot, color }),
    flat: (geo, at, color, rot) => wood.add(geo, { at, rot, color }),
    mark: (w, h, d, at, rot) => accent.add(new BoxGeometry(w, h, d), { at, rot }),
    build: () => ({ stone: stone.build(), wood: wood.build(), accent: accent.build() }),
  };
}

// Schütthaufen: flache Kuppe mit unruhiger Oberfläche
function heap(r, h, seed) {
  const g = new SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (hash2(Math.round(x * 50) + seed, Math.round(z * 50)) - 0.5) * 0.14;
    p.setXYZ(i, x * r * k, Math.pow(y, 1.5) * h * k, z * r * k);
  }
  g.computeVertexNormals();
  return g;
}

function siteGeometry(fine, variant) {
  const t = tools(fine);
  // Sockel und Estrich
  t.block(H * 2 + 0.1, BASE, H * 2 + 0.1, [0, BASE / 2, 0], '#cfc5b3', undefined, 0.02);
  t.flat(new BoxGeometry(0.82, 0.012, 0.82), [0, BASE + 0.006, 0], '#a89c88');

  // Halbfertige Mauern: Wandstücke mit abgetreppter Krone aus einzelnen Steinen
  const T = 0.12, m = H - T / 2;
  const run = (side, a, b, h0, h1) => { // Wandstück von a bis b, Höhe steigt von h0 nach h1
    const n = Math.max(1, Math.round((b - a) / 0.15)), w = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const top = BASE + Math.round((h0 + (h1 - h0) * ((i + 0.5) / n)) / 0.09) * 0.09;
      const c = a + (i + 0.5) * w;
      const at = (y) => (side === 'x-' ? [-m, y, c] : side === 'x+' ? [m, y, c] : side === 'z-' ? [c, y, -m] : [c, y, m]);
      const alongX = side[0] === 'z';
      const body = top - 0.09 - BASE;
      const k = 0.9 + hash2(i + variant * 7, a * 9 + side.charCodeAt(1)) * 0.16;
      if (body > 0.01) t.stone.add(new BoxGeometry(alongX ? w : T, body, alongX ? T : w), { at: at(BASE + body / 2), color: '#dccfb9', uv: 'box', scale: 1.5, shade: (x, y) => 0.72 + 0.28 * Math.min(1, (y - BASE) / 0.3) });
      t.block((alongX ? w : T) - 0.008, 0.088, (alongX ? T : w) - 0.008, at(top - 0.045), lit('#e4d8c3', k));
    }
  };
  run('z-', -H, -0.13, 0.76, 0.76); run('z-', 0.13, H, 0.76, variant ? 0.5 : 0.72);
  run('z-', -0.13, 0.13, 0.27, 0.27);
  run('x-', -H + T, -0.12, 0.76, 0.76); run('x-', -0.12, 0.12, 0.27, 0.27); run('x-', 0.12, H - T, 0.7, 0.54);
  run('x+', -H + T, H - T, variant ? 0.6 : 0.72, 0.22);
  run('z+', -H, -0.13, 0.56, 0.36); run('z+', 0.13, H, 0.27, 0.2);
  // Fensterstürze
  t.beam(0.4, 0.07, T + 0.02, [0, BASE + 0.7, -m], OLD);
  t.beam(T + 0.02, 0.07, 0.38, [-m, BASE + 0.7, 0], OLD);
  // Türrahmen
  for (const s of [-1, 1]) t.beam(0.045, 0.52, 0.06, [s * 0.125, BASE + 0.26, m]);
  t.beam(0.36, 0.055, 0.07, [0, BASE + 0.53, m]);

  // Dachstuhl: Eckständer, Rähme, vier Sparrenpaare, First, erste Dachlatten
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) t.beam(0.06, EAVE - BASE, 0.06, [x * (H - 0.17), (EAVE + BASE) / 2, z * (H - 0.17)]);
    t.beam(0.07, 0.07, 1.12, [x * (H - 0.03), EAVE - 0.02, 0]);
  }
  const l = (H + 0.1) / Math.cos(PITCH), mid = (H + 0.1) / 2, peak = EAVE + H * TAN;
  for (const z of [-0.47, -0.16, 0.16, 0.47]) {
    for (const s of [-1, 1]) t.beam(l, 0.06, 0.05, [s * mid, peak - mid * TAN, z], FRESH, [0, 0, -s * PITCH]);
    t.beam(H * 2, 0.055, 0.045, [0, EAVE + 0.03, z]);
    if (fine) t.beam(0.42, 0.04, 0.03, [0, EAVE + 0.27, z + 0.035]);
  }
  t.beam(0.055, 0.08, 1.16, [0, peak + 0.01, 0], OLD);
  const laths = fine ? 5 : 3;
  for (let i = 0; i < laths; i++) {
    const x = (H + 0.06) - i * (0.5 / laths);
    const len = i < laths - 1 ? 1.12 : 0.7;
    t.beam(0.035, 0.022, len, [-x, peak - x * TAN + 0.05, (len - 1.12) / 2], '#e3b87c', [0, 0, PITCH]);
  }

  // Gerüst an der linken Seite, mit Bohlenlagen, Geländer, Strebe und Leiter
  for (const x of [-0.7, -0.94]) for (const z of [-0.52, 0, 0.52]) t.pole(0.019, x < -0.9 ? 1.32 : 1.0, [x, x < -0.9 ? 0.66 : 0.5, z]);
  for (const y of [0.48, 0.94]) {
    for (const z of [-0.52, 0, 0.52]) t.pole(0.014, 0.32, [-0.82, y - 0.025, z], OLD, [0, 0, Math.PI / 2]);
    for (let k = 0; k < 3; k++) t.beam(0.075, 0.022, 1.2 - (k === 1 ? 0.07 : 0), [-0.9 + k * 0.08, y, k === 1 ? 0.02 : 0], lit('#cf9f64', 0.9 + k * 0.07));
  }
  t.pole(0.013, 1.12, [-0.94, 1.27, 0], OLD, [Math.PI / 2, 0, 0]);
  t.pole(0.013, 1.32, [-0.955, 0.7, 0], OLD, [0.86, 0, 0]);
  for (const x of [-0.06, 0.06]) t.pole(0.012, 1.12, [-0.82 + x, 0.52, 0.68], '#c08a50', [-0.2, 0, 0]);
  if (fine) for (let k = 0; k < 7; k++) {
    const y = 0.14 + k * 0.135;
    t.pole(0.009, 0.12, [-0.82, y, 0.68 - (y - 0.52) * 0.203], '#c08a50', [0, 0, Math.PI / 2]);
  }

  // Ziegelstapel auf Palette
  t.beam(0.4, 0.035, 0.32, [0.82, 0.06, 0.4], OLD);
  const layers = 4;
  if (fine) {
    for (let y = 0; y < layers; y++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      if (y === layers - 1 && (a + b * 2 + variant) % 3 === 0) continue;
      t.flat(new BoxGeometry(0.108, 0.05, 0.086), [0.82 + (a - 1) * 0.116, 0.105 + y * 0.055, 0.4 + (b - 1) * 0.094], lit('#c0623f', 0.8 + hash2(a + y * 3, b + variant) * 0.38), [0, (hash2(y, a + b) - 0.5) * 0.08, 0]);
    }
  } else t.flat(new BoxGeometry(0.34, 0.2, 0.28), [0.82, 0.18, 0.4], '#b9603f');
  // Sandhaufen mit Schaufel
  t.flat(heap(0.24, 0.17, variant), [0.84, 0.03, -0.06], '#ecd5a0');
  t.pole(0.011, 0.44, [0.86, 0.3, -0.06], '#8a5a34', [0.25, 0, -0.3]);
  if (fine) {
    t.flat(new BoxGeometry(0.09, 0.11, 0.012), [0.79, 0.1, -0.115], '#6d7780', [0.25, 0, -0.3]);
    // Mörteleimer und Bretterstapel vor dem Haus
    t.flat(new CylinderGeometry(0.06, 0.045, 0.1, 10), [0.36, 0.09, 0.74], '#59636c');
    t.flat(new CylinderGeometry(0.052, 0.052, 0.01, 10), [0.36, 0.138, 0.74], '#c9c0b0');
    for (let k = 0; k < 4; k++) t.beam(0.5, 0.024, 0.075, [-0.3 + (k % 2) * 0.03, 0.055 + Math.floor(k / 2) * 0.027, 0.7 + (k % 2) * 0.085], lit(FRESH, 0.9 + k * 0.06), [0, 0.06 * (k - 1), 0]);
  }

  // Termin-/Statusfarbe: Geländerbohlen am Gerüst und umlaufendes Band am Sockel
  t.mark(0.02, 0.1, 1.2, [-0.965, 1.13, 0]);
  t.mark(0.02, 0.1, 1.2, [-0.965, 0.64, 0]);
  const e = H + 0.056;
  t.mark(e * 2, 0.05, 0.016, [0, 0.115, e]); t.mark(e * 2, 0.05, 0.016, [0, 0.115, -e]);
  t.mark(0.016, 0.05, e * 2, [e, 0.115, 0]); t.mark(0.016, 0.05, e * 2, [-e, 0.115, 0]);
  return t.build();
}

function plotGeometry(fine, variant) {
  const t = tools(fine);
  // Ausgehobenes Erdreich, darin der Fundamentring aus Naturstein
  t.flat(new CylinderGeometry(1.0, 1.03, 0.05, 4, 1).rotateY(Math.PI / 4), [0, 0.045, 0], '#a3825a');
  const n = 6, w = 1.04 / n;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const c = -0.52 + (i + 0.5) * w, k = 0.86 + hash2(i + variant * 5, s) * 0.2;
    if (!(s > 0 && (i === 2 || i === 3))) t.block(w - 0.01, 0.11, 0.13, [c, 0.115, s * 0.455], lit('#d8cdb9', k));
    if (i > 0 && i < n - 1) t.block(0.13, 0.11, w - 0.01, [s * 0.455, 0.115, c], lit('#d2c6b1', k));
  }
  t.flat(new BoxGeometry(0.8, 0.02, 0.8), [0, 0.078, 0], '#d9c49a');
  if (fine) for (let i = 0; i < 26; i++) { // Kies
    const x = (hash2(i, variant) - 0.5) * 0.72, z = (hash2(variant + 3, i) - 0.5) * 0.72;
    t.flat(new IcosahedronGeometry(0.014 + hash2(i, 8) * 0.016, 0), [x, 0.09, z], lit('#cbbfa8', 0.75 + hash2(i, 2) * 0.4), [i, i, 0]);
  }
  t.flat(heap(0.19, 0.13, variant + 4), [-0.14, 0.08, 0.02], '#ecd5a0');

  // Schnurgerüst: Eckböcke mit gespannter Schnur
  const c = 0.66;
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    for (const [dx, dz] of [[0, 0], [-0.17, 0], [0, -0.17]]) t.beam(0.036, 0.4, 0.036, [x * (c + dx), 0.2, z * (c + dz)], OLD);
    t.beam(0.23, 0.04, 0.016, [x * (c - 0.085), 0.36, z * (c + 0.024)]);
    t.beam(0.016, 0.04, 0.23, [x * (c + 0.024), 0.36, z * (c - 0.085)]);
  }
  for (const s of [-1, 1]) {
    t.flat(new BoxGeometry(c * 2, 0.011, 0.011), [0, 0.385, s * 0.52], '#fffbf0');
    t.flat(new BoxGeometry(0.011, 0.011, c * 2), [s * 0.52, 0.385, 0], '#fffbf0');
  }
  // Bretterstapel und Spaten
  for (let k = 0; k < (fine ? 6 : 2); k++) t.beam(0.07, fine ? 0.024 : 0.07, 0.56, [0.2 + (k % 3) * 0.078, 0.1 + Math.floor(k / 3) * 0.028, 0.02 + (k % 2) * 0.02], lit(FRESH, 0.88 + hash2(k, 3) * 0.2), [0, 0.12, 0]);
  t.pole(0.012, 0.4, [-0.17, 0.33, 0.0], '#8a5a34', [0.12, 0, 0.14]);
  if (fine) t.pole(0.011, 0.09, [-0.198, 0.53, 0.024], '#8a5a34', [0, 0, Math.PI / 2]);

  // Termin-/Statusfarbe: flacher Rahmen und Wimpel an den Ecken
  for (const s of [-1, 1]) {
    t.mark(1.46, 0.035, 0.05, [0, 0.055, s * 0.73]);
    t.mark(0.05, 0.035, 1.41, [s * 0.73, 0.055, 0]);
    for (const z of [-1, 1]) t.mark(0.044, 0.06, 0.044, [s * c, 0.415, z * c]);
  }
  return t.build();
}

// Ruine: gleicher Grundriss wie das Haus, eingefallene Mauern, geborstene Balken, Gestrüpp
function ruinGeometry(fine, variant) {
  const t = tools(fine);
  t.block(H * 2 + 0.1, 0.1, H * 2 + 0.1, [0, 0.05, 0], '#b9b9b4', undefined, 0.025);
  const T = 0.13, m = H - T / 2, course = 0.095;
  // Mauerkrone fällt von einer stehenden Ecke zu den Seiten ab; jeder Stein einzeln, leicht verrückt
  const run = (alongX, fixed, heights) => {
    const w = (H * 2) / heights.length;
    heights.forEach((rows, i) => {
      for (let k = 0; k < rows; k++) {
        const c = -H + (i + 0.5) * w, h = hash2(i + k * 5 + variant, fixed * 9 + (alongX ? 2 : 4)), top = k === rows - 1;
        const dx = top ? (h - 0.5) * 0.04 : 0, at = [alongX ? c + dx : fixed, 0.1 + (k + 0.5) * course, alongX ? fixed : c + dx];
        const mossy = top || k === 0 ? 0.35 * hash2(k, i + variant) + 0.1 : 0;
        t.block((alongX ? w : T) - 0.006, course - 0.006, (alongX ? T : w) - 0.006, at, lit('#c3c4c1', 0.78 + h * 0.3).lerp(new Color('#7f9068'), mossy), [0, top ? (h - 0.5) * 0.22 : 0, 0], 0.014);
      }
    });
  };
  run(true, -m, variant ? [7, 6, 4, 3, 3, 2, 1] : [6, 7, 5, 3, 1, 1, 2]);
  run(false, -m, variant ? [7, 5, 4, 2, 2, 1, 1] : [6, 5, 3, 3, 2, 1, 1]);
  run(false, m, [2, 1, 1, 0, 0, 1, 2]);
  run(true, m, [1, 2, 0, 0, 0, 1, 2]);
  // Herabgefallene Steine
  for (let i = 0; i < (fine ? 15 : 7); i++) {
    const a = i * 2.4 + variant, r = 0.18 + hash2(i, variant + 2) * 0.58, s = 0.07 + hash2(variant, i) * 0.07;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, inside = Math.max(Math.abs(x), Math.abs(z)) < H;
    t.block(s * 1.4, s * 0.8, s, [x, (inside ? 0.1 : 0.03) + s * 0.34, z], lit('#b4b6b4', 0.75 + hash2(i, 6) * 0.35), [hash2(i, 1) - 0.5, i, (hash2(i, 2) - 0.5) * 0.8], 0.016);
  }
  // Morsche Balken, noch an die Ecke gelehnt
  const GREY = '#8d867c';
  t.beam(0.055, 1.05, 0.055, [-0.13, 0.5, -0.2], GREY, [0.35, 0, 0.62]);
  t.beam(0.05, 0.8, 0.05, [0.2, 0.17, 0.12], lit(GREY, 0.85), [1.42, 0.5, 0.3]);
  t.beam(0.05, 0.62, 0.05, [0.02, 0.15, 0.28], lit(GREY, 1.1), [1.52, 0, -0.9]);
  // Sträucher und Ranken
  const bush = (x, y, z, r, c) => {
    const g = new IcosahedronGeometry(r, fine ? 2 : 1), p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)], k = 1 + (hash2(Math.round(v[0] * 900), Math.round(v[1] * 900) * 3 + Math.round(v[2] * 900) * 7) - 0.5) * 0.4;
      p.setXYZ(i, v[0] * k, v[1] * k * 0.8, v[2] * k);
      n.setXYZ(i, v[0] / r, v[1] / r, v[2] / r);
    }
    t.wood.add(g, { at: [x, y, z], color: c, shade: (px, py, pz) => (0.5 + 0.6 * Math.min(1, Math.max(0, (py - y + r) / (2 * r)))) * (0.7 + hash2(Math.round(px * 900), Math.round(py * 900) * 3 + Math.round(pz * 900) * 7) * 0.6) });
  };
  bush(0.36, 0.14, -0.3, 0.14, '#86a058'); bush(0.24, 0.12, -0.36, 0.1, '#9aac66');
  bush(-0.62, 0.07, 0.36, 0.13, '#7e9a52'); bush(-0.36, 0.13, 0.3, 0.09, '#9aac66'); bush(0.62, 0.05, 0.5, 0.1, '#86a058');
  if (fine) for (let k = 0; k < 9; k++) bush(-H - 0.015, 0.1 + k * 0.055, -0.4 + Math.sin(k * 1.1) * 0.07 + k * 0.012, 0.045 - k * 0.002, k % 2 ? '#7c9650' : '#98aa64');
  return { stone: t.stone.build(), wood: t.wood.build() };
}

// Facettierte Form mit scharfen Kanten
function facet(geo) {
  const g = geo.toNonIndexed();
  geo.dispose();
  g.computeVertexNormals();
  return g;
}

function milestoneGeometry() {
  const t = tools(true);
  const gold = t.accent;
  const Q = Math.PI / 4;
  // Dreistufiger achteckiger Sockel
  for (const [r, y, h, k] of [[0.7, 0.07, 0.13, 0.86], [0.55, 0.185, 0.11, 0.95], [0.42, 0.29, 0.11, 1.02]]) {
    t.stone.add(facet(new CylinderGeometry(r - 0.02, r, h, 8, 1).rotateY(Math.PI / 8)), { at: [0, y, 0], color: lit('#e4dccb', k), uv: 'box', scale: 1.2, shade: (x, yy) => (yy < y ? 0.74 : 1) });
  }
  // Postament mit Goldtafeln, darüber der Obelisk
  t.block(0.42, 0.24, 0.42, [0, 0.46, 0], '#ece4d4', undefined, 0.018);
  t.block(0.48, 0.05, 0.48, [0, 0.6, 0], '#f4ecdc', undefined, 0.016);
  t.stone.add(facet(new CylinderGeometry(0.12, 0.205, 0.72, 4, 1).rotateY(Q)), { at: [0, 0.985, 0], color: '#fbf1dc', uv: 'box', scale: 0.35, shade: (x, y) => 0.82 + 0.2 * (y - 0.62) });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2, s = Math.sin(a), c = Math.cos(a);
    gold.add(bevel(0.24, 0.13, 0.016, 0.006), { at: [s * 0.213, 0.46, c * 0.213], rot: [0, a, 0] });
    gold.add(new OctahedronGeometry(0.045, 0), { at: [s * 0.124, 0.92, c * 0.124] }); // Rauten am Schaft
  }
  gold.add(facet(new CylinderGeometry(0.21, 0.215, 0.035, 4, 1).rotateY(Q)), { at: [0, 0.645, 0] });
  gold.add(facet(new CylinderGeometry(0.135, 0.135, 0.04, 4, 1).rotateY(Q)), { at: [0, 1.35, 0] });
  gold.add(facet(new ConeGeometry(0.122, 0.17, 4, 1).rotateY(Q)), { at: [0, 1.455, 0] });
  // Blumenpolster auf der untersten Stufe
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, x = Math.cos(a) * 0.61, z = Math.sin(a) * 0.61;
    t.stone.add(new IcosahedronGeometry(0.05, 1), { at: [x, 0.145, z], color: k % 2 ? '#6fa64c' : '#5b9440' });
    t.stone.add(new IcosahedronGeometry(0.018, 0), { at: [x * 1.03, 0.198, z * 1.03], color: k % 2 ? '#ffd9e6' : '#fff6dc' });
  }
  // Schwebender Kristall: schlanker Doppelkegel
  const crystal = new Part().add(facet(new ConeGeometry(0.17, 0.27, 6, 1)), { at: [0, 0.135, 0] })
    .add(facet(new ConeGeometry(0.17, 0.19, 6, 1).rotateX(Math.PI)), { at: [0, -0.095, 0] }).build();
  return { stone: t.stone.build(), gold: gold.build(), crystal };
}

const cache = new Map();
const cached = (key, build) => { if (!cache.has(key)) cache.set(key, build()); return cache.get(key); };

const accentMaterial = (color) => new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.55 });

function build(textures, near, far, color, shadowScale) {
  const g = new Group();
  const mats = {
    stone: new MeshStandardMaterial({ vertexColors: true, map: textures.masonryMap, normalMap: textures.masonryNormal, roughness: 0.95 }),
    wood: new MeshStandardMaterial({ vertexColors: true, map: textures.woodMap, normalMap: textures.woodNormal, roughness: 0.85 }),
    ...(color ? { accent: accentMaterial(color) } : {}),
  };
  const level = (geo) => {
    const l = new Group();
    for (const k of Object.keys(geo)) {
      const m = new Mesh(geo[k], mats[k]);
      m.castShadow = k !== 'accent';
      m.receiveShadow = true;
      l.add(m);
    }
    return l;
  };
  const lod = new LOD();
  lod.addLevel(level(near), 0);
  lod.addLevel(level(far), LOD_DISTANCE, 0.08);
  const shadow = contactShadow();
  shadow.scale.setScalar(shadowScale);
  g.add(shadow, lod);
  return g;
}

export function buildSite(textures, index, color) {
  const v = index % 2;
  return build(textures, cached('site-near' + v, () => siteGeometry(true, v)), cached('site-far' + v, () => siteGeometry(false, v)), color, 1.08);
}

export function buildPlot(textures, index, color) {
  const v = index % 2;
  return build(textures, cached('plot-near' + v, () => plotGeometry(true, v)), cached('plot-far' + v, () => plotGeometry(false, v)), color, 1.16);
}

export function buildRuin(textures, index) {
  const v = index % 2;
  return build(textures, cached('ruin-near' + v, () => ruinGeometry(true, v)), cached('ruin-far' + v, () => ruinGeometry(false, v)), null, 1.04);
}

// Liefert zusätzlich den schwebenden Kristall (wird in der Bildschleife gedreht)
export function buildMilestone(textures) {
  const geo = cached('milestone', milestoneGeometry);
  const group = new Group();
  const add = (g, mat) => { const m = new Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; group.add(m); return m; };
  const shadow = contactShadow();
  shadow.scale.setScalar(1.05);
  group.add(shadow);
  add(geo.stone, new MeshStandardMaterial({ vertexColors: true, map: textures.masonryMap, normalMap: textures.masonryNormal, roughness: 0.8 }));
  add(geo.gold, new MeshStandardMaterial({ color: '#f0b94a', emissive: '#8a5a10', emissiveIntensity: 0.35, roughness: 0.26, metalness: 0.75 }));
  const crystal = add(geo.crystal, new MeshStandardMaterial({ color: '#ffe9a8', emissive: '#e08a12', emissiveIntensity: 0.55, roughness: 0.12, metalness: 0.25 }));
  crystal.position.y = MILESTONE_CRYSTAL_Y;
  crystal.userData = { isMilestoneDiamond: true };
  return { group, crystal };
}
export const MILESTONE_CRYSTAL_Y = 1.88;
