// Gemeinsame Helfer und Geometrien der 3D-Inselwelt (von scene.js und allen scene-*.js-Teilmodulen genutzt)
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, FogExp2,
  HemisphereLight, DirectionalLight, Group, Mesh,
  MeshStandardMaterial, MeshBasicMaterial, ShaderMaterial,
  CylinderGeometry, ConeGeometry, BoxGeometry, OctahedronGeometry,
  SphereGeometry, TorusGeometry, PlaneGeometry, TubeGeometry, IcosahedronGeometry,
  QuadraticBezierCurve3, Vector3, Vector4, Raycaster, Vector2, MathUtils,
  SRGBColorSpace, PCFShadowMap, DoubleSide, ACESFilmicToneMapping, InstancedMesh, Object3D,
  BufferGeometry, Float32BufferAttribute, BackSide, Sprite, SpriteMaterial,
} from 'three';
import { createStylizedTextures, createProceduralEnvMap } from './textures.js';
import { CanvasTexture } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { pulseValue } from './dates.js';
import { smooth01, islandProfileY } from './terrain.js';

export function hash2(a, b) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function makeOrganicCylinder(radiusTop, radiusBottom, height, radialSegs, seed, wobble = 0.075, heightSegs = 1) {
  const geo = new CylinderGeometry(radiusTop, radiusBottom, height, radialSegs, heightSegs);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const r = Math.hypot(vx, vz);
    if (r > 0.01) {
      const ang = Math.atan2(vz, vx);
      const hNorm = (vy / Math.max(0.01, height)) + 0.5;
      const strata = heightSegs > 1 ? Math.sin(hNorm * Math.PI * 3.0 + seed) * 0.028 : 0;
      const n = (Math.sin(ang * 3 + seed) * 0.48 + Math.cos(ang * 5 - seed * 1.7) * 0.34 + Math.sin(ang * 7 + seed * 2.3) * 0.18) * wobble + strata;
      pos.setX(i, vx * (1 + n));
      pos.setZ(i, vz * (1 + n));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export function coastNoise(ang, seed, wobble) {
  return (Math.sin(ang * 3 + seed) * 0.48 + Math.cos(ang * 5 - seed * 1.7) * 0.34 + Math.sin(ang * 7 + seed * 2.3) * 0.18) * wobble;
}

// --- Küsten-Mathematik: exakt dieselben Ringe/Noise wie makeSoftIsland -----------------------
export const ISLAND_RINGS = [0, 0.18, 0.36, 0.52, 0.64, 0.73, 0.80, 0.86, 0.91, 0.955, 1.0, 1.06, 1.13, 1.21];
export const WATER_Y = -0.16;


// Höhe des Insel-Mesh (linear zwischen den Ringen interpoliert) beim Radiusfaktor f
export function islandMeshY(f, topY) {
  const R = ISLAND_RINGS;
  if (f >= R[R.length - 1]) return -0.5;
  for (let i = 0; i < R.length - 1; i++) {
    if (f <= R[i + 1]) {
      const t = (f - R[i]) / (R[i + 1] - R[i]);
      return islandProfileY(R[i], topY) + (islandProfileY(R[i + 1], topY) - islandProfileY(R[i], topY)) * t;
    }
  }
  return -0.5;
}

export function coastWobble(ang, seed, f) {
  return 1 + coastNoise(ang, seed, 0.075) * smooth01(0.3, 0.8, f);
}

// Radiusfaktor f zu einem lokalen Abstand r (Küsten-Noise ist ab f >= 0.8 konstant)
export function coastFactorAt(r, ang, radius, seed) {
  return r / (radius * coastWobble(ang, seed, 1));
}

// Terrainhöhe an einem lokalen Punkt (Insel-Koordinaten)
export function coastTerrainY(x, z, radius, seed, topY = 0.95) {
  const r = Math.hypot(x, z);
  const ang = Math.atan2(z, x);
  return islandMeshY(coastFactorAt(r, ang, radius, seed), topY);
}

// Sanfte Bodenwellen der Wiese, wie im Insel-Netz (makeSoftIsland); r = Abstand, f = Radiusfaktor
export function meadowWave(ang, r, f, seed) {
  return Math.sin(ang * 2 + seed) * 0.05 * (1 - f) + Math.cos(r * 0.9 + seed) * 0.035;
}

// Terrainhöhe inklusive Bodenwellen: für alles, was sichtbar auf dem Boden steht (Bäume, Gras, Steine)
export function meadowY(x, z, radius, seed, topY = 0.95) {
  const r = Math.hypot(x, z);
  const ang = Math.atan2(z, x);
  let f = r / radius;
  for (let i = 0; i < 3; i++) f = r / (radius * coastWobble(ang, seed, f));
  // Ab dem Ring 0,64 läuft die Welle bis zum nächsten Netzring aus
  const wave = f <= 0.64 ? meadowWave(ang, r, f, seed) : meadowWave(ang, r, 0.64, seed) * Math.max(0, 1 - (f - 0.64) / 0.09);
  return islandMeshY(f, topY) + wave;
}

// Radius der realen Wasserlinie (Terrainhöhe == waterY) beim Winkel ang
export function coastWaterlineR(ang, radius, seed, topY = 0.95, waterY = WATER_Y) {
  let lo = 0.8, hi = 1.21;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (islandMeshY(mid, topY) > waterY) lo = mid; else hi = mid;
  }
  const f = (lo + hi) / 2;
  return radius * f * coastWobble(ang, seed, f);
}

// Fels-Oberfläche: körnige, rissige Steintextur ohne Schichtstreifen (die Klippen-Textur ergäbe Ringlinien auf Blöcken)
export function makeRockSurfaceTextures() {
  const S = 256;
  const mk = () => { const c = document.createElement('canvas'); c.width = S; c.height = S; return c; };
  let seed = 4242;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const grid = new Float32Array(16 * 16);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  const vn = (x, y, per) => {
    const fx = x * per, fy = y * per;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const g = (ix, iy) => grid[(((iy % per) + per) % per) * 16 + (((ix % per) + per) % per) * 16 % 256] ?? 0;
    const a = g(x0, y0), b = g(x0 + 1, y0), c = g(x0, y0 + 1), e = g(x0 + 1, y0 + 1);
    return (a + (b - a) * sx) * (1 - sy) + (c + (e - c) * sx) * sy;
  };
  const fbm = (x, y) => vn(x, y, 4) * 0.5 + vn(x, y, 8) * 0.3 + vn(x, y, 16) * 0.2;
  const col = mk(), hgt = mk(), rgh = mk();
  const ci = col.getContext('2d').createImageData(S, S);
  const hi = hgt.getContext('2d').createImageData(S, S);
  const ri = rgh.getContext('2d').createImageData(S, S);
  const H = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      const n = fbm(u, v);
      const grain = rnd();
      // Risse: schmale dunkle Linien entlang Nullstellen eines Noise-Feldes
      const crack = Math.abs(fbm(u * 1.0 + 0.37, v * 1.0 + 0.11) - 0.5);
      const cr = Math.max(0, 1 - crack * 28);
      const i = (y * S + x) * 4;
      const base = 200 + (n - 0.5) * 50 + (grain - 0.5) * 22 - cr * 70;
      ci.data[i] = base; ci.data[i + 1] = base * 0.96; ci.data[i + 2] = base * 0.88; ci.data[i + 3] = 255;
      H[y * S + x] = n * 0.6 + grain * 0.12 - cr * 0.5;
      const rv = Math.round(255 * Math.min(1, 0.86 + cr * 0.1 + (grain - 0.5) * 0.06));
      ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = rv; ri.data[i + 3] = 255;
    }
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const g = Math.round(Math.max(0, Math.min(1, H[y * S + x])) * 255);
      hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = g; hi.data[i + 3] = 255;
    }
  }
  col.getContext('2d').putImageData(ci, 0, 0);
  hgt.getContext('2d').putImageData(hi, 0, 0);
  rgh.getContext('2d').putImageData(ri, 0, 0);
  // Normal-Map aus Höhe
  const nrm = mk();
  const ni = nrm.getContext('2d').createImageData(S, S);
  const at = (x, y) => H[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 2.2;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * S + x) * 4;
      ni.data[i] = Math.round((-dx / len * 0.5 + 0.5) * 255);
      ni.data[i + 1] = Math.round((-dy / len * 0.5 + 0.5) * 255);
      ni.data[i + 2] = Math.round((1 / len * 0.5 + 0.5) * 255);
      ni.data[i + 3] = 255;
    }
  }
  nrm.getContext('2d').putImageData(ni, 0, 0);
  const tex = (c, color) => { const t = new CanvasTexture(c); if (color) t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = 1000; t.repeat.set(1.5, 1.5); return t; };
  return { map: tex(col, true), normalMap: tex(nrm, false), roughnessMap: tex(rgh, false) };
}

