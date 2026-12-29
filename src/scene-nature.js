// Bäume, Grasbüschel und Plateaus: Blattwerk aus kleinen Blattbüschel-Flächen, Naturstein-Stützmauern mit Abdecksteinen.
// Alle Pflanzen teilen sich eine Textur (Laub, Nadelzweig, Gras, Rinde) und werden instanziert gezeichnet.
import {
  Color, ConeGeometry, DataTexture, IcosahedronGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Mesh,
  MeshStandardMaterial, Object3D, SRGBColorSpace, Vector3,
} from 'three';
import { coastNoise, hash2 } from './scene-common.js';
import { Part, geometryCache } from './scene-parts.js';

const UP = new Vector3(0, 1, 0);

// ---------- Pflanzen-Textur (2 × 2 Felder) ----------
const TILE = 256;
const cell = (cx, cy, inset = 0.02) => ({ u0: cx * 0.5 + inset, u1: cx * 0.5 + 0.5 - inset, v0: cy * 0.5 + inset, v1: cy * 0.5 + 0.5 - inset });
const LEAF = cell(0, 0, 0.006);
const NEEDLE = cell(1, 0, 0.006);
const GRASS = cell(0, 1, 0.006);
const BARK = cell(1, 1, 0.05);

let plantTex = null;
function plantTexture() {
  if (plantTex) return plantTex;
  const size = TILE * 2;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  let k = 0;
  const rnd = () => hash2(k += 1, 4.7);
  const tone = (l, warm = 0) => 'rgb(' + Math.round(l * (0.9 + warm)) + ',' + Math.round(l) + ',' + Math.round(l * (0.72 - warm * 0.5)) + ')';

  // Laub: Büschel aus einzelnen Blättern, außen locker
  for (let i = 0; i < 150; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 98;
    ctx.save();
    ctx.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    ctx.rotate(a + (rnd() - 0.5) * 1.8);
    const l = 13 + rnd() * 9, w = l * 0.5;
    ctx.fillStyle = tone(150 + (i / 150) * 60 + rnd() * 45, rnd() * 0.1);
    ctx.beginPath(); ctx.moveTo(-l, 0); ctx.quadraticCurveTo(0, -w * 1.5, l, 0); ctx.quadraticCurveTo(0, w * 1.5, -l, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(60, 80, 40, 0.35)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-l * 0.8, 0); ctx.lineTo(l * 0.8, 0); ctx.stroke();
    ctx.restore();
  }
  // Nadelzweig: links Ansatz, rechts Spitze
  ctx.save(); ctx.translate(TILE, 0); ctx.beginPath(); ctx.rect(4, 4, 248, 248); ctx.clip();
  const twig = (x0, y0, x1, y1, len) => {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 2.6), a = Math.atan2(y1 - y0, x1 - x0);
    ctx.strokeStyle = 'rgb(130, 108, 80)'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const t = i / n, l = len * (1 - t * 0.55) * (0.75 + rnd() * 0.4), b = a + s * (0.75 + rnd() * 0.3);
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      ctx.strokeStyle = tone(150 + rnd() * 90); ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); ctx.stroke();
    }
  };
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
    const x = 14 + i * 34, l = 100 - i * 13;
    twig(x, 128, x + l * 0.72, 128 + s * l * 0.86, 21);
  }
  twig(4, 128, 236, 128, 24);
  ctx.restore();
  // Grasbüschel: Halme wachsen von der unteren Feldkante
  ctx.save(); ctx.translate(0, TILE); ctx.beginPath(); ctx.rect(4, 4, 248, 250); ctx.clip();
  for (let i = 0; i < 46; i++) {
    const x = 128 + (rnd() - 0.5) * 120, h = 100 + rnd() * 130, lean = (x - 128) * 0.9 + (rnd() - 0.5) * 60;
    ctx.fillStyle = tone(140 + rnd() * 100, rnd() * 0.12);
    ctx.beginPath(); ctx.moveTo(x - 5, 256); ctx.quadraticCurveTo(x - 3 + lean * 0.2, 256 - h * 0.6, x + lean, 256 - h);
    ctx.quadraticCurveTo(x + 4 + lean * 0.2, 256 - h * 0.55, x + 5, 256); ctx.fill();
  }
  ctx.restore();
  // Rinde: deckend, senkrechte Furchen
  for (let x = 0; x < TILE; x += 3) {
    ctx.fillStyle = tone(165 + rnd() * 75, 0.1);
    ctx.fillRect(TILE + x, TILE, 3, TILE);
  }
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = 'rgba(50, 36, 24, ' + (0.15 + rnd() * 0.3).toFixed(2) + ')';
    ctx.fillRect(TILE + rnd() * 252, TILE + rnd() * 240, 2 + rnd() * 3, 14 + rnd() * 50);
  }

  // Durchsichtige Bildpunkte bekommen die mittlere Blattfarbe, sonst entstehen dunkle Säume in der Ferne
  const src = ctx.getImageData(0, 0, size, size).data;
  const data = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const solid = src[i + 3] > 24;
    data[i] = solid ? src[i] : 168; data[i + 1] = solid ? src[i + 1] : 184; data[i + 2] = solid ? src[i + 2] : 126;
    data[i + 3] = src[i + 3];
  }
  plantTex = new DataTexture(data, size, size);
  plantTex.colorSpace = SRGBColorSpace;
  plantTex.magFilter = LinearFilter;
  plantTex.minFilter = LinearMipmapLinearFilter;
  plantTex.generateMipmaps = true;
  plantTex.anisotropy = 4;
  plantTex.needsUpdate = true;
  return plantTex;
}

