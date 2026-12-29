// Inseln: Gelände, Leuchtturm, Hafen, Felsen, Nummernfahnen, Terrassen, Brücken, Wege und Landschaft
import {
  ACESFilmicToneMapping,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  FogExp2,
  GEO,
  Group,
  HemisphereLight,
  ISLAND_RINGS,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  OrbitControls,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Raycaster,
  SHARED_GEOS,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  Vector4,
  WATER_Y,
  WebGLRenderer,
  apFlagLabel,
  coastFactorAt,
  coastNoise,
  coastTerrainY,
  coastWaterlineR,
  coastWobble,
  createProceduralEnvMap,
  createStylizedTextures,
  hash2,
  islandMeshY,
  islandProfileY,
  makeBoulderGeometry,
  makeIslandTerrainMaterial,
  makeOrganicCylinder,
  makeRockSurfaceTextures,
  makeSoftIsland,
  meadowY,
  phaseFlagLabel,
  projectFlagLabel,
  pulseValue,
  smooth01,
} from './scene-common.js';
import { buildPhaseBridge } from './scene-bridges.js';
import { BOAT_Y, LIGHTHOUSE_TOP, buildBoat, buildFootbridge, buildLighthouseModel, buildPier } from './scene-harbor.js';
import { buildPlateau, buildTrees } from './scene-nature.js';