// Organisch skulptierter, geschichteter Felsblock mit Vertex-Farbverlauf
export function makeBoulderGeometry(seed = 1, detail = 2) {
  const geo = new IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position;
  const colors = [];
  const n3 = (x, y, z) =>
    Math.sin(x * 2.1 + seed) * Math.cos(z * 1.7 - seed * 0.7) * 0.5
    + Math.sin(y * 2.9 - z * 2.3 + seed * 1.3) * 0.3
    + Math.cos(x * 4.7 + y * 3.9 + z * 5.1 + seed * 2.1) * 0.2;
  const wet = new Color('#5f5a50');
  const mid = new Color('#b3a891');
  const dry = new Color('#cfc4ad');
  const moss = new Color('#7f8f5a');
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len, ny = y / len, nz = z / len;
    let d = 1 + n3(nx, ny, nz) * 0.26 + n3(nx * 2.3, ny * 2.3, nz * 2.3) * 0.12;
    // Zerklüftung: einzelne Kerben
    d -= Math.max(0, n3(nx * 3.1 + 4, ny * 3.1, nz * 3.1 - 2) - 0.35) * 0.22;
    x = nx * d * 1.12; z = nz * d * 0.92;
    y = ny * d * 0.66;
    // Schichtung: horizontale Stufen leicht herausarbeiten
    const tiltY = y + nx * 0.08 - nz * 0.05;
    const band = Math.round((tiltY + 0.66) / 0.24);
    const yb = -0.66 + band * 0.24;
    y = y + (yb - tiltY) * 0.07;
    // oben leicht abgeflacht
    if (y > 0.42) y = 0.42 + (y - 0.42) * 0.55;
    // unten abgeflacht (Standfläche)
    if (y < -0.36) y = -0.36 + (y + 0.36) * 0.45;
    pos.setXYZ(i, x, y, z);
    const h = Math.max(0, Math.min(1, (y + 0.45) / 0.95));
    if (h < 0.35) c.copy(wet).lerp(mid, h / 0.35);
    else c.copy(mid).lerp(dry, (h - 0.35) / 0.65);
    if (ny > 0.55 && h > 0.6) {
      const m = Math.max(0, n3(nx * 1.6 + 9, ny, nz * 1.6)) * 0.7;
      c.lerp(moss, Math.min(0.45, m));
    }
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}