function plantMaterial(color = '#ffffff') {
  return new MeshStandardMaterial({ color, map: plantTexture(), vertexColors: true, alphaTest: 0.42, alphaToCoverage: true, roughness: 0.88 });
}

// Rechteckige Fläche um einen Mittelpunkt; n = Flächennormale, light = Normale für die Beleuchtung
function card(part, center, n, size, spin, tile, light, colLow, colHigh) {
  const a = Math.abs(n.y) > 0.95 ? new Vector3(1, 0, 0) : new Vector3().crossVectors(UP, n).normalize();
  const b = new Vector3().crossVectors(n, a);
  const x = a.clone().multiplyScalar(Math.cos(spin)).addScaledVector(b, Math.sin(spin));
  const y = new Vector3().crossVectors(n, x);
  const corner = (sx, sy) => center.clone().addScaledVector(x, sx * size).addScaledVector(y, sy * size);
  const pts = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
  part.face(pts, {
    normals: light,
    uvs: [[tile.u0, tile.v0], [tile.u1, tile.v0], [tile.u1, tile.v1], [tile.u0, tile.v1]],
    colors: pts.map((p) => (p.y > center.y ? colHigh : colLow)),
  });
}

// Stamm bzw. Ast als verjüngtes Rohr entlang einer Punktfolge [x, y, z, Radius]
function limb(part, path, color, sides = 7) {
  const col = new Color(color);
  for (let i = 0; i < path.length - 1; i++) {
    const [p, q] = [path[i], path[i + 1]];
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * Math.PI * 2, a1 = ((k + 1) / sides) * Math.PI * 2;
      const at = (r, a) => new Vector3(r[0] + Math.cos(a) * r[3], r[1], r[2] + Math.sin(a) * r[3]);
      const nn = (a) => new Vector3(Math.cos(a), 0.1, Math.sin(a)).normalize();
      const u = (t) => BARK.u0 + (BARK.u1 - BARK.u0) * t;
      const dark = col.clone().multiplyScalar(i === 0 ? 0.62 : 0.9), lite = col.clone().multiplyScalar(0.9);
      part.face([at(p, a0), at(p, a1), at(q, a1), at(q, a0)], {
        normals: [nn(a0), nn(a1), nn(a1), nn(a0)],
        uvs: [[u(k / sides), BARK.v0], [u((k + 1) / sides), BARK.v0], [u((k + 1) / sides), BARK.v1], [u(k / sides), BARK.v1]],
        colors: [dark, dark, lite, lite],
      });
    }
  }
}

