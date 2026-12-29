// Küste: Leuchtturm in Projektfarbe, Anlegesteg, Segelboot und Holzsteg zur Nebeninsel.
// Leuchtturm und Boot teilen sich ihre Formen über alle Inseln; Stege werden je Länge zwischengespeichert.
import {
  BoxGeometry, Color, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, LOD, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { WATER_Y, hash2 } from './scene-common.js';
import { Part, bevel, geometryCache, lathe } from './scene-parts.js';

const V = (x, y, z) => new Vector3(x, y, z);
const LOD_DISTANCE = 60;
const IRON = '#363a40';
const PLANK = '#b98a5a';
const POST = '#80593a';
const lit = (hex, k) => new Color(hex).multiplyScalar(k);

// ---------- Leuchtturm ----------
const Y0 = 1.04, TOWER_H = 4.9, GALLERY = Y0 + TOWER_H;
export const LIGHTHOUSE_TOP = GALLERY + 0.92; // Unterkante der Kuppel, Bezug für die Projektfahne
const rAt = (y) => 0.41 + 0.21 * Math.pow(1 - (y - Y0) / TOWER_H, 1.25);

function lighthouseGeometry(fine) {
  const stone = new Part(), white = new Part(), accent = new Part(), trim = new Part(), glow = new Part(), glass = new Part();
  const segs = fine ? 28 : 14;
  const box = (w, h, d, r) => (fine ? bevel(w, h, d, r) : new BoxGeometry(w, h, d));

  // Gemauertes Podest in zwei Stufen, umgeben von Uferfelsen
  const foot = (y) => 0.55 + 0.45 * Math.min(1, Math.max(0, (y + 0.05) / 0.4));
  lathe(stone, [[1.26, -0.45], [1.13, 0.42]], { segs, color: '#d9cdb8', tiles: 7, scale: 0.9, shade: foot });
  lathe(stone, [[1.13, 0.42], [1.19, 0.42], [1.19, 0.5], [1.16, 0.53], [0.8, 0.53]], { segs, color: '#e2d8c6', tiles: 5, scale: 0.4 });
  lathe(stone, [[0.92, 0.5], [0.88, 0.78], [0.92, 0.78], [0.92, 0.83], [0.89, 0.86], [0.6, 0.86]], { segs, color: '#ddd2be', tiles: 6, scale: 0.9 });
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + hash2(i, 3) * 0.3, s = 0.2 + hash2(i, 7) * 0.17;
    const g = new IcosahedronGeometry(s, fine ? 1 : 0), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const f = 1 + (hash2(Math.round(p.getX(k) * 500) + i, Math.round(p.getY(k) * 500) * 3 + Math.round(p.getZ(k) * 500) * 7) - 0.5) * 0.3;
      p.setXYZ(k, p.getX(k) * f * 1.15, p.getY(k) * f * 0.8, p.getZ(k) * f);
    }
    g.computeVertexNormals();
    stone.add(g, { at: [Math.cos(a) * 1.25, 0.1 + hash2(i, 9) * 0.1, Math.sin(a) * 1.25], rot: [0, i, 0], color: lit('#cfc4b0', 0.75 + hash2(i, 5) * 0.3), uv: 'box', scale: 0.3 });
  }
  // Treppe zur Tür (Blickrichtung +z)
  for (let k = 0; k < 3; k++) stone.add(box(0.46, 0.11 * (3 - k), 0.13, 0.014), { at: [0, 0.53 + 0.055 * (3 - k), 0.93 + k * 0.12], color: lit('#e0d6c4', 1 - k * 0.05), uv: 'box', scale: 1.2 });

  // Turm: leicht geschwungen, Streifen in Projektfarbe stehen minimal vor
  lathe(accent, [[0.76, 0.86], [0.74, 0.98], [0.67, 1.04], [0.6, 1.05]], { segs });
  const bands = [[1.04, 1.9, 0], [1.9, 2.62, 1], [2.62, 3.45, 0], [3.45, 4.17, 1], [4.17, 4.95, 0], [4.95, 5.57, 1], [5.57, GALLERY, 0]];
  const wear = (y) => 0.86 + 0.14 * Math.min(1, (y - Y0) / 0.7) - (y > GALLERY - 0.2 ? 0.14 : 0);
  for (const [a, b, colored] of bands) {
    const o = colored ? 0.012 : 0, steps = fine ? 3 : 1, prof = [];
    for (let i = 0; i <= steps; i++) { const y = a + ((b - a) * i) / steps; prof.push([rAt(y) + o, y]); }
    if (colored) { prof.unshift([rAt(a), a]); prof.push([rAt(b), b]); }
    lathe(colored ? accent : white, prof, { segs, tiles: 3, scale: 0.8, shade: wear });
  }

  // Tür mit Rundbogen und Steingewände
  const dz = rAt(1.2);
  stone.add(box(0.4, 0.6, 0.12, 0.012), { at: [0, 1.14, dz + 0.01], color: '#e6dccb', uv: 'box', scale: 1.4 });
  stone.add(new CylinderGeometry(0.2, 0.2, 0.12, fine ? 18 : 10), { at: [0, 1.44, dz + 0.01], rot: [Math.PI / 2, 0, 0], color: '#e6dccb', uv: 'box', scale: 1.4 });
  trim.add(box(0.27, 0.56, 0.05, 0.008), { at: [0, 1.14, dz + 0.06], color: '#7b5335', uv: 'grain', scale: 1.6 });
  trim.add(new CylinderGeometry(0.135, 0.135, 0.05, fine ? 16 : 10), { at: [0, 1.42, dz + 0.06], rot: [Math.PI / 2, 0, 0], color: '#7b5335' });
  if (fine) {
    for (const x of [-0.067, 0, 0.067]) trim.add(new BoxGeometry(0.008, 0.62, 0.006), { at: [x, 1.18, dz + 0.086], color: '#4b3020' });
    for (const y of [0.98, 1.36]) trim.add(new BoxGeometry(0.24, 0.022, 0.01), { at: [0, y, dz + 0.089], color: IRON });
    trim.add(new IcosahedronGeometry(0.017, 1), { at: [0.09, 1.16, dz + 0.095], color: '#d8b36a' });
  }
  // Fenster rundum entlang der Wendeltreppe
  for (const [y, a] of [[2.2, 0.55], [2.95, 2.1], [3.05, -0.75], [3.8, 0.25], [4.5, -1.5], [4.6, 1.3]]) {
    const r = rAt(y), at = (o, dy = 0) => ({ at: [Math.sin(a) * (r + o), y + dy, Math.cos(a) * (r + o)], rot: [0, a, 0] });
    stone.add(box(0.2, 0.31, 0.05, 0.01), { ...at(0.0), color: '#eee6d8', uv: 'box', scale: 1.4 });
    stone.add(box(0.25, 0.035, 0.08, 0.008), { ...at(0.015, -0.165), color: '#d8cebc' });
    glow.add(new BoxGeometry(0.13, 0.24, 0.012), { ...at(0.024), color: '#c98b3c' });
    trim.add(new BoxGeometry(0.014, 0.24, 0.014), { ...at(0.03), color: '#f6f1e6' });
    trim.add(new BoxGeometry(0.13, 0.014, 0.014), { ...at(0.03), color: '#f6f1e6' });
  }

  // Galerie: Kragprofil, Konsolen, Plattform, Geländer
  lathe(accent, [[rAt(GALLERY), GALLERY - 0.16], [0.47, GALLERY - 0.1], [0.5, GALLERY - 0.02], [0.72, GALLERY], [0.77, GALLERY + 0.03], [0.77, GALLERY + 0.1], [0.74, GALLERY + 0.12], [0.3, GALLERY + 0.12]], { segs, shade: (y) => (y < GALLERY + 0.01 ? 0.72 : 1) });
  const n = fine ? 12 : 6;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    trim.add(new BoxGeometry(0.2, 0.05, 0.045), { at: [Math.cos(a) * 0.57, GALLERY - 0.07, Math.sin(a) * 0.57], rot: [0, -a, 0.55], color: IRON });
  }
  const posts = fine ? 18 : 9;
  for (let k = 0; k < posts; k++) {
    const a = (k / posts) * Math.PI * 2, x = Math.cos(a) * 0.71, z = Math.sin(a) * 0.71;
    trim.add(new CylinderGeometry(0.013, 0.015, 0.42, fine ? 6 : 3), { at: [x, GALLERY + 0.33, z], color: IRON });
    if (fine) trim.add(new IcosahedronGeometry(0.024, 0), { at: [x, GALLERY + 0.555, z], color: IRON });
  }
  for (const [y, r] of [[0.52, 0.02], [0.38, 0.011], [0.25, 0.011]]) trim.add(new TorusGeometry(0.71, r, fine ? 6 : 3, segs), { at: [0, GALLERY + y, 0], rot: [Math.PI / 2, 0, 0], color: IRON });

  // Laterne mit Linse, Sprossen und Kuppel
  const L0 = GALLERY + 0.12, L1 = LIGHTHOUSE_TOP;
  lathe(trim, [[0.43, L0], [0.43, L0 + 0.13], [0.4, L0 + 0.16], [0.2, L0 + 0.16]], { segs, color: '#4a4f56' });
  lathe(glass, [[0.365, L0 + 0.15], [0.365, L1]], { segs });
  lathe(glow, [[0, L0 + 0.2], [0.13, L0 + 0.24], [0.19, L0 + 0.36], [0.21, L0 + 0.45], [0.19, L0 + 0.54], [0.13, L0 + 0.66], [0, L0 + 0.7]], { segs: 14, color: '#ffd984', shade: (y) => 1.05 - Math.abs(y - L0 - 0.45) * 2.1 });
  if (fine) for (const [y, r] of [[0.3, 0.165], [0.4, 0.203], [0.5, 0.203], [0.6, 0.165]]) trim.add(new TorusGeometry(r, 0.009, 4, 18), { at: [0, L0 + y, 0], rot: [Math.PI / 2, 0, 0], color: '#c9973f' });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    trim.add(new BoxGeometry(0.024, L1 - L0 - 0.14, 0.024), { at: [Math.cos(a) * 0.37, (L0 + L1) / 2 + 0.07, Math.sin(a) * 0.37], rot: [0, -a, 0], color: IRON });
  }
  if (fine) trim.add(new TorusGeometry(0.37, 0.011, 5, segs), { at: [0, L0 + 0.45, 0], rot: [Math.PI / 2, 0, 0], color: IRON });
  lathe(trim, [[0.36, L1 - 0.02], [0.47, L1 - 0.01], [0.48, L1 + 0.03], [0.41, L1 + 0.06]], { segs, color: '#4a4f56' });
  const dome = [];
  for (let i = 0; i <= 7; i++) { const t = (i / 7) * Math.PI * 0.5; dome.push([Math.max(0.05, Math.cos(t) * 0.42), L1 + 0.05 + Math.sin(t) * 0.42]); }
  lathe(accent, dome, { segs, smooth: true, shade: (y) => 0.8 + 0.2 * Math.min(1, (y - L1) / 0.2) });
  if (fine) for (let k = 0; k < 8; k++) { // Falznähte der Blechkuppel
    const a = (k / 8) * Math.PI * 2;
    for (let i = 0; i < 6; i++) {
      const [r0, y0] = dome[i], [r1, y1] = dome[i + 1], l = Math.hypot(r1 - r0, y1 - y0);
      accent.add(new BoxGeometry(l, 0.014, 0.016), { at: [Math.cos(a) * (r0 + r1) / 2, (y0 + y1) / 2 + 0.004, Math.sin(a) * (r0 + r1) / 2], rot: eulerRib(a, Math.atan2(y1 - y0, r1 - r0)), color: '#d8d8d8' });
    }
  }
  lathe(trim, [[0.06, L1 + 0.45], [0.05, L1 + 0.5], [0.085, L1 + 0.55], [0.085, L1 + 0.6], [0.03, L1 + 0.66], [0, L1 + 0.67]], { segs: 10, color: '#d0a94f', smooth: true });
  const out = {};
  for (const [k, p] of Object.entries({ stone, white, accent, trim, glow, glass })) out[k] = p.build();
  return out;
}
// Rippe: erst in der Ebene kippen, dann um die Turmachse drehen (Reihenfolge XYZ: y außen, z innen)
const eulerRib = (a, tilt) => [0, -a, tilt];