// Weiche Insel-Topografie: ein einziges radiales Netz vom Wiesen-Inneren über sanft abfallendes
// Küstengras bis zum flach auslaufenden Sandstrand (Vertex-Color-Blending, keine harten Scheiben).
export function makeSoftIsland(radius, seed, opts = {}) {
  const grass = new Color(opts.grass || '#ffffff');
  const grassEdge = new Color(opts.grassEdge || '#f1f0c8');
  const sand = new Color(opts.sand || '#ffffff');
  const wetSand = new Color(opts.wetSand || '#d9c9a6');
  const topY = opts.topY ?? 0.95;
  const segs = opts.segs ?? 72;
  const rings = [0, 0.18, 0.36, 0.52, 0.64, 0.73, 0.80, 0.86, 0.91, 0.955, 1.0, 1.06, 1.13, 1.21];
  const positions = [];
  const colors = [];
  const blends = [];
  const uvs = [];
  const indices = [];
  const tmp = new Color();

  for (let ri = 0; ri < rings.length; ri++) {
    const f = rings[ri];
    for (let si = 0; si <= segs; si++) {
      const ang = (si / segs) * Math.PI * 2;
      const wob = 1 + coastNoise(ang, seed, 0.075) * smooth01(0.3, 0.8, f);
      const r = radius * f * wob;
      let y;
      if (f <= 0.64) {
        y = topY + meadowWave(ang, r, f, seed);
      } else if (f <= 0.86) {
        y = topY - smooth01(0.64, 0.86, f) * (topY - 0.42);
      } else if (f <= 1.0) {
        y = 0.42 - smooth01(0.86, 1.0, f) * 0.30;
      } else {
        y = 0.12 - smooth01(1.0, 1.21, f) * 0.62;
      }
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      positions.push(x, y, z);
      uvs.push(x / 7 + 0.5, z / 7 + 0.5);
      if (f <= 0.70) tmp.copy(grass);
      else if (f <= 0.84) tmp.copy(grass).lerp(grassEdge, smooth01(0.70, 0.84, f));
      else if (f <= 0.93) tmp.copy(grassEdge).lerp(sand, smooth01(0.84, 0.93, f));
      else if (f <= 1.06) tmp.copy(sand);
      else tmp.copy(sand).lerp(wetSand, smooth01(1.06, 1.21, f));
      colors.push(tmp.r, tmp.g, tmp.b);
      blends.push(f <= 0.84 ? 0 : (f <= 0.93 ? smooth01(0.84, 0.93, f) : 1));
    }
  }
  const stride = segs + 1;
  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let si = 0; si < segs; si++) {
      const a = ri * stride + si;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geo.setAttribute('aSand', new Float32BufferAttribute(blends, 1));
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Insel-Material: Gras-Textur geht über das Attribut aSand fließend in die Sand-Textur über (inkl. Normal/Roughness)
export function makeIslandTerrainMaterial(tex) {
  const mat = new MeshStandardMaterial({
    color: '#ffffff',
    map: tex.grassMap,
    normalMap: tex.grassNormal,
    roughnessMap: tex.grassRough,
    roughness: 1.0,
    metalness: 0.0,
    vertexColors: true,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSandMap = { value: tex.sandMap };
    shader.uniforms.uSandNormal = { value: tex.sandNormal };
    shader.uniforms.uSandRough = { value: tex.sandRough };
    shader.vertexShader = 'attribute float aSand;\nvarying float vSand;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n  vSand = aSand;'
    );
    shader.fragmentShader = 'uniform sampler2D uSandMap;\nuniform sampler2D uSandNormal;\nuniform sampler2D uSandRough;\nvarying float vSand;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec4 grassTexel = texture2D( map, vMapUv );
          vec4 sandTexel = texture2D( uSandMap, vMapUv );
          vec4 sampledDiffuseColor = mix( grassTexel, sandTexel, vSand );
          diffuseColor *= sampledDiffuseColor;
        #endif
      `)
      .replace('#include <normal_fragment_maps>', `
        #ifdef USE_NORMALMAP_TANGENTSPACE
          vec3 mapN = mix( texture2D( normalMap, vNormalMapUv ).xyz, texture2D( uSandNormal, vNormalMapUv ).xyz, vSand ) * 2.0 - 1.0;
          mapN.xy *= normalScale;
          normal = normalize( tbn * mapN );
        #endif
      `)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        #ifdef USE_ROUGHNESSMAP
          roughnessFactor *= mix( texture2D( roughnessMap, vRoughnessMapUv ).g, texture2D( uSandRough, vRoughnessMapUv ).g, vSand );
        #endif
      `);
  };
  mat.customProgramCacheKey = () => 'islandTerrainBlend';
  return mat;
}