function solidUv(part, from) { // Einfarbige Kerne nutzen einen deckenden Texturpunkt
  for (let i = from; i < part.uv.length; i += 2) { part.uv[i] = 0.75; part.uv[i + 1] = 0.75; }
}

// Laubbaum aus mehreren Kronenteilen [x, y, z, Radius]
function broadleafGeometry({ lobes, trunk, branches = [], bark, dark, light, seed }) {
  const part = new Part();
  limb(part, trunk, bark, 8);
  for (const b of branches) limb(part, b, bark, 5);
  const mid = lobes.reduce((s, l) => s.add(new Vector3(l[0], l[1], l[2])), new Vector3()).divideScalar(lobes.length);
  const low = Math.min(...lobes.map((l) => l[1] - l[3])), high = Math.max(...lobes.map((l) => l[1] + l[3]));
  const cDark = new Color(dark), cLight = new Color(light);
  const tint = (y, j) => cDark.clone().lerp(cLight, Math.min(1, Math.max(0, (y - low) / (high - low)) * 0.85 + j * 0.3));
  lobes.forEach(([lx, ly, lz, r], li) => {
    const c = new Vector3(lx, ly, lz);
    const from = part.uv.length;
    part.add(new IcosahedronGeometry(r * 0.8, 1), { at: [lx, ly, lz], color: cDark.clone().multiplyScalar(0.62) });
    solidUv(part, from);
    const n = Math.round(20 + r * 42);
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + li;
      const s = Math.sqrt(1 - h * h);
      const dir = new Vector3(Math.cos(a) * s, h, Math.sin(a) * s);
      const p = c.clone().addScaledVector(dir, r * (0.84 + hash2(i + seed, li) * 0.18));
      if (lobes.some((o, oi) => oi !== li && Math.hypot(p.x - o[0], p.y - o[1], p.z - o[2]) < o[3] * 0.82)) continue;
      const tilt = new Vector3(hash2(i, seed) - 0.5, hash2(seed, i + 9) - 0.3, hash2(i + 5, li + seed) - 0.5);
      const face = dir.clone().addScaledVector(tilt, 0.95).normalize();
      // Beleuchtung folgt der ganzen Krone, dadurch wirkt sie weich und rund
      const lit = dir.clone().multiplyScalar(0.6).add(p.clone().sub(mid).normalize()).addScaledVector(UP, 0.3).normalize();
      const j = hash2(i * 1.3 + seed, li + 2) - 0.4;
      card(part, p, face, 0.13 + r * 0.17, hash2(li, i) * 6.28, LEAF, lit, tint(p.y - 0.1, j), tint(p.y + 0.12, j));
    }
  });
  return part.build();
}