let lighthouse = null;
// Ohne Fahne; Bezugspunkt = Fußpunkt, Tür zeigt nach +z
export function buildLighthouseModel(textures, color) {
  if (!lighthouse) lighthouse = { near: lighthouseGeometry(true), far: lighthouseGeometry(false) };
  const mats = {
    stone: new MeshStandardMaterial({ vertexColors: true, map: textures.masonryMap, normalMap: textures.masonryNormal, roughness: 0.95 }),
    white: new MeshStandardMaterial({ color: '#fbf8f1', vertexColors: true, normalMap: textures.masonryNormal, roughness: 0.62 }),
    accent: new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.16, vertexColors: true, normalMap: textures.masonryNormal, roughness: 0.5 }),
    trim: new MeshStandardMaterial({ vertexColors: true, map: textures.woodMap, roughness: 0.55, metalness: 0.15 }),
    glow: new MeshBasicMaterial({ vertexColors: true }),
    glass: new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.08, transparent: true, opacity: 0.34, depthWrite: false }),
  };
  mats.white.normalScale.set(0.45, 0.45); // überstrichenes Mauerwerk
  mats.accent.normalScale.set(0.35, 0.35);
  const level = (geo) => {
    const g = new Group();
    for (const k of Object.keys(mats)) {
      const m = new Mesh(geo[k], mats[k]);
      m.castShadow = k !== 'glass' && k !== 'glow';
      m.receiveShadow = m.castShadow;
      g.add(m);
    }
    return g;
  };
  const lod = new LOD();
  lod.addLevel(level(lighthouse.near), 0);
  lod.addLevel(level(lighthouse.far), LOD_DISTANCE, 0.08);
  return lod;
}

