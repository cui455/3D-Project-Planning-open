// Fertiges Haus (Status „Erledigt“): detailliertes Modell aus wenigen, zusammengefassten Geometrien.
// Jede Bauform wird einmal erzeugt und von allen Häusern geteilt; pro Haus entstehen nur ~6 Zeichenaufrufe
// (Putz, Stein, Dach, Kleinteile, Glas, Bodenschatten). Stein und Kleinteile gibt es in zwei Detailstufen (nah / fern).
import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, LOD, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry, SRGBColorSpace, Shape, Vector3,
} from 'three';
import { SHARED_GEOS, hash2 } from './scene-common.js';
import { Part, bevel } from './scene-parts.js';

// Maße (Einheit = Weltmaß vor Skalierung); Giebel und Tür zeigen nach +z, First läuft entlang z
const W = 1.04;            // Kantenlänge des Baukörpers
const H = W / 2;
const BASE = 0.16;         // Oberkante Steinsockel
const EAVE = 0.94;         // Traufhöhe
const PITCH = 0.74;        // Dachneigung (rad)
const TAN = Math.tan(PITCH);
const PEAK = EAVE + H * TAN;
const WALL_T = 0.075;      // Wandstärke = Tiefe der Fensterlaibung
const OVER_X = 0.13;       // Dachüberstand Traufe / Giebel
const OVER_Z = 0.12;
const LOD_DISTANCE = 42;
const VARIANTS = 3;

const TIMBER = '#6b4a32';
const SLATE = '#7d8790';
const SILL = '#c9bea9';

const WALL_TINTS = ['#fbf4e6', '#f4e7d2', '#eef0ea', '#f7e2d0', '#e9e6dc'];
const ROOF_TINTS = ['#4ca36d', '#459a68', '#56a874', '#4b9c70'];
const SHUTTERS = ['#5f7f62', '#4f7188', '#7a5a44'];

// Öffnungen je Wand: x = Mitte, y = Unterkante, w/h = Maß
function openings(variant) {
  const win = (x) => ({ x, y: 0.42, w: 0.19, h: 0.27 });
  return {
    front: [{ x: 0, y: BASE, w: 0.25, h: 0.47, door: true }, win(-0.29), win(0.29), { x: 0, y: 0.98, w: 0.17, h: 0.17, attic: true }],
    back: variant === 1 ? [win(0)] : [win(-0.26), win(0.26)],
    left: [win(-0.24), win(0.24)],
    right: variant === 2 ? [win(0.24)] : [win(-0.24), win(0.24)],
  };
}

// Wandflächen: Drehung um y und Abstand der Außenseite; lokale Koordinaten (x entlang der Wand, z nach außen)
const SIDES = { front: 0, back: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 };
function onWall(side, x, y, out) {
  const r = SIDES[side];
  return { at: [Math.cos(r) * x + Math.sin(r) * (H + out), y, -Math.sin(r) * x + Math.cos(r) * (H + out)], rot: [0, r, 0] };
}

function wallGeometry(open) {
  const part = new Part();
  for (const side of Object.keys(SIDES)) {
    const gable = side === 'front' || side === 'back';
    const half = gable ? H : H - WALL_T;
    const s = new Shape();
    s.moveTo(-half, BASE - 0.02); s.lineTo(half, BASE - 0.02); s.lineTo(half, EAVE);
    if (gable) s.lineTo(0, PEAK);
    s.lineTo(-half, EAVE); s.closePath();
    for (const o of open[side]) {
      const y0 = o.door ? BASE - 0.01 : o.y;
      const h = new Path();
      h.moveTo(o.x - o.w / 2, y0); h.lineTo(o.x - o.w / 2, o.y + o.h); h.lineTo(o.x + o.w / 2, o.y + o.h); h.lineTo(o.x + o.w / 2, y0); h.closePath();
      s.holes.push(h);
    }
    const geo = new ExtrudeGeometry(s, { depth: WALL_T, bevelEnabled: false });
    // Texturhöhe = Wandhöhe: Schmutzkante und Läufer sitzen dadurch immer unten
    const p = geo.attributes.position, uv = geo.attributes.uv;
    const shift = side.length * 0.31;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + p.getZ(i)) / 1.4 + shift, p.getY(i) / 1.4);
    const w = onWall(side, 0, 0, -WALL_T);
    part.add(geo, { ...w, uv: 'keep' });
  }
  return part.build();
}