// Nadelbaum: dunkler Kern, darüber Etagen aus hängenden Zweigen
function coniferGeometry({ height, radius, tiers, dark, light, seed }) {
  const part = new Part();
  limb(part, [[0, -0.15, 0, 0.12], [0, 0.12, 0, 0.075], [0, height * 0.6, 0, 0.035]], '#7a5638', 7);
  const cDark = new Color(dark), cLight = new Color(light);
  const y0 = 0.26;
  const rAt = (t) => radius * Math.pow(1 - t, 0.82) + 0.05;
  const from = part.uv.length;
  part.add(new ConeGeometry(radius * 0.4, height - y0 - 0.3, 9), { at: [0, y0 + (height - y0 - 0.3) / 2 + 0.04, 0], color: cDark.clone().multiplyScalar(0.6) });
  solidUv(part, from);
  const tile = NEEDLE, vm = (tile.v0 + tile.v1) / 2;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const y = y0 + 0.08 + (height - y0 - 0.1) * t;
    const n = Math.max(6, Math.round(11 - t * 5));
    for (let k = 0; k < n; k++) {
      const h = hash2(k + seed, i * 3 + 1);
      const a = ((k + (i % 2) * 0.5 + (h - 0.5) * 0.5) / n) * Math.PI * 2;
      const R = rAt(t) * (0.88 + h * 0.28);
      const out = new Vector3(Math.cos(a), 0, Math.sin(a)), side = new Vector3(-out.z, 0, out.x);
      const w = R * 0.46 + 0.05;
      const pt = (f, dy, sw) => new Vector3(0, y + dy, 0).addScaledVector(out, R * f).addScaledVector(side, sw);
      const drop = R * (0.42 - t * 0.12);
      const root = [pt(0.02, 0.05, -w * 0.8), pt(0.02, 0.05, w * 0.8)];
      const bend = [pt(0.55, -drop * 0.35, w), pt(0.55, -drop * 0.35, -w)];
      const tip = [pt(1.05, -drop, w * 0.8), pt(1.05, -drop, -w * 0.8)];
      const um = tile.u0 + (tile.u1 - tile.u0) * 0.53;
      const cr = cDark.clone().multiplyScalar(0.75), cm = cDark.clone().lerp(cLight, 0.45 + h * 0.2), ct = cLight.clone().multiplyScalar(0.92 + h * 0.2);
      const n0 = out.clone().multiplyScalar(0.55).addScaledVector(UP, 0.85).normalize();
      const n1 = out.clone().multiplyScalar(0.95).addScaledVector(UP, 0.5).normalize();
      part.face([root[0], root[1], bend[0], bend[1]], { normals: [n0, n0, n1, n1], uvs: [[tile.u0, tile.v0], [tile.u0, tile.v1], [um, tile.v1], [um, tile.v0]], colors: [cr, cr, cm, cm] });
      part.face([bend[1], bend[0], tip[0], tip[1]], { normals: n1, uvs: [[um, tile.v0], [um, tile.v1], [tile.u1, tile.v1], [tile.u1, tile.v0]], colors: [cm, cm, ct, ct] });
    }
  }
  // Spitze
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4;
    const out = new Vector3(Math.cos(a), 0, Math.sin(a)), side = new Vector3(-out.z, 0, out.x).multiplyScalar(0.07);
    const lo = new Vector3(0, height - 0.24, 0).addScaledVector(out, 0.03), hi = new Vector3(0, height + 0.06, 0);
    part.face([lo.clone().sub(side), lo.clone().add(side), hi.clone().add(side), hi.clone().sub(side)], {
      normals: out.clone().addScaledVector(UP, 0.6).normalize(), uvs: [[tile.u0, vm - 0.1], [tile.u0, vm + 0.1], [tile.u1, vm + 0.1], [tile.u1, vm - 0.1]], colors: [cDark, cDark, cLight, cLight],
    });
  }
  return part.build();
}

let treeKinds = null;
function trees() {
  if (treeKinds) return treeKinds;
  treeKinds = {
    broad: [
      broadleafGeometry({ // breite Eiche
        seed: 3, bark: '#7d5f44', dark: '#3f6b2a', light: '#93c25a',
        trunk: [[0, -0.15, 0, 0.17], [0.01, 0.06, 0, 0.1], [0.03, 0.42, 0.02, 0.075], [0.0, 0.8, 0, 0.05]],
        branches: [[[0.03, 0.42, 0.02, 0.05], [0.32, 0.82, 0.08, 0.025]], [[0.02, 0.48, 0, 0.045], [-0.3, 0.86, -0.12, 0.022]]],
        lobes: [[0, 1.2, 0, 0.42], [0.4, 0.98, 0.1, 0.32], [-0.37, 1.0, -0.14, 0.33], [0.05, 0.96, 0.38, 0.29], [-0.02, 1.0, -0.4, 0.28]],
      }),
      broadleafGeometry({ // runde Linde
        seed: 8, bark: '#6f543d', dark: '#4a7a2f', light: '#a5cf66',
        trunk: [[0, -0.15, 0, 0.14], [0, 0.05, 0, 0.085], [-0.03, 0.4, 0.01, 0.065], [0, 0.85, 0, 0.04]],
        branches: [[[-0.03, 0.42, 0.01, 0.04], [0.2, 0.8, -0.1, 0.02]]],
        lobes: [[0, 1.02, 0, 0.46], [0.14, 1.38, 0.05, 0.33], [-0.22, 0.88, 0.2, 0.28], [0.25, 0.86, -0.14, 0.27]],
      }),
      broadleafGeometry({ // schlanke Birke
        seed: 15, bark: '#d9d4c8', dark: '#5b8436', light: '#bcd873',
        trunk: [[0, -0.15, 0, 0.09], [0.01, 0.1, 0, 0.055], [0.04, 0.7, 0.01, 0.042], [0.0, 1.3, 0, 0.02]],
        branches: [[[0.03, 0.55, 0.01, 0.024], [0.2, 0.86, 0.06, 0.012]]],
        lobes: [[0.02, 0.92, 0, 0.27], [0.1, 1.2, 0.06, 0.27], [-0.07, 1.42, -0.04, 0.24], [0.02, 1.66, 0.01, 0.17]],
      }),
    ],
    pine: [
      coniferGeometry({ height: 1.95, radius: 0.56, tiers: 13, dark: '#234a2a', light: '#5d9450', seed: 2 }),
      coniferGeometry({ height: 1.7, radius: 0.64, tiers: 10, dark: '#2b5531', light: '#71a55a', seed: 7 }),
    ],
    tuft: tuftGeometry(),
  };
  return treeKinds;
}