// ---------- Stege ----------
const cache = geometryCache(120);
const woodMaterial = (textures) => new MeshStandardMaterial({ vertexColors: true, map: textures.woodMap, normalMap: textures.woodNormal, roughness: 0.88 });

// Bohlenbelag entlang z mit unregelmäßigen Fugen und Überständen
function planks(part, z0, z1, width, top, seed) {
  const n = Math.max(3, Math.round((z1 - z0) / 0.2)), w = (z1 - z0) / n;
  for (let i = 0; i < n; i++) {
    const h = hash2(i, seed), g = hash2(seed, i + 3);
    part.add(new BoxGeometry(width + (g - 0.5) * 0.07, 0.05, w - 0.022), {
      at: [(h - 0.5) * 0.04, top - 0.025 - g * 0.008, z0 + (i + 0.5) * w], rot: [0, (h - 0.5) * 0.025, 0], color: lit(PLANK, 0.8 + h * 0.34), uv: 'grain', scale: 1.1,
    });
  }
}
// Rundpfahl, unter Wasser dunkel und bewachsen
function pile(part, x, z, top, r = 0.075) {
  const bottom = WATER_Y - 0.55, h = top - bottom;
  part.add(new CylinderGeometry(r * 0.94, r, h, 8, 4), { at: [x, (top + bottom) / 2, z], color: POST, shade: (px, y) => (y < WATER_Y + 0.12 ? 0.42 : 0.95) });
  part.add(new CylinderGeometry(r * 0.7, r * 0.96, 0.025, 8), { at: [x, top + 0.012, z], color: '#c9a679' });
}
const coil = (part, x, y, z, r = 0.1) => { for (let k = 0; k < 3; k++) part.add(new TorusGeometry(r - k * 0.012, 0.017, 5, 14), { at: [x, y + 0.018 + k * 0.026, z], rot: [Math.PI / 2, 0, k], color: lit('#dcc79a', 0.86 + k * 0.08) }); };