export const islandMethods = {
  _buildArchipelago() {
    const shaderIslands = [];
    for (let i = 0; i < this.layout.islands.length; i++) {
      const isl = this.layout.islands[i];
      const group = new Group();
      group.position.set(isl.x, 0, isl.z);
      group.userData = { type: 'island', projectId: isl.project.id };

      const seed = (i + 1) * 3.17;
      const projColor = new Color(isl.project.color);
      shaderIslands.push(new Vector4(isl.x, isl.z, isl.radius + 1.05, 1));
      // Weiche Insel-Topografie: Wiese -> Küstengras -> Sandstrand fließend (Vertex-Blending), organische Küste
      const terrain = new Mesh(makeSoftIsland(isl.radius + 0.55, seed), makeIslandTerrainMaterial(this.textures));
      terrain.receiveShadow = true;
      terrain.castShadow = true;
      terrain.userData = { type: 'island', projectId: isl.project.id };
      group.add(terrain);
      this.islandBaseMeshes.push(terrain);

      // Natürliche Fels-Cluster am Übergang Strand / Wasser (Hauptfels + Begleitsteine), Hafenbereich freihalten
      this._addShoreRockClusters(group, {
        cx: 0, cz: 0, radius: isl.radius + 0.55, seed, topY: 0.95, count: 22,
        avoid: [{ x: isl.harbor.x, z: isl.harbor.z, r: 4.6 }],
      });

      this._addHarborAndLighthouse(group, isl, projColor, { index: i, seed, radius: isl.radius + 0.55 });

      for (const terrace of isl.terraces) {
        if (terrace.phase.kind === 'side') {
          shaderIslands.push(new Vector4(isl.x + terrace.localX, isl.z + terrace.localZ, terrace.radius + 1.25, 1));
        }
        const tGroup = this._buildTerrace(terrace, projColor, seed, isl);
        group.add(tGroup);
        this.terraceGroups.set(terrace.phase.id, tGroup);
        if (terrace.phase.kind === 'entfallen') {
          this.entfallenObjects.push(tGroup);
        }
      }

      for (const pathItem of isl.phasePaths) {
        group.add(this._buildPhasePath(pathItem));
      }

      this._addScenery(group, isl, seed);

      this.worldRoot.add(group);
      this.islandGroups.set(isl.project.id, { group, island: isl });
    }
    if (this.waterUniforms) {
      const arr = this.waterUniforms.uIslands.value;
      const count = Math.min(arr.length, shaderIslands.length);
      for (let i = 0; i < count; i++) arr[i].copy(shaderIslands[i]);
      this.waterUniforms.uIslandCount.value = count;
    }
  },

  // Großer, markanter Leuchtturm in der Projektfarbe (proj.color): trägt die Farbzuordnung jeder Insel
  _buildLighthouse(projColor, scale = 1, projectLabel = 'P') {
    const lh = new Group();
    lh.userData = { isProjectLighthouse: true, projectColor: '#' + projColor.getHexString(), projectLabel };
    lh.add(buildLighthouseModel(this.textures, projColor)); // Modell in scene-harbor.js

    // Projekt-Nummer-Fahne am Mast über der Kuppel
    const lum = projColor.r * 0.299 + projColor.g * 0.587 + projColor.b * 0.114;
    const pFlag = this._buildNumberFlag(projectLabel, { bg: '#' + projColor.getHexString(), fg: lum > 0.62 ? '#14213d' : '#ffffff', poleH: 1.2, w: 0.95, h: 0.58, kind: 'projekt', phase: 0.3 });
    pFlag.position.y = LIGHTHOUSE_TOP + 0.62;
    lh.add(pFlag);

    lh.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
    lh.scale.setScalar(scale);
    return lh;
  },

  // Natürliche Fels-Cluster: großer Hauptfels + 2–3 kleinere Begleitsteine (teils im flachen Wasser, teils am Strand)
  _addShoreRockClusters(group, cfg) {
    const { cx, cz, radius, seed, topY, count, avoid = [] } = cfg;
    if (!this._boulderGeo) this._boulderGeo = makeBoulderGeometry(3);
    if (!this._boulderGeoSmall) this._boulderGeoSmall = makeBoulderGeometry(7, 1);
    const rocks = [];
    const small = [];
    for (let rIdx = 0; rIdx < count; rIdx++) {
      const ang = (rIdx / count) * Math.PI * 2 + hash2(seed + 7, rIdx) * 0.3;
      const cluster = hash2(seed + 11, Math.floor(rIdx / 3));
      if (cluster < 0.28) continue; // Lücken zwischen Felsgruppen
      const wl = coastWaterlineR(ang, radius, seed, topY);
      const dist = wl * (0.985 + hash2(rIdx, seed + 9) * 0.05);
      const rx = cx + Math.cos(ang) * dist;
      const rz = cz + Math.sin(ang) * dist;
      if (avoid.some((a) => Math.hypot(rx - a.x, rz - a.z) < a.r)) continue;
      const sMain = 0.62 + hash2(seed + 3, rIdx) * 0.55;
      rocks.push({ x: rx, y: coastTerrainY(rx - cx, rz - cz, radius, seed, topY) + sMain * 0.12, z: rz, ang, s: sMain, tilt: (hash2(rIdx, seed) - 0.5) * 0.25 });
      const nComp = 2 + Math.floor(hash2(seed + 5, rIdx) * 2);
      for (let k = 0; k < nComp; k++) {
        const side = (k % 2 === 0 ? 1 : -1) * (0.75 + hash2(rIdx * 3 + k, seed) * 0.9);
        const radial = (hash2(rIdx + k * 7, seed + 2) - 0.35) * 1.6;
        const a2 = ang + side / Math.max(1, dist);
        const d2 = dist + radial;
        const x2 = cx + Math.cos(a2) * d2;
        const z2 = cz + Math.sin(a2) * d2;
        if (avoid.some((a) => Math.hypot(x2 - a.x, z2 - a.z) < a.r - 0.6)) continue;
        const sC = 0.22 + hash2(rIdx + k, seed + 8) * 0.26;
        small.push({ x: x2, y: coastTerrainY(x2 - cx, z2 - cz, radius, seed, topY) + sC * 0.1, z: z2, ang: a2 + k, s: sC, tilt: (hash2(k, rIdx + seed) - 0.5) * 0.4 });
      }
    }
    if (!this._rockSurf) this._rockSurf = makeRockSurfaceTextures();
    const mat = new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, map: this._rockSurf.map, normalMap: this._rockSurf.normalMap, roughnessMap: this._rockSurf.roughnessMap, roughness: 1.0 });
    const dmy = new Object3D();
    const build = (geo, list, tag) => {
      if (!list.length) return;
      const inst = new InstancedMesh(geo, mat, list.length);
      list.forEach((r, idx) => {
        dmy.position.set(r.x, r.y, r.z);
        dmy.rotation.set(r.tilt, r.ang, r.tilt * 0.6);
        dmy.scale.set(r.s * 1.2, r.s * 0.95, r.s);
        dmy.updateMatrix();
        inst.setMatrixAt(idx, dmy.matrix);
      });
      inst.castShadow = true; inst.receiveShadow = true; inst.raycast = () => {};
      inst.userData = { rockCluster: tag };
      group.add(inst);
    };
    build(this._boulderGeo, rocks, 'main');
    build(this._boulderGeoSmall, small, 'companion');
  },

  _addHarborAndLighthouse(group, isl, projColor, coast) {
    const hGroup = new Group();
    hGroup.position.set(isl.harbor.x, 0, isl.harbor.z);
    hGroup.rotation.y = -isl.harbor.angle + Math.PI * 0.5;

    // Reale Wasserlinie entlang der Steg-Achse (radial nach außen) aus derselben Küstenfunktion wie das Insel-Mesh
    const terrR = coast.radius;
    const seed = coast.seed;
    const a = isl.harbor.angle;
    const outX = Math.cos(a), outZ = Math.sin(a);
    const sideX = Math.sin(a), sideZ = -Math.cos(a); // lokale +x-Achse des Hafen-Groups
    const hx = isl.harbor.x, hz = isl.harbor.z;
    const rAt = (lx, lz) => Math.hypot(hx + sideX * lx + outX * lz, hz + sideZ * lx + outZ * lz);
    const localOf = (lx, lz) => [hx + sideX * lx + outX * lz, hz + sideZ * lx + outZ * lz];
    // Wasserlinie entlang der Achse: Radius, bei dem der Punkt auf der Achse die Wasserlinie seines Winkels erreicht
    const axisWaterR = (lx) => {
      let r = Math.hypot(hx, hz) + 2;
      for (let it = 0; it < 6; it++) {
        const [px, pz] = localOf(lx, r - Math.hypot(hx, hz));
        // Punkt auf Achse im Abstand r vom Inselzentrum (näherungsweise entlang radial)
        const rr = Math.hypot(px, pz);
        const ang = Math.atan2(pz, px);
        const wl = coastWaterlineR(ang, terrR, seed, 0.95);
        r = r + (wl - rr) * 1.0;
      }
      return r;
    };
    const harborR = Math.hypot(hx, hz);
    const wlCenter = axisWaterR(0);
    const zWater = wlCenter - harborR; // lokale z-Koordinate der Wasserlinie auf der Achse
    const overlap = 1.1;
    const pierWaterLen = 2.6;
    const zStart = Math.min(zWater - overlap, -0.3 + 0.0);
    const zEnd = zWater + pierWaterLen;

    // Steg und Boot: Modelle in scene-harbor.js
    hGroup.add(buildPier(this.textures, { zStart, zEnd }));
    const boat = buildBoat(this.textures, projColor);

    // Boot seeseitig neben dem Stegende: seitlicher Versatz, Längsachse parallel zum Steg.
    // Sicherheitsabstand: gesamter Rumpf (Länge 1.9, Breite 0.75) muss jenseits der Wasserlinie liegen.
    const boatX = 1.45;
    let boatZ = zEnd - 0.6;
    const boatClear = (lx, lz) => {
      let worst = Infinity;
      for (const dx of [-0.42, 0, 0.42]) {
        for (const dz of [-1.0, -0.5, 0, 0.5, 1.0]) {
          const [px, pz] = localOf(lx + dx, lz + dz);
          const rr = Math.hypot(px, pz);
          const wl = coastWaterlineR(Math.atan2(pz, px), terrR, seed, 0.95);
          worst = Math.min(worst, rr - wl);
        }
      }
      return worst;
    };
    let guard = 0;
    while (boatClear(boatX, boatZ) < 0.9 && guard++ < 60) boatZ += 0.15;
    boat.position.set(boatX, BOAT_Y, boatZ);
    boat.rotation.y = 0.06;
    boat.userData = { isBoat: true };
    this.boats.push({ group: boat, baseY: BOAT_Y, phase: this.boats.length * 1.7 });
    hGroup.add(boat);

    // Großer Leuchtturm in Projektfarbe auf dem Uferpodest neben dem Steg (landseitig der Wasserlinie)
    const lh = this._buildLighthouse(projColor, 1.0, projectFlagLabel(this.model, isl.project.id));
    const lhZ = Math.min(-0.9, zWater - 2.6);
    lh.position.set(2.55, 0.05, lhZ);
    hGroup.add(lh);

    if (!this.harborRecords) this.harborRecords = [];
    this.harborRecords.push({
      projectId: isl.project.id, name: isl.project.shortName, islandIndex: coast.index,
      islX: isl.x, islZ: isl.z, terrR, seed, topY: 0.95,
      hx, hz, outX, outZ, sideX, sideZ,
      zStart, zEnd, zWater, boatX, boatZ, lhX: 2.55, lhZ,
    });

    group.add(hGroup);
  },

  // Prüf-Schnappschuss: Lage aller Stege und Boote relativ zur realen Wasserlinie (für automatisierte Tests)
  getCoastAudit() {
    const waterY = this.waterMesh ? this.waterMesh.position.y : WATER_Y;
    const islands = this.layout.islands;
    const terrainAt = (wx, wz) => {
      // Höchstes Terrain aller Inseln/Nebeninseln an diesem Weltpunkt (offenes Wasser: sehr tief)
      let best = -10;
      islands.forEach((isl, i) => {
        const seed = (i + 1) * 3.17;
        best = Math.max(best, coastTerrainY(wx - isl.x, wz - isl.z, isl.radius + 0.55, seed, 0.95));
        for (const t of isl.terraces) {
          if (t.phase.kind === 'side') best = Math.max(best, coastTerrainY(wx - isl.x - t.localX, wz - isl.z - t.localZ, t.radius + 1.0, seed + 5, 0.5));
        }
      });
      return best;
    };
    const clearanceAt = (wx, wz) => {
      // kleinster Abstand jenseits der Wasserlinie über alle Inseln (negativ = innerhalb einer Küstenlinie)
      let best = Infinity;
      islands.forEach((isl, i) => {
        const seed = (i + 1) * 3.17;
        const dx = wx - isl.x, dz = wz - isl.z;
        best = Math.min(best, Math.hypot(dx, dz) - coastWaterlineR(Math.atan2(dz, dx), isl.radius + 0.55, seed, 0.95, waterY));
        for (const t of isl.terraces) {
          if (t.phase.kind === 'side') {
            const ex = wx - isl.x - t.localX, ez = wz - isl.z - t.localZ;
            best = Math.min(best, Math.hypot(ex, ez) - coastWaterlineR(Math.atan2(ez, ex), t.radius + 1.0, seed + 5, 0.5, waterY));
          }
        }
      });
      return best;
    };
    const recs = (this.harborRecords || []).map((h) => {
      const W = (lx, lz) => [h.islX + h.hx + h.sideX * lx + h.outX * lz, h.islZ + h.hz + h.sideZ * lx + h.outZ * lz];
      const [sx, sz] = W(0, h.zStart);
      const [ex, ez] = W(0, h.zEnd);
      const samples = [];
      for (const dx of [-0.42, 0, 0.42]) for (const dz of [-1.0, -0.5, 0, 0.5, 1.0]) samples.push(W(h.boatX + dx, h.boatZ + dz));
      const boatTerr = Math.max(...samples.map(([x, z]) => terrainAt(x, z)));
      const boatClear = Math.min(...samples.map(([x, z]) => clearanceAt(x, z)));
      const [bx, bz] = W(h.boatX, h.boatZ);
      return {
        project: h.name,
        pierStart: { terrainY: +terrainAt(sx, sz).toFixed(3), clearance: +clearanceAt(sx, sz).toFixed(3) },
        pierEnd: { terrainY: +terrainAt(ex, ez).toFixed(3), clearance: +clearanceAt(ex, ez).toFixed(3) },
        pierLen: +(h.zEnd - h.zStart).toFixed(2),
        boat: { x: +bx.toFixed(2), z: +bz.toFixed(2), maxTerrainY: +boatTerr.toFixed(3), minClearance: +boatClear.toFixed(3) },
      };
    });
    return { waterY, islands: islands.length, harbors: recs.length, records: recs };
  },

  // Prozedurale Fahnen-Textur mit Nummer (klarer Kontrast, feiner Rand) – gecacht je Text/Farbe
  _flagTexture(text, bg, fg) {
    if (!this._flagTexCache) this._flagTexCache = new Map();
    const key = text + '|' + bg + '|' + fg;
    if (this._flagTexCache.has(key)) return this._flagTexCache.get(key);
    const c = document.createElement('canvas');
    c.width = 256; c.height = 160;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 8;
    ctx.strokeRect(9, 9, 238, 142);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 104;
    do {
      ctx.font = 'bold ' + size + 'px sans-serif';
      size -= 6;
    } while (ctx.measureText(text).width > 210 && size > 30);
    ctx.fillText(text, 128, 84);
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    this._flagTexCache.set(key, tex);
    return tex;
  },

  // 3D-Fahne am Mast mit Nummer; zwei Rückseiten-Planen, damit die Nummer von beiden Seiten korrekt lesbar ist
  _buildNumberFlag(text, opts = {}) {
    const bg = opts.bg || '#f8fafc';
    const fg = opts.fg || '#14213d';
    const poleH = opts.poleH ?? 1.25;
    const fw = opts.w ?? 0.62;
    const fh = opts.h ?? 0.39;
    const g = new Group();
    g.userData = { isNumberFlag: true, flagKind: opts.kind || 'ap', flagText: text };
    const poleMat = new MeshStandardMaterial({ color: '#6b4a2b', roughness: 0.8 });
    const pole = new Mesh(new CylinderGeometry(0.022, 0.028, poleH, 6), poleMat);
    pole.position.y = poleH / 2;
    g.add(pole);
    const knob = new Mesh(new SphereGeometry(0.045, 8, 6), new MeshStandardMaterial({ color: '#d4af5a', roughness: 0.35, metalness: 0.6 }));
    knob.position.y = poleH + 0.03;
    g.add(knob);

    const pivot = new Group();
    pivot.position.set(0, poleH - fh / 2 - 0.06, 0);
    const tex = this._flagTexture(text, bg, fg);
    const clothMat = new MeshStandardMaterial({ map: tex, roughness: 0.7 });
    const geoF = new PlaneGeometry(fw, fh);
    const front = new Mesh(geoF, clothMat);
    front.position.set(fw / 2 + 0.03, 0, 0.004);
    const back = new Mesh(geoF, clothMat);
    back.position.set(fw / 2 + 0.03, 0, -0.004);
    back.rotation.y = Math.PI;
    pivot.add(front, back);
    g.add(pivot);
    g.traverse((o) => { if (o.isMesh) { o.raycast = () => {}; if (o !== pole) o.castShadow = true; } });
    this.flags.push({ pivot, phase: (opts.phase ?? 0), baseRot: opts.baseRot ?? 0 });
    pivot.rotation.y = opts.baseRot ?? 0;
    return g;
  },

  _buildTerrace(terrace, projColor, seed, isl) {
    const tGroup = new Group();
    const isSide = terrace.phase.kind === 'side';
    const isEntfallen = terrace.phase.kind === 'entfallen';

    if (isSide) {
      // Nebeninsel: weiche Topografie wie die Hauptinseln (kein farbiger Ufer-Steinkranz mehr)
      const islet = new Mesh(
        makeSoftIsland(terrace.radius + 1.0, seed + 5, { topY: 0.5, segs: 48 }),
        makeIslandTerrainMaterial(this.textures)
      );
      islet.position.set(terrace.localX, 0, terrace.localZ);
      islet.receiveShadow = true;
      tGroup.add(islet);

      // Großer Leuchtturm in Projektfarbe an der freien Außenküste (gegenüber der Brücke), ragt in kein Objekt
      const outAng = Math.atan2(terrace.localZ, terrace.localX);
      const lhDist = (terrace.radius + 1.0) * 0.93;
      const sideLh = this._buildLighthouse(projColor, 0.86, projectFlagLabel(this.model, terrace.project.id));
      sideLh.position.set(terrace.localX + Math.cos(outAng) * lhDist, 0.02, terrace.localZ + Math.sin(outAng) * lhDist);
      tGroup.add(sideLh);

      if (terrace.bridge) {
        tGroup.add(buildFootbridge(this.textures, terrace.bridge.from, terrace.bridge.to));
      }
    }

    // Plateau mit Natursteinmauer und Wiese (scene-nature.js); Gelände darunter: Hauptinsel bzw. Nebeninsel
    const { wall, grass, tufts } = buildPlateau({
      radius: terrace.radius, topY: terrace.localY, seed: seed + terrace.phase.order * 1.3, textures: this.textures,
      cancelled: isEntfallen, complete: terrace.phase.isComplete,
      groundAt: isSide
        ? (x, z) => meadowY(x, z, terrace.radius + 1.0, seed + 5, 0.5)
        : (x, z) => meadowY(terrace.localX + x, terrace.localZ + z, isl.radius + 0.55, seed),
      keepFree: terrace.buildings.map((b) => ({ x: b.localX, z: b.localZ, r: 1.15 })),
      // Richtungen, in denen eine Brücke ansetzt: dort bleibt der Rand frei von Gras
      bridgeAngles: isl.phasePaths.filter((p) => p.from === terrace || p.to === terrace).map((p) => {
        const o = p.from === terrace ? p.to : p.from;
        return Math.atan2(o.localZ - terrace.localZ, o.localX - terrace.localX);
      }),
    });
    for (const m of [wall, grass, tufts]) {
      m.position.set(terrace.localX, 0, terrace.localZ);
      tGroup.add(m);
    }
    for (const m of [wall, grass]) {
      m.userData = { type: 'phase', phaseId: terrace.phase.id, projectId: terrace.project.id };
      this.clickableMeshes.push(m);
    }

    // Repräsentative Phasen-Fahne mit Phasen-Nummer am freien Plateaurand (weg von Brücken/Wegen)
    if (!isEntfallen || true) {
      const occupied = [];
      for (const pth of (terrace._phaseLinks || [])) occupied.push(pth);
      let bestAng = Math.PI * 0.5, bestScore = -Infinity;
      for (let k = 0; k < 24; k++) {
        const ang = (k / 24) * Math.PI * 2;
        const fx = terrace.localX + Math.cos(ang) * terrace.radius * 0.84;
        const fz = terrace.localZ + Math.sin(ang) * terrace.radius * 0.84;
        let score = Math.sin(ang) * 0.6; // bevorzugt die dem Betrachter zugewandte Seite (+z)
        for (const b of terrace.buildings) {
          const dd = Math.hypot(fx - (terrace.localX + b.localX), fz - (terrace.localZ + b.localZ));
          score += Math.min(dd, 2.2);
        }
        for (const lp of occupied) score += Math.min(Math.hypot(fx - lp.x, fz - lp.z), 3.0) * 1.5;
        if (score > bestScore) { bestScore = score; bestAng = ang; }
      }
      const phLabel = phaseFlagLabel(terrace.phase);
      const phFlag = this._buildNumberFlag(phLabel, {
        bg: isEntfallen ? '#cbd0d6' : '#' + projColor.getHexString(),
        fg: isEntfallen ? '#334155' : '#ffffff',
        poleH: 1.7, w: 0.82, h: 0.52, kind: 'phase', phase: terrace.phase.order * 0.7,
      });
      phFlag.position.set(terrace.localX + Math.cos(bestAng) * terrace.radius * 0.84, terrace.localY, terrace.localZ + Math.sin(bestAng) * terrace.radius * 0.84);
      phFlag.userData.phaseId = terrace.phase.id;
      phFlag.userData.pick = { type: 'phase', phaseId: terrace.phase.id, projectId: terrace.project.id };
      tGroup.add(phFlag);
    }

    for (const b of terrace.buildings) {
      const bGroup = this._buildBuilding(b, terrace);
      tGroup.add(bGroup);
      this.buildingGroups.set(b.ap.id, bGroup);
      if (b.ap.status === 'entfallen' && !isEntfallen) {
        this.entfallenObjects.push(bGroup);
      }
    }

    return tGroup;
  },

  // Kleine Naturstein-Bogenbrücke zwischen zwei Phasen-Plateaus (ersetzt die früheren Treppenstufen)
  _buildPhasePath(pathItem) {
    const g = new Group();
    g.userData = { isPhaseBridge: true };
    const a = pathItem.from;
    const b = pathItem.to;
    const dx = b.localX - a.localX;
    const dz = b.localZ - a.localZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.5) return g;

    const nx = dx / dist;
    const nz = dz / dist;
    // Anschluss knapp innerhalb der Plateau-Ränder, Oberkante = Plateau-Oberfläche
    const startX = a.localX + nx * (a.radius * 0.9);
    const startZ = a.localZ + nz * (a.radius * 0.9);
    const endX = b.localX - nx * (b.radius * 0.9);
    const endZ = b.localZ - nz * (b.radius * 0.9);
    const yA = a.localY + 0.03;
    const yB = b.localY + 0.03;
    const len = Math.hypot(endX - startX, endZ - startZ);
    const angle = Math.atan2(endX - startX, endZ - startZ);
    g.position.set(startX, 0, startZ);
    g.rotation.y = angle;
    g.add(...buildPhaseBridge(this.textures, { len, yA, yB, completed: pathItem.completed }));
    return g;
  },

  _addScenery(group, isl, seed) {
    const placements = [];
    const rockPositions = [];
    const count = 34;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + hash2(seed, i) * 0.28;
      const dist = isl.radius * (0.68 + hash2(i, seed) * 0.24);
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      let blocked = Math.hypot(tx - isl.harbor.x, tz - isl.harbor.z) < 3.4;
      for (const t of isl.terraces) {
        if (Math.hypot(tx - t.localX, tz - t.localZ) < t.radius + 0.95) { blocked = true; break; }
      }
      if (blocked) continue;
      if (i % 5 === 0) {
        rockPositions.push({ tx, tz, ang, s: 0.55 + hash2(i, seed + 2) * 0.65 });
      } else {
        placements.push({ tx, tz, ang, s: 0.72 + hash2(seed + 1, i) * 0.62, broad: hash2(i + 3, seed + 5) < 0.38 });
      }
    }
    if (rockPositions.length > 0) {
      if (!this._rockSurf) this._rockSurf = makeRockSurfaceTextures();
      const rockMat = new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, map: this._rockSurf.map, normalMap: this._rockSurf.normalMap, roughnessMap: this._rockSurf.roughnessMap, roughness: 1.0 });
      const rInst = new InstancedMesh(this._boulderGeo || (this._boulderGeo = makeBoulderGeometry(3)), rockMat, rockPositions.length);
      const dummy = new Object3D();
      rockPositions.forEach((r, idx) => {
        dummy.position.set(r.tx, 0.86 + r.s * 0.2, r.tz);
        dummy.rotation.set(0, r.ang, 0);
        dummy.scale.set(r.s * 0.62, r.s * 0.55, r.s * 0.55);
        dummy.updateMatrix();
        rInst.setMatrixAt(idx, dummy.matrix);
      });
      rInst.castShadow = true;
      rInst.receiveShadow = true;
      rInst.raycast = () => {};
      group.add(rInst);
    }
    group.add(...buildTrees(placements, (x, z) => meadowY(x, z, isl.radius + 0.55, seed)));
  },
};