// Grasbüschel: drei Flächen im Dreieck, aus jeder Richtung sichtbar
function tuftGeometry() {
  const part = new Part();
  const lo = new Color('#4f8230'), hi = new Color('#a9d468');
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const out = new Vector3(Math.cos(a), 0, Math.sin(a)), side = new Vector3(-out.z, 0, out.x);
    const at = (s, y, o) => new Vector3(0, y, 0).addScaledVector(side, s).addScaledVector(out, o);
    part.face([at(-0.12, 0, 0.02), at(0.12, 0, 0.02), at(0.12, 0.2, 0.05), at(-0.12, 0.2, 0.05)], {
      normals: new Vector3().copy(out).multiplyScalar(0.25).add(UP).normalize(),
      uvs: [[GRASS.u0, GRASS.v1], [GRASS.u1, GRASS.v1], [GRASS.u1, GRASS.v0], [GRASS.u0, GRASS.v0]], colors: [lo, lo, hi, hi],
    });
  }
  return part.build();
}

// items: { x, y, z, rot, s, sy?, tint? }
function instances(geo, items, { shadow = true, color } = {}) {
  const m = new InstancedMesh(geo, plantMaterial(color), items.length);
  const o = new Object3D(), c = new Color();
  items.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z);
    o.rotation.set(0, p.rot, 0);
    o.scale.set(p.s, p.s * (p.sy || 1), p.s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    const h = hash2(p.x * 3.1, p.z * 1.7), g = hash2(p.z * 2.3, p.x);
    m.setColorAt(i, c.setRGB(0.84 + h * 0.3, 0.88 + g * 0.18, 0.82 + h * 0.12));
  });
  m.castShadow = shadow;
  m.receiveShadow = true;
  m.raycast = () => {}; // Pflanzen fangen keine Klicks ab
  return m;
}

// placements: { tx, tz, ang, s, broad }; groundAt(x, z) = Geländehöhe
export function buildTrees(placements, groundAt) {
  const kinds = trees();
  const out = [];
  for (const [list, geos] of [[placements.filter((p) => p.broad), kinds.broad], [placements.filter((p) => !p.broad), kinds.pine]]) {
    geos.forEach((geo, v) => {
      const items = list.filter((p) => Math.floor(hash2(p.tx, p.tz) * geos.length) === v)
        .map((p) => ({ x: p.tx, y: groundAt(p.tx, p.tz), z: p.tz, rot: p.ang * 3, s: p.s, sy: 0.92 + hash2(p.tz, p.tx) * 0.2 }));
      if (!items.length) return;
      const m = instances(geo, items);
      m.userData.isTree = true; // für die automatischen Tests
      out.push(m);
    });
  }
  // Gras am Stammfuß
  const tufts = [];
  for (const p of placements) for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + p.ang, r = (0.16 + hash2(k, p.ang) * 0.3) * p.s;
    const x = p.tx + Math.cos(a) * r, z = p.tz + Math.sin(a) * r;
    const y = groundAt(x, z);
    if (y < 0.5) continue; // Sandstrand
    tufts.push({ x, y: y - 0.02, z, rot: a, s: 0.8 + hash2(p.ang, k) * 0.6 });
  }
  if (tufts.length) out.push(instances(kinds.tuft, tufts, { shadow: false }));
  return out;
}