// Anlegesteg von zStart (Land) bis zEnd (Wasser), Belag-Oberkante 0,36
export function buildPier(textures, { zStart, zEnd }) {
  const { wood } = cache.get('pier|' + zStart.toFixed(3) + '|' + zEnd.toFixed(3), () => {
    const p = new Part(), top = 0.36, len = zEnd - zStart;
    planks(p, zStart, zEnd, 1.4, top, len);
    for (const x of [-0.5, 0.5]) p.add(new BoxGeometry(0.09, 0.12, len - 0.06), { at: [x, top - 0.12, (zStart + zEnd) / 2], color: POST, uv: 'grain', scale: 1.1 });
    const rows = Math.max(2, Math.round(len / 1.25));
    for (let i = 0; i <= rows; i++) {
      const z = zStart + 0.16 + ((len - 0.32) * i) / rows, end = i === rows;
      for (const s of [-1, 1]) pile(p, s * 0.74, z, end || i === rows - 1 ? top + 0.34 : top + 0.09);
      p.add(new BoxGeometry(1.5, 0.08, 0.08), { at: [0, top - 0.21, z], color: lit(POST, 0.85), uv: 'grain', scale: 1.1 });
      if (end || i === rows - 1) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) p.add(new TorusGeometry(0.083, 0.014, 5, 12), { at: [s * 0.74, top + 0.2 + k * 0.028, z], rot: [Math.PI / 2 + 0.08, 0, 0], color: '#e0cda2' });
    }
    // Ladung: Kisten, Fass, Tauwerk
    const crate = (x, z, s, r) => {
      p.add(new BoxGeometry(s, s, s), { at: [x, top + s / 2, z], rot: [0, r, 0], color: '#cda06a', uv: 'grain', scale: 1.6 });
      for (const y of [0.03, s - 0.03]) p.add(new BoxGeometry(s + 0.022, 0.035, s + 0.022), { at: [x, top + y, z], rot: [0, r, 0], color: '#9a6c40' });
    };
    const zc = zStart + len * 0.55;
    crate(-0.46, zc, 0.25, 0.15); crate(-0.44, zc + 0.31, 0.2, -0.3);
    lathe(p, [[0.085, 0], [0.115, 0.08], [0.122, 0.15], [0.115, 0.22], [0.085, 0.3], [0, 0.3]], { segs: 12, color: '#a87444', smooth: true, at: [-0.47, top, zc - 0.33] });
    for (const y of [0.06, 0.24]) p.add(new TorusGeometry(0.112, 0.009, 4, 14), { at: [-0.47, top + y, zc - 0.33], rot: [Math.PI / 2, 0, 0], color: IRON });
    coil(p, 0.42, top, zEnd - 0.5);
    return { wood: p.build() };
  });
  const m = new Mesh(wood, woodMaterial(textures));
  m.castShadow = true; m.receiveShadow = true;
  m.userData = { isPier: true };
  return m;
}

