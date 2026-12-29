// Prozedurale 512×512-Canvas-Texturen (Farbe + Normal/Bump + Roughness) & PMREM-Umgebungskarte (100 % offline)
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, EquirectangularReflectionMapping, PMREMGenerator, NoColorSpace } from 'three';

function seededRand(seed) {
  let s = (seed >>> 0) || 1234567;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function toTexture(canvas, { repeat = 1, isColor = true } = {}) {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  if (repeat !== 1) tex.repeat.set(repeat, repeat);
  tex.colorSpace = isColor ? SRGBColorSpace : NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Kachelbarer Value-Noise (periodisch über das Texturbild)
function makeTileNoise(seed, cells) {
  const rnd = seededRand(seed);
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  return (u, v) => {
    const x = u * cells, y = v * cells;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const xa = ((x0 % cells) + cells) % cells, ya = ((y0 % cells) + cells) % cells;
    const xb = (xa + 1) % cells, yb = (ya + 1) % cells;
    const a = g[ya * cells + xa], b = g[ya * cells + xb], c = g[yb * cells + xa], d = g[yb * cells + xb];
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  };
}

function fbmTile(seed, baseCells, octaves = 4) {
  const layers = [];
  for (let o = 0; o < octaves; o++) layers.push(makeTileNoise(seed + o * 17, baseCells * Math.pow(2, o)));
  return (u, v) => {
    let sum = 0, amp = 0.5, norm = 0;
    for (const l of layers) { sum += amp * l(u, v); norm += amp; amp *= 0.5; }
    return sum / norm;
  };
}

// Höhenfeld -> Tangent-Space-Normal-Map (kachelbar)
function heightToNormalCanvas(height, S, strength = 2.2) {
  const c = makeCanvas(S);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  const at = (x, y) => height[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * S + x) * 4;
      img.data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function grayCanvas(vals, S) {
  const c = makeCanvas(S);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const v = Math.max(0, Math.min(255, Math.round(vals[i] * 255)));
    img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function createProceduralEnvMap(renderer) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#5aa8e2');
  grad.addColorStop(0.36, '#b6dcf5');
  grad.addColorStop(0.50, '#fff1d2');
  grad.addColorStop(0.58, '#4aa6c2');
  grad.addColorStop(1.0, '#164f70');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  const sunG = ctx.createRadialGradient(108, 66, 3, 108, 66, 70);
  sunG.addColorStop(0, 'rgba(255, 250, 230, 1.0)');
  sunG.addColorStop(0.3, 'rgba(255, 232, 180, 0.6)');
  sunG.addColorStop(1, 'rgba(255, 232, 180, 0.0)');
  ctx.fillStyle = sunG;
  ctx.fillRect(0, 0, 512, 256);

  const srcTex = new CanvasTexture(c);
  srcTex.mapping = EquirectangularReflectionMapping;
  srcTex.colorSpace = SRGBColorSpace;
  const pmrem = new PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(srcTex);
  srcTex.dispose();
  pmrem.dispose();
  return envRT.texture;
}

const S = 512;

function hexMix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function rgb(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }

export function createStylizedTextures() {
  // ---------- 1. Gras / Wiese mit Blumen- & Klee-Tupfern ----------
  {
    var grassColor = makeCanvas(S);
    const ctx = grassColor.getContext('2d');
    const n1 = fbmTile(101, 4, 5);
    const n2 = fbmTile(131, 16, 3);
    const img = ctx.createImageData(S, S);
    var grassH = new Float32Array(S * S);
    var grassR = new Float32Array(S * S);
    const dark = [78, 124, 52], light = [150, 196, 92], dry = [176, 186, 96];
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const a = n1(u, v), b = n2(u, v);
        let c = hexMix(dark, light, Math.min(1, Math.max(0, (a - 0.25) * 1.9)));
        c = hexMix(c, dry, Math.max(0, b - 0.62) * 1.2);
        const i = (y * S + x) * 4;
        img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
        grassH[y * S + x] = a * 0.55 + b * 0.45;
        grassR[y * S + x] = 0.86 + (b - 0.5) * 0.12;
      }
    }
    ctx.putImageData(img, 0, 0);
    const rnd = seededRand(111);
    // Einzelne Halme
    for (let i = 0; i < 9000; i++) {
      const x = rnd() * S, y = rnd() * S, l = 3 + rnd() * 6;
      ctx.strokeStyle = rnd() > 0.5 ? 'rgba(186, 222, 118, 0.35)' : 'rgba(58, 98, 42, 0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 2.5, y - l); ctx.stroke();
    }
    // Klee-Tupfer
    for (let i = 0; i < 260; i++) {
      const x = rnd() * S, y = rnd() * S;
      ctx.fillStyle = 'rgba(52, 104, 44, 0.55)';
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * 1.8, y + Math.sin(a) * 1.8, 1.7, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Blumen-Tupfer (weiß, gelb, zartrosa)
    const flowerCols = ['rgba(255, 252, 240, 0.92)', 'rgba(255, 222, 92, 0.92)', 'rgba(246, 176, 196, 0.9)'];
    for (let i = 0; i < 150; i++) {
      const x = rnd() * S, y = rnd() * S;
      ctx.fillStyle = flowerCols[Math.floor(rnd() * flowerCols.length)];
      ctx.beginPath(); ctx.arc(x, y, 1.6 + rnd() * 1.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(214, 150, 40, 0.9)';
      ctx.fillRect(x - 0.5, y - 0.5, 1.2, 1.2);
    }
  }
  const grassMap = toTexture(grassColor, { repeat: 3 });
  const grassNormal = toTexture(heightToNormalCanvas(grassH, S, 1.6), { repeat: 3, isColor: false });
  const grassRough = toTexture(grayCanvas(grassR, S), { repeat: 3, isColor: false });
  const grassBump = grassNormal;

  // ---------- 2. Geschichteter warmer Kalk-/Sandstein-Fels ----------
  const cliffColor = makeCanvas(S);
  const cliffH = new Float32Array(S * S);
  const cliffR = new Float32Array(S * S);
  {
    const ctx = cliffColor.getContext('2d');
    const n = fbmTile(202, 6, 5);
    const grain = fbmTile(222, 32, 2);
    const img = ctx.createImageData(S, S);
    const base = [206, 192, 168], dark = [150, 136, 114], light = [236, 226, 206];
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        // Horizontale Schichten mit leicht welliger Kante
        const warp = (n(u, v * 0.3) - 0.5) * 0.08;
        const layer = (v + warp) * 9;
        const lf = layer - Math.floor(layer);
        const edge = Math.min(lf, 1 - lf);
        const seam = Math.max(0, 1 - edge * 9);
        const g = grain(u, v);
        let c = hexMix(dark, base, 0.45 + n(u, v) * 0.7);
        c = hexMix(c, light, Math.max(0, g - 0.55) * 0.8);
        c = hexMix(c, dark, seam * 0.55);
        const i = (y * S + x) * 4;
        img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
        cliffH[y * S + x] = n(u, v) * 0.5 + g * 0.3 - seam * 0.45 + (Math.floor(layer) % 2) * 0.06;
        cliffR[y * S + x] = 0.88 + seam * 0.06 - (g - 0.5) * 0.06;
      }
    }
    ctx.putImageData(img, 0, 0);
    const rnd = seededRand(233);
    ctx.strokeStyle = 'rgba(104, 92, 74, 0.28)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 70; i++) {
      const x = rnd() * S, y = rnd() * S;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 10, y + 14 + rnd() * 30); ctx.stroke();
    }
  }
  const cliffMap = toTexture(cliffColor, { repeat: 2 });
  const cliffNormal = toTexture(heightToNormalCanvas(cliffH, S, 3.0), { repeat: 2, isColor: false });
  const cliffRough = toTexture(grayCanvas(cliffR, S), { repeat: 2, isColor: false });
  const cliffBump = cliffNormal;

  // ---------- 3. Feiner Sandstrand mit Rippel ----------
  const sandColor = makeCanvas(S);
  const sandH = new Float32Array(S * S);
  const sandR = new Float32Array(S * S);
  {
    const ctx = sandColor.getContext('2d');
    const n = fbmTile(303, 5, 4);
    const g = fbmTile(313, 48, 2);
    const img = ctx.createImageData(S, S);
    const base = [236, 220, 182], shade = [206, 184, 142], light = [250, 242, 216];
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const ripple = 0.5 + 0.5 * Math.sin((v * 22 + n(u, v) * 3.2 + Math.sin(u * Math.PI * 4) * 0.4) * Math.PI * 2);
        const t = n(u, v) * 0.6 + ripple * 0.25 + g(u, v) * 0.15;
        let c = hexMix(shade, base, Math.min(1, t * 1.3));
        c = hexMix(c, light, Math.max(0, g(u, v) - 0.6) * 0.9);
        const i = (y * S + x) * 4;
        img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
        sandH[y * S + x] = ripple * 0.35 + g(u, v) * 0.25 + n(u, v) * 0.2;
        sandR[y * S + x] = 0.93;
      }
    }
    ctx.putImageData(img, 0, 0);
    const rnd = seededRand(333);
    for (let i = 0; i < 40; i++) { // kleine Muschel-/Kiesel-Tupfer
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255, 250, 236, 0.7)' : 'rgba(170, 150, 120, 0.5)';
      ctx.beginPath(); ctx.ellipse(rnd() * S, rnd() * S, 2.2, 1.5, rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  const sandMap = toTexture(sandColor, { repeat: 3 });
  const sandNormal = toTexture(heightToNormalCanvas(sandH, S, 1.4), { repeat: 3, isColor: false });
  const sandRough = toTexture(grayCanvas(sandR, S), { repeat: 3, isColor: false });

  // ---------- 4. Putzfassade mit Fensterläden & warmen Fenstern ----------
  const plasterColor = makeCanvas(S);
  const plasterH = new Float32Array(S * S);
  const plasterR = new Float32Array(S * S);
  {
    const ctx = plasterColor.getContext('2d');
    const n = fbmTile(505, 8, 4);
    const img = ctx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const t = n(x / S, y / S);
        const c = hexMix([226, 214, 192], [250, 244, 230], t);
        const i = (y * S + x) * 4;
        img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
        plasterH[y * S + x] = t * 0.3;
        plasterR[y * S + x] = 0.8;
      }
    }
    ctx.putImageData(img, 0, 0);
    // Steinsockel unten
    ctx.fillStyle = '#a89f90';
    ctx.fillRect(0, S - 96, S, 96);
    for (let row = 0; row < 3; row++) {
      const y0 = S - 96 + row * 32;
      for (let bx = (row % 2) * -36; bx < S; bx += 72) {
        ctx.fillStyle = 'rgba(232, 222, 204, 0.28)';
        ctx.fillRect(bx + 4, y0 + 4, 64, 24);
        ctx.strokeStyle = 'rgba(80, 70, 58, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 2, y0 + 2, 68, 28);
      }
    }
    for (let y = S - 96; y < S; y++) for (let x = 0; x < S; x++) { plasterH[y * S + x] = 0.5; plasterR[y * S + x] = 0.92; }

    const drawWin = (wx, wy, w, h) => {
      // Fensterläden links/rechts (warmes Holzgrün)
      const sw = w * 0.42;
      for (const sx of [wx - sw - 6, wx + w + 6]) {
        ctx.fillStyle = '#5f7f62';
        ctx.fillRect(sx, wy - 4, sw, h + 8);
        ctx.strokeStyle = 'rgba(40, 60, 42, 0.6)';
        ctx.lineWidth = 2;
        ctx.strokeRect(sx, wy - 4, sw, h + 8);
        ctx.strokeStyle = 'rgba(40, 60, 42, 0.4)';
        for (let k = 1; k < 7; k++) {
          const yy = wy - 4 + (k * (h + 8)) / 7;
          ctx.beginPath(); ctx.moveTo(sx + 3, yy); ctx.lineTo(sx + sw - 3, yy); ctx.stroke();
        }
      }
      // Rahmen
      ctx.fillStyle = '#6a4c36';
      ctx.fillRect(wx - 6, wy - 6, w + 12, h + 12);
      // warmes Licht mit Verlauf
      const g = ctx.createLinearGradient(wx, wy, wx, wy + h);
      g.addColorStop(0, '#fff1c2');
      g.addColorStop(1, '#f6bf62');
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, w, h);
      ctx.fillStyle = '#6a4c36';
      ctx.fillRect(wx + w / 2 - 2, wy, 4, h);
      ctx.fillRect(wx, wy + h / 2 - 2, w, 4);
      // Sims
      ctx.fillStyle = '#9a8c78';
      ctx.fillRect(wx - sw - 10, wy + h + 6, w + 2 * sw + 20, 8);
      for (let y = Math.floor(wy - 6); y < wy + h + 6; y++) for (let x = Math.floor(wx - 6); x < wx + w + 6; x++) plasterH[y * S + x] = 0.62;
    };
    drawWin(118, 120, 84, 104);
    drawWin(330, 120, 84, 104);
    // Tür mittig (über zwei Seiten der Box verteilt – dezent)
    ctx.fillStyle = '#5c4033';
    ctx.fillRect(226, 300, 60, 116);
    ctx.fillStyle = '#c9a46a';
    ctx.beginPath(); ctx.arc(276, 360, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  const plasterMap = toTexture(plasterColor, { repeat: 1 });
  const plasterNormal = toTexture(heightToNormalCanvas(plasterH, S, 1.2), { repeat: 1, isColor: false });
  const plasterRough = toTexture(grayCanvas(plasterR, S), { repeat: 1, isColor: false });

  // ---------- 5. Dachziegel ----------
  const roofColor = makeCanvas(S);
  const roofH = new Float32Array(S * S);
  const roofR = new Float32Array(S * S);
  {
    const ctx = roofColor.getContext('2d');
    const img = ctx.createImageData(S, S);
    const rows = 16, cols = 12;
    const rh = S / rows, cw = S / cols;
    const rnd = seededRand(606);
    const tone = new Float32Array(rows * cols);
    for (let i = 0; i < tone.length; i++) tone[i] = rnd();
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const row = Math.floor(y / rh);
        const off = (row % 2) * cw * 0.5;
        const col = Math.floor((x + off) / cw);
        const fx = ((x + off) % cw) / cw;
        const fy = (y % rh) / rh;
        const t = tone[(row % rows) * cols + (col % cols)];
        // Rundziegel: hell in der Mitte, dunkel an den Fugen, Schatten unter der oberen Reihe
        const curve = Math.sin(fx * Math.PI);
        let shade = 0.72 + curve * 0.3 + (t - 0.5) * 0.14 - Math.pow(1 - fy, 3) * 0.28;
        if (fx < 0.05 || fx > 0.95) shade -= 0.18;
        shade = Math.max(0.35, Math.min(1.12, shade));
        const i = (y * S + x) * 4;
        const v = Math.round(232 * shade);
        img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
        roofH[y * S + x] = curve * 0.6 + fy * 0.25 + (fy < 0.08 ? -0.3 : 0);
        roofR[y * S + x] = 0.5 + (1 - curve) * 0.15;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const roofMap = toTexture(roofColor, { repeat: 2 });
  const roofNormal = toTexture(heightToNormalCanvas(roofH, S, 2.6), { repeat: 2, isColor: false });
  const roofRough = toTexture(grayCanvas(roofR, S), { repeat: 2, isColor: false });

  // ---------- 6. Kopfsteinpflaster (Wege, Brückenboden) ----------
  const cobbleColor = makeCanvas(S);
  const cobbleH = new Float32Array(S * S);
  const cobbleR = new Float32Array(S * S);
  {
    const ctx = cobbleColor.getContext('2d');
    const img = ctx.createImageData(S, S);
    const rnd = seededRand(707);
    // Jittered grid Voronoi
    const N = 10;
    const pts = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pts.push({ x: (i + 0.5 + (rnd() - 0.5) * 0.55) / N, y: (j + 0.5 + (rnd() - 0.5) * 0.55) / N, t: rnd() });
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        let d1 = 9, d2 = 9, tp = 0;
        for (const p of pts) {
          let dx = Math.abs(u - p.x); if (dx > 0.5) dx = 1 - dx;
          let dy = Math.abs(v - p.y); if (dy > 0.5) dy = 1 - dy;
          const d = Math.hypot(dx, dy);
          if (d < d1) { d2 = d1; d1 = d; tp = p.t; } else if (d < d2) { d2 = d; }
        }
        const edge = d2 - d1;
        const mortar = Math.max(0, 1 - edge * 28);
        const dome = Math.min(1, edge * 9);
        const g = 0.62 + tp * 0.22 + dome * 0.12;
        const c = hexMix([196, 186, 170], [150, 140, 124], mortar);
        const i = (y * S + x) * 4;
        img.data[i] = c[0] * g * 1.35; img.data[i + 1] = c[1] * g * 1.35; img.data[i + 2] = c[2] * g * 1.35; img.data[i + 3] = 255;
        cobbleH[y * S + x] = Math.sqrt(dome) * 0.8 - mortar * 0.3;
        cobbleR[y * S + x] = 0.78 + mortar * 0.15;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const cobbleMap = toTexture(cobbleColor, { repeat: 2 });
  const cobbleNormal = toTexture(heightToNormalCanvas(cobbleH, S, 3.2), { repeat: 2, isColor: false });
  const cobbleRough = toTexture(grayCanvas(cobbleR, S), { repeat: 2, isColor: false });

  // ---------- 7. Hausputz (ohne aufgemalte Fenster; unten Schmutzkante, feine Läufer) ----------
  const stuccoColor = makeCanvas(S);
  const stuccoH = new Float32Array(S * S);
  {
    const ctx = stuccoColor.getContext('2d');
    const img = ctx.createImageData(S, S);
    const cloud = fbmTile(811, 4, 4);
    const grain = fbmTile(823, 64, 2);
    const streak = makeTileNoise(829, 48);
    for (let y = 0; y < S; y++) {
      const h = 1 - y / S; // 0 = Boden, 1 = First
      const grime = Math.max(0, 1 - Math.max(0, h - 0.1) / 0.2);
      for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const c = cloud(u, v), g = grain(u, v);
        let t = 0.9 + (c - 0.5) * 0.2 + (g - 0.5) * 0.1;
        t -= Math.max(0, streak(u, v * 0.06) - 0.62) * 0.28;
        const d = grime * (0.35 + c * 0.65);
        const i = (y * S + x) * 4;
        img.data[i] = 255 * t * (1 - d * 0.3);
        img.data[i + 1] = 252 * t * (1 - d * 0.33);
        img.data[i + 2] = 246 * t * (1 - d * 0.42);
        img.data[i + 3] = 255;
        stuccoH[y * S + x] = g * 0.5 + c * 0.35;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const stuccoMap = toTexture(stuccoColor);
  const stuccoNormal = toTexture(heightToNormalCanvas(stuccoH, S, 1.5), { isColor: false });

  // ---------- 8. Bruchsteinmauerwerk ----------
  const M = 256;
  const masonryColor = makeCanvas(M);
  const masonryH = new Float32Array(M * M);
  {
    const ctx = masonryColor.getContext('2d');
    const img = ctx.createImageData(M, M);
    const rnd = seededRand(907);
    const grain = fbmTile(911, 16, 3);
    const rows = 7;
    const courses = [];
    for (let r = 0; r < rows; r++) {
      const cuts = [];
      let x = rnd() * 0.12;
      while (x < 0.98) { cuts.push({ x, t: rnd(), w: rnd() }); x += 0.13 + rnd() * 0.15; }
      courses.push(cuts);
    }
    for (let y = 0; y < M; y++) {
      for (let x = 0; x < M; x++) {
        const u = x / M, v = y / M;
        const g = grain(u, v);
        const vv = v * rows + (g - 0.5) * 0.16;
        const r = ((Math.floor(vv) % rows) + rows) % rows;
        const fy = vv - Math.floor(vv);
        const cuts = courses[r];
        const uu = (u + (g - 0.5) * 0.02 + 1) % 1;
        let k = cuts.length - 1;
        for (let q = 0; q < cuts.length; q++) if (cuts[q].x <= uu) k = q;
        if (uu < cuts[0].x) k = cuts.length - 1;
        const x0 = cuts[k].x, x1 = cuts[(k + 1) % cuts.length].x;
        const dl = (uu - x0 + 1) % 1, dr = (x1 - uu + 1) % 1;
        const edge = Math.min(fy, 1 - fy, Math.min(dl, dr) * rows);
        const dome = Math.min(1, edge * 6);
        const stone = hexMix(hexMix([206, 196, 178], [168, 158, 144], cuts[k].t), [214, 190, 158], cuts[k].w * 0.5);
        const c = hexMix([142, 132, 116], stone, Math.min(1, dome * 1.4));
        const s = 0.86 + g * 0.34;
        const i = (y * M + x) * 4;
        img.data[i] = Math.min(255, c[0] * s * 1.1); img.data[i + 1] = Math.min(255, c[1] * s * 1.1); img.data[i + 2] = Math.min(255, c[2] * s * 1.1); img.data[i + 3] = 255;
        masonryH[y * M + x] = Math.sqrt(dome) * 0.8 + g * 0.35;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const masonryMap = toTexture(masonryColor);
  const masonryNormal = toTexture(heightToNormalCanvas(masonryH, M, 2.4), { isColor: false });

  // ---------- 9. Holz: helle, neutrale Maserung entlang u (Farbton kommt vom Bauteil) ----------
  const woodColor = makeCanvas(M);
  const woodH = new Float32Array(M * M);
  {
    const ctx = woodColor.getContext('2d');
    const img = ctx.createImageData(M, M);
    const bend = makeTileNoise(1009, 4);
    const fibre = makeTileNoise(1013, 64);
    for (let y = 0; y < M; y++) {
      for (let x = 0; x < M; x++) {
        const u = x / M, v = y / M;
        const b = bend(u, v);
        const ring = 0.5 + 0.5 * Math.sin((v * 9 + b * 1.6) * Math.PI * 2);
        const f = fibre(u * 0.0625, v);
        const t = 0.74 + ring * 0.12 + f * 0.24;
        const i = (y * M + x) * 4;
        img.data[i] = Math.min(255, 255 * t); img.data[i + 1] = Math.min(255, 252 * t); img.data[i + 2] = Math.min(255, 247 * t); img.data[i + 3] = 255;
        woodH[y * M + x] = f * 0.6 + ring * 0.25;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const woodMap = toTexture(woodColor);
  const woodNormal = toTexture(heightToNormalCanvas(woodH, M, 1.4), { isColor: false });

  return {
    grassMap, grassBump, grassNormal, grassRough,
    cliffMap, cliffBump, cliffNormal, cliffRough,
    sandMap, sandNormal, sandRough,
    plasterMap, plasterNormal, plasterRough,
    roofMap, roofNormal, roofRough,
    cobbleMap, cobbleNormal, cobbleRough,
    stuccoMap, stuccoNormal, masonryMap, masonryNormal, woodMap, woodNormal,
  };
}