function stoneGeometry(variant, fine) {
  const part = new Part();
  const block = (w, h, d, rad) => (fine ? bevel(w, h, d, rad) : new BoxGeometry(w, h, d));
  const opt = { uv: 'box', scale: 1.5 };
  part.add(block(W + 0.1, BASE, W + 0.1, 0.02), { at: [0, BASE / 2, 0], color: '#cfc5b3', ...opt });
  // Eckquader, abwechselnd lang und kurz
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 4; k++) {
    const a = k % 2 ? 0.105 : 0.07, b = k % 2 ? 0.07 : 0.105;
    const tone = 0.88 + hash2(k + sx * 3, sz * 5 + variant) * 0.2;
    part.add(block(a, 0.09, b, 0.012), { at: [sx * (H + 0.012 - a / 2), BASE + 0.05 + k * 0.096, sz * (H + 0.012 - b / 2)], color: new Color('#d6ccba').multiplyScalar(tone), ...opt });
  }
  // Zwei Stufen vor der Tür
  part.add(block(0.42, 0.055, 0.3, 0.014), { at: [0, 0.028, H + 0.17], color: '#c6bcaa', ...opt });
  part.add(block(0.34, 0.055, 0.17, 0.014), { at: [0, 0.082, H + 0.11], color: '#d2c8b6', ...opt });
  // Schornstein mit Kopfplatte
  const [cx, cz] = chimneyAt(variant);
  const foot = PEAK - Math.abs(cx) * TAN - 0.12;
  const top = PEAK + 0.24;
  part.add(block(0.17, top - foot, 0.17, 0.012), { at: [cx, (top + foot) / 2, cz], color: '#c9b7a2', ...opt, shade: (x, y) => (y > top - 0.05 ? 0.62 : 1) });
  part.add(block(0.23, 0.045, 0.23, 0.012), { at: [cx, top + 0.012, cz], color: '#b8ad9c', ...opt });
  return part.build();
}

function chimneyAt(variant) {
  return variant === 1 ? [0.24, -0.24] : [-0.24, variant === 2 ? 0.1 : -0.2];
}

// Dach aus einzelnen, überlappenden Ziegelreihen (die Stufen sind auch in der Silhouette sichtbar)
function roofGeometry(variant) {
  const part = new Part();
  const len = W + OVER_Z * 2;
  const slopeLen = (H + OVER_X) / Math.cos(PITCH);
  const rows = 9;
  const step = slopeLen / rows;
  const tiles = len / 0.088;
  for (const side of [-1, 1]) {
    for (let i = 0; i < rows; i++) {
      // Reihe i von der Traufe (0) zum First; die Unterkante liegt auf der Reihe darunter auf
      const geo = new BoxGeometry(step * 1.12, 0.03, len);
      const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
      for (let k = 0; k < p.count; k++) {
        const up = p.getX(k) / (step * 1.12) + 0.5; // 0 = Unterkante
        const topFace = n.getY(k) > 0.5;
        uv.setXY(k, ((p.getZ(k) / len + 0.5) * tiles) / 24 + variant * 0.13, (i + (topFace ? Math.min(up, 0.98) : 0.45)) / 32);
      }
      const along = (i + 0.5) * step;
      const x = H + OVER_X - along * Math.cos(PITCH);
      const y = PEAK - (H + OVER_X) * TAN + along * Math.sin(PITCH) + 0.05;
      const tone = (0.86 + hash2(i * 3 + variant, side * 7) * 0.16) * (i === 0 ? 0.9 : 1);
      // Moosig-dunkel an der Traufe, ausgeblichen zum First
      const tint = new Color('#ffffff').lerp(new Color('#cfe0b8'), Math.max(0, 0.6 - i * 0.12)).multiplyScalar(tone);
      // Für beide Seiten: lokale x-Achse zeigt hangaufwärts, Reihe leicht angekippt
      const tilt = PITCH - 0.045;
      if (side > 0) part.add(geo, { at: [x, y, 0], rot: [0, Math.PI, tilt], color: tint, uv: 'keep' });
      else part.add(geo, { at: [-x, y, 0], rot: [0, 0, tilt], color: tint, uv: 'keep' });
    }
  }
  // Firstziegel
  const caps = 10;
  for (let i = 0; i < caps; i++) {
    const l = len / caps;
    const cap = new CylinderGeometry(0.036, 0.05, l * 1.12, 10, 1);
    part.add(cap, { at: [0, PEAK + 0.046, -len / 2 + (i + 0.5) * l], rot: [Math.PI / 2, 0, 0], color: new Color('#ffffff').multiplyScalar(0.72 + hash2(i, variant + 9) * 0.28), uv: 'flat' });
  }
  return part.build();
}