// ---------- Plateau ----------
const rimRadius = (ang, r, seed) => r * (1 + coastNoise(ang, seed, 0.065));

// Stein mit gefaster Oberkante (18 Dreiecke): Innen-/Außenradius, Winkelbereich, Höhen
function copingStone(part, seed, r0, r1, a0, a1, yb, yt, tone) {
  const ch = 0.022;
  const P = (r, a, y) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  const da = ch / r1;
  const bot = [P(r0, a0, yb), P(r1, a0, yb), P(r1, a1, yb), P(r0, a1, yb)];
  const mid = [P(r0, a0, yt - ch), P(r1, a0, yt - ch), P(r1, a1, yt - ch), P(r0, a1, yt - ch)];
  const top = [P(r0 + ch, a0 + da, yt), P(r1 - ch, a0 + da, yt), P(r1 - ch, a1 - da, yt), P(r0 + ch, a1 - da, yt)];
  const am = (a0 + a1) / 2;
  const out = new Vector3(Math.cos(am), 0, Math.sin(am)), side = new Vector3(-out.z, 0, out.x);
  const dirs = [side.clone().negate(), out, side, out.clone().negate()];
  const u = seed * 0.37, w = (a1 - a0) * r1 * 0.8, d = (r1 - r0) * 0.8;
  const c = new Color('#e2d5bd').lerp(new Color('#b9b4a4'), hash2(seed, 3)).multiplyScalar(tone), cd = c.clone().multiplyScalar(0.7);
  // Ausschnitt aus der Mauerwerkstextur so klein, dass er wie eine Steinoberfläche wirkt
  const f = (pts, n, cols, h) => part.face(pts, { normals: n, uvs: [[u, u], [u + w * 0.4, u], [u + w * 0.4, u + h], [u, u + h]], colors: cols });
  for (let k = 0; k < 4; k++) {
    const j = (k + 1) % 4;
    if (k !== 3) f([bot[k], bot[j], mid[j], mid[k]], dirs[k], [cd, cd, c, c], 0.1);
    f([mid[k], mid[j], top[j], top[k]], dirs[k].clone().add(UP).normalize(), [c, c, c, c], 0.03);
  }
  f(top, UP, [c, c, c, c], d * 0.5);
}