// ---------- Nummerierung für Fahnen (entspricht der Nummerierung in Namen/Daten) ----------
// Projekt: laufende Nummer in der Projektliste -> "P1", "P2", ...
export function projectFlagLabel(model, projectId) {
  const idx = model.projects.findIndex((p) => p.id === projectId);
  return 'P' + (idx + 1);
}
// Phase: Nummer aus dem Phasennamen ("Phase 0 – …" -> "0"), sonst laufende Nummer der Phase
export function phaseFlagLabel(phase) {
  const m = /Phase\s+(\d+)/i.exec(phase.name || '');
  if (m) return m[1];
  return String((phase.order ?? 0) + 1);
}
// AP: Nummer aus dem AP-Namen ("AP0.10 …" -> "0.10"), sonst Phase.Laufnummer (z. B. "2.3")
export function apFlagLabel(ap, phase) {
  const m = /^\s*AP\s*(\d+(?:\.\d+)?)/i.exec(ap.name || '');
  if (m) return m[1];
  return phaseFlagLabel(phase) + '.' + ((ap.index ?? 0) + 1);
}

// Gemeinsame Geometrien (werden bei Live-Rebuild NICHT disposed)
export const GEO = {
  foundBase: new BoxGeometry(1.18, 0.16, 1.18),
  foundInner: new BoxGeometry(0.92, 0.18, 0.92),

  wipWall: new BoxGeometry(1.06, 0.58, 1.06),
  wipScaffold: new BoxGeometry(0.06, 0.95, 0.06),
  craneMast: new BoxGeometry(0.11, 1.45, 0.11),
  craneJib: new BoxGeometry(1.15, 0.09, 0.09),
  craneCounter: new BoxGeometry(0.26, 0.16, 0.16),

  flagPole: new CylinderGeometry(0.024, 0.024, 0.82, 5),
  flagCloth: new BoxGeometry(0.34, 0.2, 0.03),

  hitCyl: new CylinderGeometry(0.42, 0.42, 0.92, 8),

  yellowDiamond: new OctahedronGeometry(0.42, 0),
  yellowBar: new BoxGeometry(0.14, 0.48, 0.14),
  yellowRing: new TorusGeometry(0.56, 0.06, 6, 16),

  redBeam: new CylinderGeometry(0.18, 0.42, 5.4, 10, 1, true),
  redDiamond: new OctahedronGeometry(0.48, 0),
  redRing: new TorusGeometry(0.72, 0.08, 6, 18),

  routeOrb: new SphereGeometry(0.38, 10, 10),
  routeArrow: new ConeGeometry(0.52, 1.25, 8),
  prioPole: new CylinderGeometry(0.025, 0.025, 0.65, 5),
  prioCrown: new OctahedronGeometry(0.2, 0),
  blockerRing: new TorusGeometry(0.62, 0.065, 6, 6),
  blockerNode: new OctahedronGeometry(0.14, 0),
};
export const SHARED_GEOS = new Set(Object.values(GEO));


// Für die Teilmodule wieder bereitgestellt
export { smooth01, islandProfileY, ACESFilmicToneMapping, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute, FogExp2, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry, OrbitControls, PCFShadowMap, PerspectiveCamera, PlaneGeometry, QuadraticBezierCurve3, Raycaster, SRGBColorSpace, Scene, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, Vector2, Vector3, Vector4, WebGLRenderer, createProceduralEnvMap, createStylizedTextures, pulseValue };