function glassGeometry(open) {
  const part = new Part();
  for (const side of Object.keys(SIDES)) for (const o of open[side]) {
    if (o.door) continue;
    part.add(new PlaneGeometry(o.w, o.h), { ...onWall(side, o.x, o.y + o.h / 2, -0.05), uv: 'keep' });
  }
  return part.build();
}

function blob(r, seed) {
  const g = new IcosahedronGeometry(r, 2);
  const p = g.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Gleiche Ecke -> gleicher Versatz, damit keine Risse entstehen
    const k = 1 + (hash2(Math.round(v.x * 900) + seed, Math.round(v.y * 900) * 3 + Math.round(v.z * 900) * 7) - 0.5) * 0.26;
    p.setXYZ(i, v.x * k, Math.max(-r * 0.6, v.y * k * 0.85), v.z * k);
  }
  // Weiche Normalen aus der Lage: rundes Blattwerk statt sichtbarer Dreiecke
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

function trimGeometry(open, variant, fine) {
  const part = new Part();
  const wood = (geoW, geoH, geoD, opt, color = TIMBER, r = 0.007) => part.add(
    fine ? bevel(geoW, geoH, geoD, r) : new BoxGeometry(geoW, geoH, geoD), { color, uv: 'grain', scale: 1.6, ...opt });
  const shutter = SHUTTERS[variant % SHUTTERS.length];

  // --- Fachwerk an den Giebeln ---
  for (const side of ['front', 'back']) {
    const on = (x, y, rz = 0) => { const o = onWall(side, x, y, 0.008); return { at: o.at, rot: [0, o.rot[1], rz] }; };
    wood(W + 0.02, 0.06, 0.04, on(0, EAVE - 0.03));
    if (side === 'front') { // Rahmenhölzer neben dem Dachfenster
      for (const sx of [-1, 1]) wood(0.045, 0.34, 0.036, on(sx * 0.125, EAVE + 0.15));
      wood(0.42, 0.045, 0.036, on(0, EAVE + 0.25));
    } else {
      wood(0.05, PEAK - EAVE - 0.06, 0.036, on(0, (PEAK + EAVE) / 2 - 0.03));
      for (const sx of [-1, 1]) wood(0.045, 0.34, 0.034, on(sx * 0.15, EAVE + 0.13, sx * 0.72));
    }
    // Ortgangbretter unter der Dachkante
    const l = (H + OVER_X) / Math.cos(PITCH);
    for (const sx of [-1, 1]) {
      const z = (side === 'front' ? 1 : -1) * (H + OVER_Z - 0.012);
      const mid = (H + OVER_X) / 2;
      part.add(fine ? bevel(l, 0.075, 0.024, 0.006) : new BoxGeometry(l, 0.075, 0.024), {
        at: [sx * mid, PEAK - mid * TAN + 0.0, z], rot: [0, 0, -sx * PITCH], color: '#7a563a', uv: 'grain', scale: 1.6,
      });
    }
  }

  // --- Dachrinne, Fallrohr, Sparrenköpfe ---
  const len = W + OVER_Z * 2;
  const gx = H + OVER_X + 0.02;
  const gy = EAVE - OVER_X * TAN + 0.02;
  for (const sx of [-1, 1]) {
    part.add(new CylinderGeometry(0.028, 0.028, len, fine ? 8 : 5), { at: [sx * gx, gy, 0], rot: [Math.PI / 2, 0, 0], color: SLATE });
    if (!fine) continue;
    const px = H + 0.03;
    part.add(new CylinderGeometry(0.015, 0.015, gy - 0.1, 7), { at: [sx * px, (gy - 0.1) / 2 + 0.06, -H + 0.12], color: SLATE });
    part.add(new CylinderGeometry(0.015, 0.015, 0.16, 7), { at: [sx * (px + gx) / 2, gy - 0.02, -H + 0.12], rot: [0, 0, sx * -1.15], color: SLATE });
    for (let i = 0; i < 7; i++) {
      const z = -H + 0.06 + (i * (W - 0.12)) / 6;
      wood(0.17, 0.04, 0.04, { at: [sx * (H + 0.045), EAVE - 0.045 * TAN - 0.035, z], rot: [0, 0, -sx * PITCH] }, '#7a563a', 0.005);
    }
  }

  // --- Fenster, Läden, Tür ---
  for (const side of Object.keys(SIDES)) for (const o of open[side]) {
    const cy = o.y + o.h / 2;
    const on = (x, y, out) => onWall(side, x, y, out);
    if (o.door) {
      wood(o.w, o.h, 0.03, on(o.x, o.y + o.h / 2, -0.045), '#5f3f2b');
      if (fine) {
        for (const dx of [-0.075, 0, 0.075]) wood(0.066, o.h - 0.06, 0.014, on(o.x + dx, cy, -0.027), '#734d34', 0.004);
        for (const dy of [0.1, o.h - 0.1]) part.add(new BoxGeometry(o.w - 0.04, 0.02, 0.008), { ...on(o.x, o.y + dy, -0.017), color: '#33302e' });
        part.add(new IcosahedronGeometry(0.014, 1), { ...on(o.x + 0.08, cy - 0.02, -0.008), color: '#d8b36a' });
      }
      for (const sx of [-1, 1]) wood(0.045, o.h + 0.02, 0.05, on(o.x + sx * (o.w / 2 + 0.018), cy, 0.005));
      wood(o.w + 0.13, 0.055, 0.06, on(o.x, o.y + o.h + 0.022, 0.008));
      continue;
    }
    // Blendrahmen und Sprossen sitzen in der Laibung
    const f = 0.02;
    const frameCol = '#f3eee2';
    const bar = (w, h, x, y) => part.add(new BoxGeometry(w, h, 0.022), { ...on(x, y, -0.042), color: frameCol });
    bar(f, o.h, o.x - o.w / 2 + f / 2, cy); bar(f, o.h, o.x + o.w / 2 - f / 2, cy);
    bar(o.w, f, o.x, o.y + f / 2); bar(o.w, f, o.x, o.y + o.h - f / 2);
    bar(0.013, o.h, o.x, cy); bar(o.w, 0.013, o.x, cy + (o.attic ? 0 : 0.03));
    // Fensterbank und Sturz
    part.add(fine ? bevel(o.w + 0.06, 0.028, 0.075, 0.008) : new BoxGeometry(o.w + 0.06, 0.028, 0.075), { ...on(o.x, o.y - 0.012, 0.012), color: SILL });
    if (o.attic) continue;
    wood(o.w + 0.07, 0.042, 0.032, on(o.x, o.y + o.h + 0.02, 0.004));
    const sw = 0.088;
    for (const sx of [-1, 1]) {
      const x = o.x + sx * (o.w / 2 + sw / 2 + 0.006);
      if (Math.abs(x) + sw / 2 > H - 0.005) continue;
      if (side === 'front' && Math.abs(x) - sw / 2 < 0.17) continue; // Platz für den Türrahmen
      wood(sw, o.h + 0.01, 0.018, on(x, cy, 0.012), shutter, 0.005);
      if (fine) for (let k = 0; k < 6; k++) {
        const s = on(x, o.y + 0.035 + (k * (o.h - 0.07)) / 5, 0.022);
        part.add(new BoxGeometry(sw - 0.026, 0.022, 0.009), { at: s.at, rot: s.rot, color: new Color(shutter).multiplyScalar(k % 2 ? 1.12 : 1.02), uv: 'flat' });
      }
    }
    // Blumenkästen an den vorderen Fenstern
    if (side === 'front' && variant !== 2) {
      wood(o.w + 0.03, 0.05, 0.06, on(o.x, o.y - 0.045, 0.045), '#7a563a');
      const n = fine ? 5 : 2;
      for (let k = 0; k < n; k++) {
        const x = o.x + (k / (n - 1) - 0.5) * (o.w - 0.02);
        const a = on(x, o.y - 0.008, 0.05);
        part.add(new IcosahedronGeometry(fine ? 0.026 : 0.04, 1), { ...a, color: '#4d7f3a' });
        if (fine) part.add(new IcosahedronGeometry(0.014, 0), { ...on(x + 0.008, o.y + 0.016, 0.066), color: k % 2 ? '#e88aa6' : '#f3e9f2' });
      }
    }
  }

  // --- Vordach über der Tür ---
  if (variant !== 0) {
    const y = BASE + 0.47 + 0.09;
    for (const sx of [-1, 1]) {
      const b = onWall('front', sx * 0.15, y - 0.045, 0.06);
      wood(0.028, 0.028, 0.17, { at: b.at, rot: [-0.75, 0, 0] });
    }
    for (let i = 0; i < 3; i++) {
      const b = onWall('front', 0, y + 0.075 - i * 0.026, 0.035 + i * 0.05);
      part.add(fine ? bevel(0.4, 0.018, 0.075, 0.005) : new BoxGeometry(0.4, 0.018, 0.075), { at: b.at, rot: [0.42, 0, 0], color: '#8a6243', uv: 'grain', scale: 1.6 });
    }
  }

  // --- Schornsteintopf ---
  const [cx, cz] = chimneyAt(variant);
  part.add(new CylinderGeometry(0.036, 0.046, 0.1, fine ? 10 : 6), { at: [cx, PEAK + 0.32, cz], color: '#b5694a' });

  // --- Garten: Büsche an den Hausecken, Blüten, Trittstein ---
  const shrubs = [[-0.63, 0.5, 0.13], [-0.68, 0.3, 0.105], [-0.5, 0.64, 0.1], [0.62, 0.38, 0.12], [0.5, 0.64, 0.085]];
  shrubs.forEach(([x, z, r], i) => {
    const geo = fine ? blob(r, i + variant * 5) : new IcosahedronGeometry(r, 1);
    part.add(geo, { at: [x, r * 0.5, z], color: i % 2 ? '#5c9444' : '#4b8238', shade: (vx, vy, vz) => (0.42 + Math.min(1, Math.max(0, vy) / (r * 1.3)) * 0.62)
      * (fine ? 0.72 + hash2(Math.round(vx * 900), Math.round(vy * 900) * 3 + Math.round(vz * 900) * 7) * 0.6 : 1) });
    if (!fine) return;
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + i;
      part.add(new IcosahedronGeometry(0.016, 0), { at: [x + Math.cos(a) * r * 0.62, r * (0.95 + (k % 2) * 0.22), z + Math.sin(a) * r * 0.62], color: ['#e88aa6', '#f6f1ea', '#c9a2dd'][(i + variant) % 3] });
    }
  });
  return part.build();
}

