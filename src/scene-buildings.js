// Gebäude der Arbeitspakete, Handelsrouten und Auswahlring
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
  phaseFlagLabel,
  projectFlagLabel,
  pulseValue,
  smooth01,
} from './scene-common.js';
import { buildTradeBridge } from './scene-bridges.js';
import { buildHouse } from './scene-house.js';
import { MILESTONE_CRYSTAL_Y, buildMilestone, buildPlot, buildRuin, buildSite } from './scene-sites.js';

export const buildingMethods = {
  _buildBuilding(b, terrace) {
    const g = new Group();
    g.position.set(terrace.localX + b.localX, terrace.localY, terrace.localZ + b.localZ);
    g.rotation.y = b.rotY;
    const status = b.ap.status || 'offen';
    const accent = b.ap.termState === 'ueberfaellig' ? '#dc4c46' : (b.ap.termState === 'bald' ? '#e5a93c' : '#5b7fa6');

    const hitMat = new MeshBasicMaterial({ visible: false });
    const hit = new Mesh(GEO.hitCyl, hitMat);
    hit.position.y = 0.46;
    hit.userData = { type: 'ap', apId: b.ap.id, phaseId: terrace.phase.id, projectId: terrace.project.id };
    g.add(hit);
    this.clickableMeshes.push(hit);

    if (b.ap.isMilestone && status !== 'entfallen') {
      g.userData.buildStage = 'meilenstein';
      // Meilenstein: Stufensockel, Obelisk mit Goldspitze, schwebender Kristall (scene-sites.js)
      const { group, crystal } = buildMilestone(this.textures);
      g.add(group);
      this.milestones.push({ mesh: crystal, baseY: MILESTONE_CRYSTAL_Y, phase: b.ap.index * 0.8 });
    } else if (status === 'entfallen') {
      // Entfallen: verlassene, überwucherte Hausruine in blassem Grau (scene-sites.js)
      g.userData.buildStage = 'entfallen';
      g.add(buildRuin(this.textures, b.ap.index));
    } else if (status === 'erledigt') {
      // Erledigt: fertiges, detailliertes Haus (Modell in scene-house.js)
      g.userData.buildStage = 'haus';
      g.add(buildHouse(this.textures, b.ap.index, terrace.phase.order * 13 + hash2(terrace.localX, terrace.localZ) * 50));
    } else if (status === 'in_arbeit') {
      // In Arbeit: Rohbau mit Dachstuhl, Gerüst und Material; Akzentfarbe = Terminlage (scene-sites.js)
      g.userData.buildStage = 'baustelle';
      g.add(buildSite(this.textures, b.ap.index, accent));
    } else {
      // Offen / ohne Status: Bauplatz mit Fundamentring, Schnurgerüst und Kies (scene-sites.js)
      g.userData.buildStage = 'bauplatz';
      g.add(buildPlot(this.textures, b.ap.index, accent));
    }
    // Prioritäts-Akzent (Priorität = hoch): dezente silber-weiße Krone (kein Rot/Gelb/Grün)
    if (b.ap.priority === 'hoch' && status !== 'entfallen') {
      const prioMat = new MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#cbd5e1',
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.55,
      });
      const prioPole = new Mesh(GEO.prioPole, prioMat);
      const baseY = status === 'erledigt' ? 1.55 : (status === 'in_arbeit' ? 1.4 : 0.55);
      prioPole.position.set(-0.42, baseY, 0.42);
      g.add(prioPole);
      const prioCrown = new Mesh(GEO.prioCrown, prioMat);
      prioCrown.position.set(-0.42, baseY + 0.42, 0.42);
      prioCrown.userData = { isPriorityAccent: true };
      g.add(prioCrown);
    }

    // Blocker-Markierung (blockiert oder offene Abhängigkeiten; nicht bei erledigt/entfallen)
    if (b.ap.isBlockedEffective && status !== 'erledigt' && status !== 'entfallen') {
      const blkGroup = new Group();
      const blkY = b.ap.isMilestone ? 1.45 : (status === 'in_arbeit' ? 1.55 : 0.95);
      blkGroup.position.y = blkY;
      const blkMat = new MeshStandardMaterial({
        color: '#fb923c', emissive: '#c2410c', emissiveIntensity: 0.55, roughness: 0.35,
      });
      const blkRing = new Mesh(GEO.blockerRing, blkMat);
      blkRing.rotation.x = Math.PI / 2;
      blkGroup.add(blkRing);
      for (let k = 0; k < 3; k++) {
        const ang = (k * Math.PI * 2) / 3;
        const node = new Mesh(GEO.blockerNode, blkMat);
        node.position.set(Math.cos(ang) * 0.62, 0, Math.sin(ang) * 0.62);
        blkGroup.add(node);
      }
      blkGroup.userData = { isBlockerMarker: true };
      g.add(blkGroup);
      this.blockers.push({ group: blkGroup, baseY: blkY, phase: b.ap.index * 0.6 });
    }

    // Termin-Marker
    if (b.ap.termState === 'bald') {
      const yGroup = new Group();
      yGroup.position.y = 2.65;
      const yMat = new MeshStandardMaterial({
        color: '#facc15', emissive: '#eab308', emissiveIntensity: 0.75, roughness: 0.25,
      });
      const diam = new Mesh(GEO.yellowDiamond, yMat);
      diam.position.y = 0.45;
      yGroup.add(diam);

      const bar = new Mesh(GEO.yellowBar, yMat);
      bar.position.y = -0.15;
      yGroup.add(bar);

      const ring = new Mesh(GEO.yellowRing, yMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -2.42;
      if (status === 'in_arbeit') ring.scale.set(1.5, 1.5, 1); // außen um den Rohbau, nicht in den Mauern
      yGroup.add(ring);

      g.add(yGroup);
      this.yellowMarkers.push({ group: yGroup, phase: b.ap.index * 0.7 });
    } else if (b.ap.termState === 'ueberfaellig') {
      const rGroup = new Group();
      const beamMat = new MeshBasicMaterial({
        color: '#ef4444', transparent: true, opacity: 0.42, side: DoubleSide, depthWrite: false,
      });
      const beam = new Mesh(GEO.redBeam, beamMat);
      beam.position.y = 2.85;
      rGroup.add(beam);

      const diamMat = new MeshStandardMaterial({
        color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.9, roughness: 0.2,
      });
      const diam = new Mesh(GEO.redDiamond, diamMat);
      diam.position.y = 5.75;
      rGroup.add(diam);

      const ringMat = new MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.85 });
      const ring = new Mesh(GEO.redRing, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.22;
      rGroup.add(ring);

      g.add(rGroup);
      this.redBeacons.push({ group: rGroup, beamMat, diam, diamMat, ring, ringMat });
    }

    // AP-Nummer-Fahne auf JEDEM AP-Objekt (Bauplatz, Baustelle, Haus, Ruine, Meilenstein)
    {
      const label = apFlagLabel(b.ap, terrace.phase);
      const isMs = b.ap.isMilestone && status !== 'entfallen';
      let bg = '#5b7fa6', fg = '#ffffff', px = 0.62, pz = -0.5, poleH = 1.2;
      if (status === 'entfallen') { bg = '#cbd0d6'; fg = '#334155'; px = 0.5; pz = -0.42; poleH = 0.95; }
      else if (isMs) { bg = '#f5d08a'; fg = '#3b2a08'; px = 0.72; pz = 0.42; poleH = 1.35; }
      else if (status === 'erledigt') { bg = '#3f8f60'; fg = '#ffffff'; px = 0.86; pz = -0.5; poleH = 1.55; }
      else if (status === 'in_arbeit') { bg = b.ap.termState === 'ueberfaellig' ? '#dc4c46' : (b.ap.termState === 'bald' ? '#e5a93c' : '#d9822b'); fg = b.ap.termState === 'bald' ? '#3b2a08' : '#ffffff'; px = 0.7; pz = -0.55; poleH = 1.45; }
      else { bg = b.ap.termState === 'ueberfaellig' ? '#dc4c46' : (b.ap.termState === 'bald' ? '#f0c04a' : '#5b7fa6'); fg = b.ap.termState === 'bald' ? '#3b2a08' : '#ffffff'; px = 0.62; pz = -0.5; poleH = 1.15; }
      if (!isMs && status !== 'entfallen' && status !== 'erledigt' && status !== 'in_arbeit') g.userData.buildStage = g.userData.buildStage || 'bauplatz';
      const flag = this._buildNumberFlag(label, { bg, fg, poleH, kind: 'ap', phase: b.ap.index * 0.9, w: label.length > 3 ? 0.7 : 0.58 });
      flag.position.set(px, 0, pz);
      g.add(flag);
    }
    // Jedes sichtbare Teil (Dach, Kran, Fahne …) gehört zum AP – Klick und Hover treffen das ganze Gebäude
    g.userData.pick = hit.userData;
    return g;
  },

  _buildTradeRoutes() {
    for (const route of this.model.tradeRoutes) {
      const fromIsl = this.islandGroups.get(route.fromProjectId);
      const toIsl = this.islandGroups.get(route.toProjectId);
      if (!fromIsl || !toIsl) continue;

      const bStart = new Vector3(fromIsl.island.x, 0.72, fromIsl.island.z);
      const bEnd = new Vector3(toIsl.island.x, 0.72, toIsl.island.z);
      const bDir = new Vector3().subVectors(bEnd, bStart);
      const bDist = bDir.length();
      if (bDist < 4) continue;

      const bUnit = bDir.clone().normalize();
      const pA = bStart.clone().addScaledVector(bUnit, Math.min(fromIsl.island.radius * 0.86, bDist * 0.34));
      const pB = bEnd.clone().addScaledVector(bUnit, -Math.min(toIsl.island.radius * 0.86, bDist * 0.34));
      const spanLen = pA.distanceTo(pB);
      const archPeak = Math.min(4.2, Math.max(2.2, spanLen * 0.14));

      // Durchgehende Steinbrücke mit Pfeilern und Leuchtband im Belag (scene-bridges.js)
      const deckY = (z) => { const t = z / spanLen; return 0.86 + 2 * t * (1 - t) * archPeak; };
      const group = buildTradeBridge(this.textures, { len: spanLen, deck: deckY, peak: archPeak });
      group.position.set(pA.x, 0, pA.z);
      group.rotation.y = Math.atan2(bUnit.x, bUnit.z);
      // Bahn der Lichtpfeile in lokalen Brückenkoordinaten (z entlang der Brücke)
      const floorCurve = new QuadraticBezierCurve3(new Vector3(0, 0.92, 0), new Vector3(0, 0.92 + archPeak, spanLen / 2), new Vector3(0, 0.92, spanLen));

      // Gerichtete Licht-Pfeile/Pulse direkt über den Brückenboden Richtung Zielinsel
      const orbs = [];
      const arrowMat = new MeshStandardMaterial({ color: '#fef9c3', emissive: '#facc15', emissiveIntensity: 1.0, roughness: 0.2 });
      for (let k = 0; k < 5; k++) {
        const arrow = new Mesh(new ConeGeometry(0.24, 0.62, 6), arrowMat);
        arrow.raycast = () => {};
        group.add(arrow);
        orbs.push({ mesh: arrow, offset: k / 5 });
      }

      group.visible = false;
      this.worldRoot.add(group);
      this.tradeRouteObjs.push({ route, group, curve: floorCurve, orbs });
    }
  },

  _buildSelectionRing() {
    const geo = new TorusGeometry(0.95, 0.09, 8, 24);
    geo.rotateX(Math.PI / 2);
    const mat = new MeshBasicMaterial({ color: '#ffffff' });
    this.selectionRing = new Mesh(geo, mat);
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);
  },
};