// Holzsteg mit Geländer zur Nebeninsel; from/to in Inselkoordinaten, from.y = Belaghöhe
export function buildFootbridge(textures, from, to) {
  const dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz);
  const { wood } = cache.get('foot|' + len.toFixed(3) + '|' + from.y.toFixed(3), () => {
    const p = new Part(), top = from.y + 0.07, z0 = -0.2, z1 = len + 0.2;
    planks(p, z0, z1, 1.05, top, len);
    const rows = Math.max(2, Math.round(len / 1.3)), step = (z1 - z0 - 0.16) / rows;
    for (const s of [-1, 1]) {
      p.add(new BoxGeometry(0.08, 0.11, len + 0.36), { at: [s * 0.38, top - 0.11, len / 2], color: POST, uv: 'grain', scale: 1.1 });
      for (let i = 0; i <= rows; i++) pile(p, s * 0.55, z0 + 0.08 + i * step, top + 0.42, 0.05);
      p.add(new BoxGeometry(0.075, 0.035, len + 0.4), { at: [s * 0.55, top + 0.45, len / 2], color: PLANK, uv: 'grain', scale: 1.1 });
      p.add(new BoxGeometry(0.022, 0.05, len + 0.3), { at: [s * 0.55, top + 0.23, len / 2], color: lit(PLANK, 0.85), uv: 'grain', scale: 1.1 });
    }
    for (let i = 0; i <= rows; i++) p.add(new BoxGeometry(1.12, 0.07, 0.07), { at: [0, top - 0.19, z0 + 0.08 + i * step], color: lit(POST, 0.85), uv: 'grain', scale: 1.1 });
    return { wood: p.build() };
  });
  const m = new Mesh(wood, woodMaterial(textures));
  m.position.set(from.x, 0, from.z);
  m.rotation.y = Math.atan2(dx, dz);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// ---------- Segelboot ----------