// Blick ins Zimmer: Vorhänge am Rand, warmes Lampenlicht in der Mitte (leuchtet, Glas spiegelt darüber)
let roomTex = null;
function roomTexture() {
  if (roomTex) return roomTex;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2a2320';
  ctx.fillRect(0, 0, 64, 96);
  const g = ctx.createRadialGradient(32, 44, 3, 32, 50, 46);
  g.addColorStop(0, '#ffe3a4'); g.addColorStop(0.35, '#d8954a'); g.addColorStop(1, 'rgba(60, 40, 30, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 96);
  for (const side of [0, 1]) for (let k = 0; k < 5; k++) {
    const w = 4;
    ctx.fillStyle = k % 2 ? 'rgba(236, 214, 178, 0.75)' : 'rgba(190, 160, 122, 0.75)';
    ctx.fillRect(side ? 64 - (k + 1) * w : k * w, 0, w, 96 - k * 5);
  }
  roomTex = new CanvasTexture(c);
  roomTex.colorSpace = SRGBColorSpace;
  return roomTex;
}

const cache = new Map();
function houseGeometries(variant) {
  if (!cache.has(variant)) {
    const open = openings(variant);
    cache.set(variant, {
      wall: wallGeometry(open), stoneNear: stoneGeometry(variant, true), stoneFar: stoneGeometry(variant, false), roof: roofGeometry(variant), glass: glassGeometry(open),
      trimNear: trimGeometry(open, variant, true), trimFar: trimGeometry(open, variant, false),
    });
  }
  return cache.get(variant);
}

// Weicher Kontaktschatten am Boden (eingebacken, kostet keine Echtzeit-Berechnung)
let shadowTex = null;
let shadowGeo = null;
export function contactShadow() {
  if (!shadowTex) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const dx = Math.max(0, Math.abs(x - 63.5) - 37), dy = Math.max(0, Math.abs(y - 63.5) - 37);
      const a = Math.max(0, 1 - Math.hypot(dx, dy) / 25);
      img.data[(y * 128 + x) * 4 + 3] = Math.round(a * a * 150);
    }
    ctx.putImageData(img, 0, 0);
    shadowTex = new CanvasTexture(c);
    shadowGeo = new PlaneGeometry(1.95, 1.95);
    shadowGeo.rotateX(-Math.PI / 2);
    SHARED_GEOS.add(shadowGeo);
  }
  const m = new Mesh(shadowGeo, new MeshBasicMaterial({ map: shadowTex, color: '#1c2a12', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.position.y = 0.04; // knapp über der Grasfläche des Plateaus (+0,03)
  m.raycast = () => {};
  return m;
}

export function buildHouse(textures, index, seed) {
  const pick = (list, salt) => list[Math.floor(hash2(seed + salt, index * 1.7 + salt) * list.length) % list.length];
  const variant = index % VARIANTS;
  const geo = houseGeometries(variant);
  const house = new Group();
  house.userData.isHouse = true;
  house.scale.setScalar(1.02 + (index % 3) * 0.06);

  const mesh = (g, mat, cast = true) => {
    const m = new Mesh(g, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  };
  house.add(contactShadow());
  house.add(mesh(geo.wall, new MeshStandardMaterial({ color: pick(WALL_TINTS, 3), vertexColors: true, map: textures.stuccoMap, normalMap: textures.stuccoNormal, roughness: 0.92 })));
  house.add(mesh(geo.roof, new MeshStandardMaterial({ color: pick(ROOF_TINTS, 11), vertexColors: true, map: textures.roofMap, normalMap: textures.roofNormal, roughnessMap: textures.roofRough, roughness: 1.0 })));
  house.add(mesh(geo.glass, new MeshStandardMaterial({ color: '#20262c', emissive: '#ffffff', emissiveMap: roomTexture(), emissiveIntensity: 0.62, roughness: 0.06, metalness: 0.35 }), false));

  const stoneMat = new MeshStandardMaterial({ vertexColors: true, map: textures.masonryMap, normalMap: textures.masonryNormal, roughness: 0.95 });
  const trimMat = new MeshStandardMaterial({ vertexColors: true, map: textures.woodMap, normalMap: textures.woodNormal, roughness: 0.8 });
  const near = new Group();
  near.add(mesh(geo.stoneNear, stoneMat), mesh(geo.trimNear, trimMat));
  const far = new Group();
  far.add(mesh(geo.stoneFar, stoneMat), mesh(geo.trimFar, trimMat));
  const lod = new LOD();
  lod.addLevel(near, 0);
  lod.addLevel(far, LOD_DISTANCE, 0.08);
  house.add(lod);
  return house;
}