// Mauer (mit Abdeck- und Fußsteinen) sowie Wiese; Mittelpunkt des Plateaus = Ursprung, topY = Plateauhöhe
function plateauGeometries({ radius, topY, seed, groundAt }) {
  const wall = new Part();
  const segs = Math.max(48, Math.round(radius * 18));
  const rows = 5;
  const yBase = 0.12, yTop = topY - 0.05;
  const TEX = 1.15; // Weltmaß einer Texturkachel
  const turns = Math.max(1, Math.round((radius * 2 * Math.PI) / TEX));
  const point = (i, j) => {
    const a = (i / segs) * Math.PI * 2, t = j / rows;
    const base = rimRadius(a, radius + 0.42 * Math.pow(1 - t, 1.25), seed);
    const bump = j === rows ? 0 : (Math.sin(a * 13 + j * 2.1 + seed) + Math.sin(a * 29 - j * 1.3)) * 0.022;
    return new Vector3(Math.cos(a) * (base + bump), yBase + (yTop - yBase) * t, Math.sin(a) * (base + bump));
  };
  const nor = (i) => { const a = (i / segs) * Math.PI * 2; return new Vector3(Math.cos(a), 0.22, Math.sin(a)).normalize(); };
  const colAt = (i, p) => {
    const a = ((i % segs) / segs) * Math.PI * 2;
    const h = Math.max(0, p.y - groundAt(p.x, p.z));
    const ao = 0.5 + 0.5 * Math.min(1, h / 0.38);
    const patch = 0.92 + 0.1 * Math.sin(a * 3 + seed * 2) + 0.06 * Math.sin(a * 11 + p.y * 5);
    const c = new Color('#e9dfcc').multiplyScalar(ao * patch);
    // Moos am Fuß und in feuchten Bahnen
    const moss = Math.max(0, 1 - h / 0.5) * 0.4 + Math.max(0, Math.sin(a * 5 + seed)) * 0.16;
    return c.lerp(new Color('#7f9458').multiplyScalar(ao), Math.min(0.55, moss));
  };
  for (let i = 0; i < segs; i++) for (let j = 0; j < rows; j++) {
    const pts = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)];
    const u = (k) => (k / segs) * turns;
    wall.face(pts, {
      normals: [nor(i), nor(i + 1), nor(i + 1), nor(i)],
      uvs: [[u(i), pts[0].y / TEX], [u(i + 1), pts[1].y / TEX], [u(i + 1), pts[2].y / TEX], [u(i), pts[3].y / TEX]],
      colors: [colAt(i, pts[0]), colAt(i + 1, pts[1]), colAt(i + 1, pts[2]), colAt(i, pts[3])],
    });
  }
  // Abdecksteine: unterschiedlich breit, leicht versetzt; Oberkante bleibt unter dem Brückenbelag (+0,03)
  const stones = Math.round((radius * 2 * Math.PI) / 0.36);
  const cuts = Array.from({ length: stones }, (_, i) => ((i + (hash2(i, seed) - 0.5) * 0.45) / stones) * Math.PI * 2);
  for (let i = 0; i < stones; i++) {
    const a0 = cuts[i] + 0.008 / radius, a1 = (i + 1 < stones ? cuts[i + 1] : cuts[0] + Math.PI * 2) - 0.008 / radius;
    const r = rimRadius((a0 + a1) / 2, radius, seed);
    const h = hash2(seed + 4, i);
    copingStone(wall, i + seed, r - 0.2 - h * 0.05, r + 0.035 + hash2(i, seed + 7) * 0.035, a0, a1, topY - 0.12, topY + 0.006 + h * 0.02, 0.7 + hash2(i + 2, seed) * 0.26);
  }
  // Herabgefallene Steine am Mauerfuß
  for (let i = 0; i < Math.round(radius * 4); i++) {
    const a = hash2(i, seed + 21) * Math.PI * 2;
    const r = rimRadius(a, radius + 0.5, seed) + hash2(i, i + seed) * 0.16;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    // Nie höher als das Plateau (Nebeninseln sind sehr flach)
    const s = Math.min(0.05 + hash2(seed + 13, i) * 0.09, (topY - groundAt(x, z)) / 1.25);
    if (s < 0.03) continue;
    wall.add(new IcosahedronGeometry(s, 0), { at: [x, groundAt(x, z) + s * 0.25, z], rot: [i, i * 2.1, 0], color: new Color('#d9cfbd').multiplyScalar(0.7 + hash2(i, 5) * 0.3), uv: 'box', scale: 0.5 });
  }

  // Wiese: leicht gewölbt, am Rand hinter den Steinen abfallend und dunkler
  const grass = new Part();
  const rings = [0, 0.4, 0.72, 0.9, 1];
  const gp = (i, k) => {
    const a = (i / segs) * Math.PI * 2, r = (rimRadius(a, radius, seed) - 0.15) * rings[k];
    return new Vector3(Math.cos(a) * r, topY + (k === 4 ? -0.03 : 0.03), Math.sin(a) * r);
  };
  const gc = (p, k) => new Color('#ffffff').multiplyScalar([1, 1, 0.97, 0.88, 0.55][k] * (0.95 + 0.07 * Math.sin(p.x * 1.9 + seed) * Math.cos(p.z * 2.3)));
  for (let i = 0; i < segs; i++) for (let k = 0; k < rings.length - 1; k++) {
    const pts = k === 0 ? [gp(i, 0), gp(i, 1), gp(i + 1, 1)] : [gp(i, k), gp(i, k + 1), gp(i + 1, k + 1), gp(i + 1, k)];
    const ks = k === 0 ? [0, 1, 1] : [k, k + 1, k + 1, k];
    grass.face(pts, { normals: UP, uvs: pts.map((p) => [p.x * 0.19 + 0.5, p.z * 0.19 + 0.5]), colors: pts.map((p, q) => gc(p, ks[q])) });
  }
  return { wall: wall.build(), grass: grass.build() };
}