// Rumpf aus Spanten: Bug bei −z, Heck bei +z. y = 0 ist der Boden; er liegt auch beim Schaukeln über dem Wasserspiegel
export const BOAT_Y = WATER_Y + 0.14;
function boatGeometry() {
  const wood = new Part(), sail = new Part(), accent = new Part();
  const N = 14, M = 6, L = 0.95;
  const beam = (t) => (t < 0.62 ? 0.37 * Math.pow(Math.sin((Math.max(0, t) / 0.62) * Math.PI * 0.5), 0.72) : 0.37 - 0.1 * Math.pow((t - 0.62) / 0.38, 2));
  const sheer = (t) => 0.2 + 0.13 * Math.pow(1 - t, 2.2) + 0.03 * t * t; // Bordkante, zum Bug hochgezogen
  const keel = (t) => -0.24 + 0.2 * Math.pow(1 - t, 4);
  const at = (i, j, s, inset = 0) => { // i = Spant, j = Kiel (0) bis Bordkante (M)
    const t = i / N, f = j / M;
    const x = Math.max(0, beam(t) - inset) * Math.pow(Math.sin(f * Math.PI * 0.5), 0.62);
    return V(s * x, keel(t) + inset + (sheer(t) - keel(t) - inset) * Math.pow(f, 1.35), -L + 2 * L * t + (t < 0.05 ? inset : 0));
  };
  const skin = (inset, dir, colorAt) => {
    for (const s of [-1, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const q = [at(i, j, s, inset), at(i + 1, j, s, inset), at(i + 1, j + 1, s, inset), at(i, j + 1, s, inset)];
      const n = V(0, 0, 0).crossVectors(q[2].clone().sub(q[0]), q[3].clone().sub(q[1]));
      if (n.lengthSq() < 1e-12) continue;
      n.normalize();
      if (n.x * s * dir < 0) n.negate();
      const c = [colorAt(j), colorAt(j), colorAt(j + 1), colorAt(j + 1)];
      // Bei zusammenfallenden Bugpunkten zeigt sonst das erste Dreieck in keine Richtung
      if (q[0].distanceTo(q[3]) < 1e-4 || q[0].distanceTo(q[1]) < 1e-4) wood.face([q[1], q[2], q[3]], { normals: n, uvs: [[0.37, 0.37], [0.37, 0.37], [0.37, 0.37]], colors: [c[1], c[2], c[3]] });
      else wood.face(q, { normals: n, uvs: q.map((v) => [v.z * 0.9, v.y * 0.9]), colors: c });
    }
  };
  // Außen weiß lackiert mit dunklem Unterwasserschiff, innen Holz
  skin(0, 1, (j) => new Color(j <= 2 ? '#5b3b2c' : '#fbf6ea'));
  skin(0.03, -1, (j) => lit('#b98452', 0.55 + (j / M) * 0.5));
  // Heckspiegel
  for (let j = 0; j < M; j++) {
    const q = [at(N, j, -1), at(N, j, 1), at(N, j + 1, 1), at(N, j + 1, -1)];
    for (const [d, z] of [[1, 0], [-1, -0.03]]) wood.face(q.map((v) => V(v.x, v.y, v.z + z)), { normals: V(0, 0, d), uvs: q.map((v) => [v.x, v.y]), colors: q.map(() => new Color('#a9713f')) });
  }
  // Bordleiste und Zierstreifen in Projektfarbe
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
    const rail = (part, dy, h, w, color) => {
      const a = at(i, M, s), b = at(i + 1, M, s), l = a.distanceTo(b);
      if (l < 1e-3) return;
      const m = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a);
      part.add(new BoxGeometry(w, h, l + 0.012), { at: [m.x, m.y + dy, m.z], rot: [-Math.asin(d.y / l), Math.atan2(d.x, d.z), 0], color });
    };
    rail(wood, 0.008, 0.032, 0.055, '#9a6236');
    rail(accent, -0.045, 0.035, 0.03, '#ffffff');
  }
  // Boden, Sitzbänke, Ruderpinne
  const plank = (w, h, d, x, y, z, color, rot) => wood.add(new BoxGeometry(w, h, d), { at: [x, y, z], rot, color, uv: 'grain', scale: 1.6 });
  // Geschlossener Boden von Bordwand zu Bordwand, sonst wäre das Wasser im Boot zu sehen
  const floorHalf = (i) => { const t = i / N, f = Math.pow(-keel(t) / (sheer(t) - keel(t)), 1 / 1.35); return Math.max(0, beam(t) - 0.012) * Math.pow(Math.sin(f * Math.PI * 0.5), 0.62); };
  for (let i = 0; i < N; i++) for (let k = -4; k < 4; k++) {
    const a = floorHalf(i), b = floorHalf(i + 1), z0 = -L + (2 * L * i) / N, z1 = -L + (2 * L * (i + 1)) / N;
    const cl = (v, m) => Math.max(-m, Math.min(m, v)), x0 = k * 0.092, x1 = x0 + 0.092;
    const q = [V(cl(x0, a), 0, z0), V(cl(x0, b), 0, z1), V(cl(x1, b), 0, z1), V(cl(x1, a), 0, z0)];
    const c = lit('#c4905c', 0.74 + hash2(k, 5) * 0.3);
    wood.face(q, { normals: V(0, 1, 0), uvs: q.map((v) => [v.z * 0.9, v.x * 0.9 + k * 0.23]), colors: [c, c, c, c] });
  }
  plank(0.62, 0.03, 0.15, 0, 0.13, 0.18, '#c08a54'); plank(0.48, 0.03, 0.17, 0, 0.14, 0.72, '#c08a54'); plank(0.44, 0.03, 0.12, 0, 0.14, -0.33, '#b07c48');
  plank(0.03, 0.42, 0.13, 0, -0.04, 1.0, '#8a5a34'); plank(0.028, 0.028, 0.42, 0, 0.27, 0.8, '#8a5a34', [0.12, 0, 0]);
  // Mast, Baum, Wanten
  const spar = (a, b, r, color) => {
    const d = b.clone().sub(a), l = d.length(), m = a.clone().add(b).multiplyScalar(0.5);
    wood.add(new CylinderGeometry(r * 0.75, r, l, 7), { at: m.toArray(), rot: [Math.atan2(d.z, Math.hypot(d.x, d.y) * Math.sign(d.y || 1)), 0, -Math.atan2(d.x, d.y || 1e-6)], color });
  };
  spar(V(0, -0.02, -0.33), V(0, 1.72, -0.33), 0.028, '#a8713f');
  wood.add(new CylinderGeometry(0.017, 0.02, 1.12, 7), { at: [0, 0.36, 0.24], rot: [Math.PI / 2, 0, 0], color: '#a8713f' });
  wood.add(new SphereGeometry(0.03, 8, 6), { at: [0, 1.74, -0.33], color: '#d8b36a' });
  const rope = (a, b) => { // dünnes Band aus zwei gekreuzten Flächen
    for (const o of [V(0.004, 0, 0), V(0, 0, 0.004)]) for (const d of [1, -1]) {
      const n = o.x ? V(0, 0, d) : V(d, 0, 0), c = new Color('#e8dcc0');
      wood.face([a.clone().sub(o), a.clone().add(o), b.clone().add(o), b.clone().sub(o)], { normals: n, uvs: [[0.37, 0.37], [0.37, 0.37], [0.37, 0.37], [0.37, 0.37]], colors: [c, c, c, c] });
    }
  };
  const tip = V(0, 1.66, -0.33);
  rope(tip, V(0, 0.33, -0.93)); rope(tip, V(0.34, 0.21, -0.12)); rope(tip, V(-0.34, 0.21, -0.12));
  // Segel: gewölbte Dreiecke, Bahnen als feine Farbunterschiede
  const cloth = (A, B, C, belly) => { // A = Vorliek unten, B = Vorliek oben, C = Schothorn
    const n = 8;
    const pt = (u, v) => { const p = A.clone().lerp(B, v).lerp(C.clone().lerp(B, v), u); p.x += belly * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.12 + v * 0.88)); return p; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const q = [pt(i / n, j / n), pt((i + 1) / n, j / n), pt((i + 1) / n, (j + 1) / n), pt(i / n, (j + 1) / n)];
      const nr = (u, v) => { const e = 0.02; return pt(u + e, v).sub(pt(u - e, v)).cross(pt(u, Math.min(1, v + e)).sub(pt(u, v - e))).normalize(); };
      const ns = [nr(i / n, j / n), nr((i + 1) / n, j / n), nr((i + 1) / n, Math.min(0.96, (j + 1) / n)), nr(i / n, Math.min(0.96, (j + 1) / n))];
      const c = lit('#fffaf0', j % 2 ? 0.93 : 1);
      if (j === n - 1) sail.face(q.slice(0, 3), { normals: ns.slice(0, 3), uvs: [[0, 0], [0, 0], [0, 0]], colors: [c, c, c] });
      else sail.face(q, { normals: ns, uvs: [[0, 0], [0, 0], [0, 0], [0, 0]], colors: [c, c, c, c] });
    }
  };
  cloth(V(0, 0.4, -0.29), V(0, 1.62, -0.31), V(0, 0.4, 0.76), 0.13);
  cloth(V(0, 0.4, -0.88), V(0, 1.45, -0.42), V(0.06, 0.38, -0.38), 0.08);
  // Wimpel am Masttopp
  accent.add(new BoxGeometry(0.008, 0.08, 0.2), { at: [0, 1.68, -0.21] });
  return { wood: wood.build(), sail: sail.build(), accent: accent.build() };
}

let boat = null;
export function buildBoat(textures, color) {
  if (!boat) boat = boatGeometry();
  const g = new Group();
  const add = (geo, mat) => { const m = new Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.raycast = () => {}; g.add(m); };
  add(boat.wood, new MeshStandardMaterial({ vertexColors: true, map: textures.woodMap, roughness: 0.6 }));
  add(boat.sail, new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: DoubleSide }));
  add(boat.accent, new MeshStandardMaterial({ color, vertexColors: true, roughness: 0.5 }));
  return g;
}