const plateauCache = geometryCache(120);
function cachedPlateau(opts) {
  const g = opts.groundAt;
  const key = [opts.radius, opts.topY, opts.seed, g(0, 0), g(opts.radius, 0), g(0, opts.radius), g(-opts.radius, 0), g(0, -opts.radius)].map((v) => v.toFixed(4)).join('|');
  return plateauCache.get(key, () => plateauGeometries(opts));
}

// keepFree: [{ x, z, r }] relativ zur Plateaumitte (Gebäude, Fahnen), dort wächst kein hohes Gras
export function buildPlateau({ radius, topY, seed, groundAt, textures, cancelled, complete, keepFree, bridgeAngles = [] }) {
  const geo = cachedPlateau({ radius, topY, seed, groundAt });
  const fade = { transparent: cancelled, opacity: cancelled ? 0.65 : 1 };
  const wall = new Mesh(geo.wall, new MeshStandardMaterial({
    color: cancelled ? '#8a93a0' : '#ffffff', vertexColors: true, map: textures.masonryMap, normalMap: textures.masonryNormal, roughness: 0.96, ...fade,
  }));
  wall.material.normalScale.set(1.5, 1.5);
  wall.castShadow = !cancelled;
  wall.receiveShadow = true;
  const grass = new Mesh(geo.grass, new MeshStandardMaterial({
    color: cancelled ? '#6b7280' : (complete ? '#84c06c' : '#93c673'), vertexColors: true,
    map: textures.grassMap, normalMap: textures.grassNormal, roughnessMap: textures.grassRough, roughness: 1.0, ...fade,
  }));
  grass.receiveShadow = true;

  const items = [];
  const onBridge = (x, z) => bridgeAngles.some((b) => x * Math.cos(b) + z * Math.sin(b) > radius * 0.8 && Math.abs(z * Math.cos(b) - x * Math.sin(b)) < 0.62);
  const rim = Math.round(radius * (cancelled ? 5 : 13));
  for (let i = 0; i < rim; i++) { // zwischen Abdecksteinen und Wiese
    const a = ((i + hash2(i, seed)) / rim) * Math.PI * 2;
    const r = rimRadius(a, radius, seed) - 0.24 - hash2(seed, i) * 0.12;
    if (onBridge(Math.cos(a) * r, Math.sin(a) * r)) continue;
    items.push({ x: Math.cos(a) * r, y: topY + 0.01, z: Math.sin(a) * r, rot: a * 5, s: 0.5 + hash2(i + 1, seed) * 0.55 });
  }
  for (let i = 0; i < Math.round(radius * radius * 3); i++) { // lose auf der Fläche
    const a = i * 2.39996 + seed, r = Math.sqrt((i + 0.5) / (radius * radius * 3)) * radius * 0.86;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (onBridge(x, z) || keepFree.some((k) => Math.hypot(x - k.x, z - k.z) < k.r)) continue;
    items.push({ x, y: topY + 0.02, z, rot: a, s: 0.35 + hash2(i, seed + 3) * 0.45 });
  }
  for (let i = 0; i < Math.round(radius * 9); i++) { // am Mauerfuß
    const a = hash2(i, seed + 31) * Math.PI * 2, r = rimRadius(a, radius + 0.46, seed) + hash2(seed + 3, i) * 0.12;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    items.push({ x, y: groundAt(x, z) - 0.02, z, rot: a * 3, s: 0.6 + hash2(i, seed + 8) * 0.7 });
  }
  const tufts = instances(trees().tuft, items, { shadow: false, color: cancelled ? '#d2d2c6' : '#e4f2d8' });
  return { wall, grass, tufts };
}
