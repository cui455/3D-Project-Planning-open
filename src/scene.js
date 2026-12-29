// 3D-Inselwelt (three.js): Kern mit Aufbau/Neuaufbau, Eingabe, Kamera, Fokus, Animation und Render-Schleife.
// Weitere Teile: scene-environment.js, scene-islands.js, scene-buildings.js; gemeinsame Helfer in scene-common.js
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
import { environmentMethods } from './scene-environment.js';
import { islandMethods } from './scene-islands.js';
import { buildingMethods } from './scene-buildings.js';
export { projectFlagLabel, phaseFlagLabel, apFlagLabel } from './scene-common.js';

export class InselweltScene {
  constructor(container, model, layout, callbacks) {
    this.container = container;
    this.model = model;
    this.layout = layout;
    this.cb = callbacks || {};

    this.activeFilterIds = null;
    this.state = {
      level: 'world', // 'world' | 'island' | 'detail'
      selectedProjectId: null,
      selectedPhaseId: null,
      selectedApId: null,
      hoveredApId: null,
      showTradeRoutes: false,
      hideEntfallen: false,
      pulseOff: false,
    };

    this.reducedMotion = typeof window !== 'undefined' &&
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.cameraAnim = null;
    this.lastFrameNow = performance.now();
    this.animTime = 0;
    this.renderCount = 0;
    // Zeichnen nur bei Bedarf: Kamera bewegt, Animation läuft oder Inhalt geändert
    this._needsRender = true;
    this._paused = false;
    this._lastRenderNow = 0;
    // Rechter Rand, den ein Panel verdeckt: Bildmitte wird in den sichtbaren Bereich verschoben
    this._viewInset = 0;
    this._viewInsetTarget = 0;

    this.islandGroups = new Map();
    this.terraceGroups = new Map();
    this.buildingGroups = new Map();
    this.clickableMeshes = [];
    this.islandBaseMeshes = [];

    this.redBeacons = [];
    this.yellowMarkers = [];
    this.cranes = [];
    this.flags = [];
    this.boats = [];
    this.harborRecords = [];
    this.milestones = [];
    this.blockers = [];
    this.tradeRouteObjs = [];
    this.textures = createStylizedTextures();
    this.foamRings = [];
    this.foamRings = [];
    this.entfallenObjects = [];
    this.selectionRing = null;

    this.raycaster = new Raycaster();
    this.pointer = new Vector2();
    this.pointerDownPos = null;

    this._initRenderer();
    this._initLights();
    this._buildWater();
    this._buildClouds();

    this.worldRoot = new Group();
    this.scene.add(this.worldRoot);

    this._buildSelectionRing();
    this._buildWorldContents();
    this._bindEvents();

    this.goToWorld(true);
    this._startLoop();
  }

  _disposeWorldContents() {
    this.harborRecords = [];
    this.worldRoot.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry && !SHARED_GEOS.has(obj.geometry)) {
          obj.geometry.dispose();
        }
        if (obj.isInstancedMesh) obj.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            for (const m of obj.material) m.dispose();
          } else {
            obj.material.dispose();
          }
        }
      }
    });
    while (this.worldRoot.children.length > 0) {
      this.worldRoot.remove(this.worldRoot.children[0]);
    }
    this.islandGroups.clear();
    this.terraceGroups.clear();
    this.buildingGroups.clear();
    this.clickableMeshes = [];
    this.islandBaseMeshes = [];
    this.redBeacons = [];
    this.yellowMarkers = [];
    this.cranes = [];
    this.flags = [];
    this.boats = [];
    this.milestones = [];
    this.blockers = [];
    this.tradeRouteObjs = [];
    this.entfallenObjects = [];
  }

  _buildWorldContents() {
    this._buildArchipelago();
    this._buildTradeRoutes();
    for (const obj of this.entfallenObjects) {
      obj.visible = !this.state.hideEntfallen;
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  // Baut alle Inseln, Terrassen, Gebäude & Handelsrouten sauber neu auf (ohne Memory-Leaks)
  rebuild(model, layout) {
    this.rebuildCount = (this.rebuildCount || 0) + 1;
    this.model = model;
    this.layout = layout;
    this._disposeWorldContents();
    this._buildWorldContents();

    // Auswahl auf Gültigkeit prüfen
    if (this.state.selectedApId && !this.model.apById.has(this.state.selectedApId)) {
      this.state.selectedApId = null;
      this.selectionRing.visible = false;
    }
    if (this.state.selectedPhaseId && !this.model.phaseById.has(this.state.selectedPhaseId)) {
      this.state.selectedPhaseId = null;
      this.state.selectedApId = null;
      this.selectionRing.visible = false;
    }
    if (this.state.selectedProjectId && !this.model.projectById.has(this.state.selectedProjectId)) {
      this.state.selectedProjectId = null;
      this.state.selectedPhaseId = null;
      this.state.selectedApId = null;
      this.state.level = 'world';
      this.selectionRing.visible = false;
    }

    if (this.state.selectedApId) {
      const b = this.layout.buildingMap.get(this.state.selectedApId);
      if (b) {
        this.selectionRing.position.set(b.worldX, b.worldY + 0.16, b.worldZ);
        this.selectionRing.visible = true;
      }
    }

    this._applyAnimationsForTime(this.animTime);
    this._notifyState();
  }

  _bindEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (ev) => {
      this.pointerDownPos = { x: ev.clientX, y: ev.clientY };
    });

    dom.addEventListener('pointerup', (ev) => {
      if (!this.pointerDownPos) return;
      const moved = Math.hypot(ev.clientX - this.pointerDownPos.x, ev.clientY - this.pointerDownPos.y);
      this.pointerDownPos = null;
      if (moved > 6) return;
      this._handleClick(ev);
    });

    dom.addEventListener('pointermove', (ev) => {
      this._handleHover(ev);
    });

    dom.addEventListener('pointerleave', () => {
      this._pendingHover = null;
      if (this.state.hoveredApId) {
        this.state.hoveredApId = null;
        if (this.cb.onHoverAp) this.cb.onHoverAp(null, 0, 0);
      }
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => this._resize());
      this.resizeObs.observe(this.container);
    } else {
      window.addEventListener('resize', () => this._resize());
    }
  }

  _resize() {
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 800;
    this.camera.aspect = w / h;
    this._applyViewOffset();
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    // Unveränderte Welt-Übersicht an die neue Fenstergröße anpassen
    if (this.state.level === 'world' && !this._userAdjustedView && this.layout) {
      const { pos, look } = this._worldView();
      this._animateCamera(pos, look, true);
    }
    this._needsRender = true;
  }

  _raycastFromEvent(ev, targets) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const visibleTargets = targets.filter((m) => {
      let cur = m;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    });
    return this.raycaster.intersectObjects(visibleTargets, false);
  }

  // Ermittelt das vorderste sichtbare Objekt unter dem Mauszeiger. Alles in der Welt verdeckt, was
  // dahinter liegt (Bäume, Gelände, andere Gebäude) – ausgewählt wird also immer genau das, was man sieht.
  _pickFromEvent(ev) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.worldRoot, true);
    for (const h of hits) {
      let visible = true;
      for (let cur = h.object; cur; cur = cur.parent) {
        if (!cur.visible) { visible = false; break; }
      }
      if (!visible) continue;
      const pick = this._resolvePick(h.object);
      if (pick) return pick;
    }
    return null;
  }

  _resolvePick(obj) {
    for (let cur = obj; cur && cur !== this.worldRoot; cur = cur.parent) {
      const ud = cur.userData || {};
      if (ud.pick) return ud.pick;
      if (ud.type === 'ap' || ud.type === 'phase') return ud;
      if (ud.type === 'island' && ud.projectId) return { type: 'island', projectId: ud.projectId };
    }
    return null;
  }

  _handleHover(ev) {
    // höchstens ein Strahltest pro Bild
    this._pendingHover = ev;
    if (this._hoverQueued) return;
    this._hoverQueued = true;
    requestAnimationFrame(() => {
      this._hoverQueued = false;
      const e = this._pendingHover;
      if (!e) return;
      const pick = this._pickFromEvent(e);
      const foundAp = pick && pick.type === 'ap' && this.state.level !== 'world' ? this.model.apById.get(pick.apId) : null;
      this.renderer.domElement.style.cursor = pick ? 'pointer' : 'grab';
      const nextId = foundAp ? foundAp.id : null;
      if (nextId !== this.state.hoveredApId || foundAp) {
        this.state.hoveredApId = nextId;
        if (this.cb.onHoverAp) this.cb.onHoverAp(foundAp || null, e.clientX, e.clientY);
      }
    });
  }

  _handleClick(ev) {
    const pick = this._pickFromEvent(ev);
    if (!pick) return;
    if (this.state.level === 'world') {
      if (pick.projectId) this.focusIsland(pick.projectId);
      return;
    }
    if (pick.type === 'ap' && pick.apId) this.focusAp(pick.apId);
    else if (pick.type === 'phase' && pick.phaseId) this.focusPhase(pick.phaseId);
    else if (pick.projectId) this.focusIsland(pick.projectId);
  }

  _animateCamera(targetPos, targetLookAt, instant = false) {
    if (this._clearDampingRest) this._clearDampingRest();
    if (instant || this.reducedMotion) {
      this.camera.position.copy(targetPos);
      this.controls.target.copy(targetLookAt);
      this.controls.update();
      this.cameraAnim = null;
      return;
    }
    this.cameraAnim = {
      startTime: performance.now(),
      duration: 720,
      fromPos: this.camera.position.clone(),
      toPos: targetPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: targetLookAt.clone(),
    };
  }

  _applyIslandFocusDimming() {
    const focusedId = this.state.selectedProjectId;
    for (const [pid, entry] of this.islandGroups.entries()) {
      const dim = focusedId !== null && pid !== focusedId;
      entry.group.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        if (obj.userData && obj.userData.type === 'ap') return;
        const mat = obj.material;
        if (mat._origColor === undefined && mat.color) {
          mat._origColor = mat.color.clone();
        }
        if (mat._origColor && mat.color) {
          if (dim) {
            mat.color.copy(mat._origColor).lerp(new Color('#1e3a52'), 0.45);
          } else {
            mat.color.copy(mat._origColor);
          }
        }
      });
    }
  }

  setFilteredApIds(idSetOrNull) {
    this.activeFilterIds = idSetOrNull ? new Set(idSetOrNull) : null;
    this._applyFilterDimming();
    this._needsRender = true;
  }

  // Datenabgleich ohne Neuaufbau: nur wenn sich nichts Sichtbares geändert hat (siehe sceneSignature)
  refreshData(model, layout) {
    this.model = model;
    this.layout = layout;
    this._needsRender = true;
  }

  // Pausiert Animation und Zeichnen, solange eine 2D-Ansicht die 3D-Welt vollständig verdeckt
  setPaused(on) {
    this._paused = Boolean(on);
    if (!this._paused) this._needsRender = true;
  }

  requestRender() {
    this._needsRender = true;
  }

  // px am rechten Rand, die ein Panel verdeckt (0 = keins). Das Blickziel rückt in die Mitte des freien Bereichs.
  setViewInsetRight(px) {
    const v = Math.max(0, Math.round(Number(px) || 0));
    if (v === this._viewInsetTarget) return;
    this._viewInsetTarget = v;
    if (this.reducedMotion) this._viewInset = v - 0.0001;
    this._needsRender = true;
  }

  _applyViewOffset() {
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 800;
    const shift = this._viewInset / 2;
    if (Math.abs(shift) < 0.5) this.camera.clearViewOffset();
    else this.camera.setViewOffset(w, h, shift, 0, w, h);
  }

  _applyFilterDimming() {
    const filterSet = this.activeFilterIds;
    for (const [apId, bGroup] of this.buildingGroups.entries()) {
      const matched = !filterSet || filterSet.has(apId);
      bGroup.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        if (obj.userData && obj.userData.type === 'ap') return;
        const mat = obj.material;
        if (mat._filterOrigOpacity === undefined) {
          mat._filterOrigOpacity = mat.opacity;
          mat._filterOrigTransparent = mat.transparent;
          if (mat.color) mat._filterOrigColor = mat.color.clone();
        }
        if (matched) {
          mat.opacity = mat._filterOrigOpacity;
          mat.transparent = mat._filterOrigTransparent;
          if (mat._filterOrigColor && mat.color) mat.color.copy(mat._filterOrigColor);
        } else {
          mat.transparent = true;
          mat.opacity = Math.min(mat._filterOrigOpacity, 0.22);
          if (mat._filterOrigColor && mat.color) {
            mat.color.copy(mat._filterOrigColor).lerp(new Color('#1e3a52'), 0.65);
          }
        }
      });
    }
  }

  _updateTradeRoutesVisibility() {
    const selProj = this.state.selectedProjectId;
    for (const item of this.tradeRouteObjs) {
      const involved = selProj && (item.route.fromProjectId === selProj || item.route.toProjectId === selProj);
      item.group.visible = Boolean(this.state.showTradeRoutes || involved);
    }
  }

  _notifyState() {
    this._needsRender = true;
    this._applyIslandFocusDimming();
    this._applyFilterDimming();
    this._updateTradeRoutesVisibility();
    if (this.cb.onStateChange) this.cb.onStateChange({ ...this.state });
  }

  goToWorld(instant = false) {
    this.state.level = 'world';
    this.state.selectedProjectId = null;
    this.state.selectedPhaseId = null;
    this.state.selectedApId = null;
    this.selectionRing.visible = false;

    // Welt-Übersicht stellt die Standardsicht wieder her. Erst die Oberfläche aktualisieren:
    // Schließt dabei ein Seitenpanel, zählt schon die neue freie Fläche.
    this._userAdjustedView = false;
    this._notifyState();
    const { pos, look } = this._worldView();
    this._animateCamera(pos, look, instant);
  }

  // Kamerastand, bei dem alle Inseln samt Leuchttürmen und Beschriftung in die freie Fläche passen
  // (unter der Kopfleiste, neben dem Seitenpanel). Blickrichtung ist fest, gelöst wird direkt über die Bildränder.
  _worldView() {
    const w = this.container.clientWidth || 1280, h = this.container.clientHeight || 800;
    const back = new Vector3(0, 0.6, 0.8);                       // Blickziel -> Kamera
    const up = new Vector3(0, 0.8, -0.6);
    const pts = [];
    const disc = (x, z, r) => { for (let k = 0; k < 16; k++) pts.push(new Vector3(x + Math.cos(k * Math.PI / 8) * r, 0, z + Math.sin(k * Math.PI / 8) * r)); };
    for (const isl of this.layout.islands) {
      disc(isl.x, isl.z, isl.radius + 2.2);
      pts.push(new Vector3(isl.x + isl.harbor.x, 0, isl.z + isl.harbor.z + 5)); // Steg und Boot
      pts.push(new Vector3(isl.x, isl.peakY + 4.2, isl.z));                     // Beschriftung
      pts.push(new Vector3(isl.x + isl.harbor.x + 2.5, 9, isl.z + isl.harbor.z - 1)); // Leuchtturm mit Fahne
      for (const t of isl.terraces) if (t.phase.kind === 'side') disc(t.worldX, t.worldZ, t.radius + 3);
    }
    if (!pts.length) disc(0, 0, 35);

    // Ränder der freien Fläche als Steigung zur Blickachse; das Panel rückt die Bildmitte bereits selbst (_applyViewOffset)
    const tan = Math.tan(MathUtils.degToRad(this.camera.fov / 2)) / (h / 2);
    const right = Math.max(120, (w - this._viewInsetTarget) / 2 - 28) * tan, left = -right;
    const top = Math.max(60, h / 2 - 92) * tan, bottom = -Math.max(60, h / 2 - 28) * tan;
    // q = Tiefe entlang der Blickrichtung; je Bildrand zählt nur der äußerste Punkt
    let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity;
    for (const p of pts) {
      const q = -p.dot(back), y = p.dot(up);
      l = Math.min(l, p.x - left * q); r = Math.max(r, p.x - right * q);
      b = Math.min(b, y - bottom * q); t = Math.max(t, y - top * q);
    }
    const depth = Math.min((l - r) / (right - left), (b - t) / (top - bottom));
    // Blickziel = Schnitt der Blickachse mit der Inselebene (y = 1)
    const place = (d) => {
      const cx = ((l + left * d) + (r + right * d)) / 2, cy = ((b + bottom * d) + (t + top * d)) / 2;
      const pos = new Vector3(cx, 0, 0).addScaledVector(up, cy).addScaledVector(back, -d);
      const dist = (pos.y - 1) / back.y;
      return { pos, dist, look: pos.clone().addScaledVector(back, -dist) };
    };
    let v = place(depth);
    if (v.dist < 88) { v = { ...v, pos: v.look.clone().addScaledVector(back, 88), dist: 88 }; } // kleine Welten nicht zu nah
    this.controls.maxDistance = Math.max(210, v.dist * 1.25);
    return v;
  }

  // Kamera auf das aktuell gewählte Objekt nachführen, nachdem Inseln verschoben wurden
  refocus() {
    const s = this.state;
    if (s.level === 'world' || !s.selectedProjectId) this.goToWorld();
    else if (s.selectedApId && this.layout.buildingMap.has(s.selectedApId)) this.focusAp(s.selectedApId);
    else if (s.selectedPhaseId && this.layout.terraceMap.has(s.selectedPhaseId)) this.focusPhase(s.selectedPhaseId);
    else this.focusIsland(s.selectedProjectId);
  }

  // Hat der Nutzer die Ansicht gedreht/geneigt, bleibt seine Blickrichtung erhalten:
  // nur der Abstand zum Objekt wird auf den Standardwert gesetzt. Sonst gilt die Standardsicht.
  _keepUserAngle(defaultPos, look) {
    if (!this._userAdjustedView) return defaultPos;
    const dir = this.camera.position.clone().sub(this.controls.target);
    if (dir.lengthSq() < 1e-6) return defaultPos;
    const dist = defaultPos.distanceTo(look);
    return look.clone().add(dir.normalize().multiplyScalar(dist));
  }

  focusIsland(projectId, instant = false) {
    const entry = this.islandGroups.get(projectId);
    if (!entry) return;
    const isl = entry.island;
    this.state.level = 'island';
    this.state.selectedProjectId = projectId;
    this.state.selectedPhaseId = null;
    this.state.selectedApId = null;
    this.selectionRing.visible = false;

    const dist = Math.max(25, isl.radius * 2.15);
    const hasSide = isl.terraces.some((t) => t.phase.kind === 'side');
    const camPos = new Vector3(isl.x + dist * 0.14, dist * 0.88, isl.z + dist * 1.05);
    const look = new Vector3(isl.x - (hasSide ? 2.5 : 0), 2.0, isl.z + 1.0);
    this._animateCamera(this._keepUserAngle(camPos, look), look, instant);
    this._notifyState();
  }

  focusPhase(phaseId, instant = false) {
    const t = this.layout.terraceMap.get(phaseId);
    if (!t) return;
    this.state.level = 'detail';
    this.state.selectedProjectId = t.project.id;
    this.state.selectedPhaseId = phaseId;
    this.state.selectedApId = null;
    this.selectionRing.visible = false;

    const camPos = new Vector3(t.worldX + 4.5, t.worldY + 12.5, t.worldZ + 14.5);
    const look = new Vector3(t.worldX, t.worldY + 0.6, t.worldZ);
    this._animateCamera(this._keepUserAngle(camPos, look), look, instant);
    this._notifyState();
  }

  focusAp(apId, instant = false) {
    const b = this.layout.buildingMap.get(apId);
    if (!b) return;
    const t = this.layout.terraceMap.get(b.ap.phaseId);
    this.state.level = 'detail';
    this.state.selectedProjectId = b.ap.projectId;
    this.state.selectedPhaseId = b.ap.phaseId;
    this.state.selectedApId = apId;

    this.selectionRing.position.set(b.worldX, b.worldY + 0.16, b.worldZ);
    this.selectionRing.visible = true;

    const camPos = new Vector3(b.worldX + 4.0, b.worldY + 10.2, b.worldZ + 12.2);
    const look = new Vector3(
      t ? (b.worldX * 0.65 + t.worldX * 0.35) : b.worldX,
      b.worldY + 0.5,
      t ? (b.worldZ * 0.65 + t.worldZ * 0.35) : b.worldZ
    );
    this._animateCamera(this._keepUserAngle(camPos, look), look, instant);
    this._notifyState();
  }

  setShowTradeRoutes(on) {
    this.state.showTradeRoutes = Boolean(on);
    this._notifyState();
  }

  setHideEntfallen(on) {
    this.state.hideEntfallen = Boolean(on);
    for (const obj of this.entfallenObjects) {
      obj.visible = !this.state.hideEntfallen;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this._notifyState();
  }

  setPulseOff(on) {
    this.state.pulseOff = Boolean(on);
    this._notifyState();
  }

  // Liefert einen Prüf-Schnappschuss aller animierten Größen (für automatisierten „Puls aus“-Test)
  getAnimationSnapshot() {
    return {
      animTime: this.animTime,
      waterY: this.waterMesh ? this.waterMesh.position.y : 0,
      beaconRot: this.redBeacons[0] ? this.redBeacons[0].diam.rotation.y : null,
      beaconOpacity: this.redBeacons[0] ? this.redBeacons[0].beamMat.opacity : null,
      yellowY: this.yellowMarkers[0] ? this.yellowMarkers[0].group.position.y : null,
      craneRot: this.cranes[0] ? this.cranes[0].pivot.rotation.y : null,
      flagRot: this.flags[0] ? this.flags[0].pivot.rotation.y : null,
      orbPos: (this.tradeRouteObjs[0] && this.tradeRouteObjs[0].orbs[0])
        ? this.tradeRouteObjs[0].orbs[0].mesh.position.toArray()
        : null,
    };
  }

  _applyAnimationsForTime(tSec) {
    // 0. Wolken-Schleier driften sehr langsam
    if (this.clouds) {
      for (const cl of this.clouds) {
        let x = cl.baseX + tSec * cl.speed;
        x = ((x + 220) % 440 + 440) % 440 - 220;
        cl.mesh.position.x = x;
      }
    }

    // 1. Kachelfreier GLSL-Wasser-Shader (stoppt bei „Puls aus“ komplett!)
    if (this.waterUniforms) {
      this.waterUniforms.uTime.value = tSec;
    }

    // 2. Rote Signal-Baken (2,4 s Puls)
    const pVal = pulseValue(tSec);
    for (const b of this.redBeacons) {
      b.beamMat.opacity = 0.20 + pVal * 0.42;
      b.diamMat.emissiveIntensity = 0.45 + pVal * 0.85;
      b.diam.rotation.y = tSec * 1.4;
      const s = 0.88 + pVal * 0.32;
      b.ring.scale.set(s, s, 1);
    }

    // 3. Gelbe Quest-Marker
    for (const m of this.yellowMarkers) {
      m.group.position.y = 2.65 + Math.sin(tSec * 2.4 + m.phase) * 0.22;
      m.group.rotation.y = tSec * 1.1 + m.phase;
    }

    // 4. Baustellen-Kräne (sanftes Schwenken)
    for (const c of this.cranes) {
      c.pivot.rotation.y = Math.sin(tSec * 0.85 + c.phase) * 0.55;
    }

    // 5. Fahnen auf erledigten Gebäuden
    for (const m of this.milestones) {
      m.mesh.rotation.y = tSec * 0.9 + m.phase;
      m.mesh.position.y = m.baseY + Math.sin(tSec * 2.1 + m.phase) * 0.08;
    }
    for (const bl of this.blockers) {
      bl.group.rotation.y = -tSec * 0.75 + bl.phase;
      bl.group.position.y = bl.baseY + Math.sin(tSec * 2.6 + bl.phase) * 0.05;
    }
    for (const f of this.flags) {
      f.pivot.rotation.y = (f.baseRot || 0) + Math.sin(tSec * 3.0 + f.phase) * 0.16;
    for (const bt of this.boats) {
      bt.group.position.y = bt.baseY + Math.sin(tSec * 1.3 + bt.phase) * 0.045;
      bt.group.rotation.z = Math.sin(tSec * 1.1 + bt.phase) * 0.05;
      bt.group.rotation.x = Math.sin(tSec * 0.9 + bt.phase) * 0.035;
    }
    }

    // 6. Handelsrouten-Lichtpunkte
    for (const item of this.tradeRouteObjs) {
      if (!item.group.visible) continue;
      const upVec = new Vector3(0, 1, 0);
      for (const orb of item.orbs) {
        const u = (tSec * 0.16 + orb.offset) % 1;
        const pos = item.curve.getPoint(u);
        const tan = item.curve.getTangent(u).normalize();
        orb.mesh.position.copy(pos);
        orb.mesh.position.y += 0.12;
        orb.mesh.quaternion.setFromUnitVectors(upVec, tan);
      }
    }
  }

  _projectToScreen(vec3) {
    const v = vec3.clone().project(this.camera);
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 800;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
      visible: v.z >= -1 && v.z <= 1,
    };
  }

  _emitProjectedLabels() {
    if (!this.cb.onProjectLabels) return;
    const projects = [];
    const phases = [];
    const aps = [];

    if (this.state.level === 'world') {
      for (const isl of this.layout.islands) {
        const p = this._projectToScreen(new Vector3(isl.x, isl.peakY + 4.2, isl.z));
        projects.push({ project: isl.project, x: p.x, y: p.y, visible: p.visible });
      }
    } else if (this.state.selectedProjectId) {
      const entry = this.islandGroups.get(this.state.selectedProjectId);
      if (entry) {
        for (const t of entry.island.terraces) {
          if (this.state.hideEntfallen && t.phase.kind === 'entfallen') continue;
          const p = this._projectToScreen(new Vector3(t.worldX, t.worldY + 2.35, t.worldZ));
          phases.push({ phase: t.phase, x: p.x, y: p.y, visible: p.visible });
        }
        if (this.state.level === 'detail' && this.state.selectedPhaseId) {
          const activeT = this.layout.terraceMap.get(this.state.selectedPhaseId);
          if (activeT) {
            for (const b of activeT.buildings) {
              if (this.state.hideEntfallen && b.ap.status === 'entfallen') continue;
              const yOff = b.ap.status === 'erledigt' ? 2.15 : (b.ap.status === 'in_arbeit' ? 2.2 : 1.25);
              const p = this._projectToScreen(new Vector3(b.worldX, b.worldY + yOff, b.worldZ));
              aps.push({ ap: b.ap, x: p.x, y: p.y, visible: p.visible });
            }
          }
        }
      }
    }

    this.cb.onProjectLabels({ projects, phases, aps });
  }

  // Baut den aufgelaufenen Zoom-Restweg bildratenunabhängig ab; Reste unter ~1/3 Pixel werden sofort erledigt
  _stepZoom(dt) {
    const rest = this._zoomRest;
    if (!rest) return;
    const vh = this.container.clientHeight || 800;
    const finish = this.reducedMotion || Math.abs(rest) * vh * 0.5 < 0.33;
    const step = finish ? rest : rest * (1 - Math.exp(-dt * 12));
    this._zoomRest = finish ? 0 : rest - step;
    this.controls._scale *= Math.exp(step);
  }

  _startLoop() {
    const tick = (now) => {
      this._rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.1, Math.max(0, (now - this.lastFrameNow) / 1000));
      this.lastFrameNow = now;

      // Kamera-Ease bleibt auch bei „Puls aus“ als Nutzer-Navigation nutzbar
      if (this.cameraAnim) {
        const elapsed = now - this.cameraAnim.startTime;
        const rawT = Math.min(1, elapsed / this.cameraAnim.duration);
        const ease = 1 - Math.pow(1 - rawT, 3);
        this.camera.position.lerpVectors(this.cameraAnim.fromPos, this.cameraAnim.toPos, ease);
        this.controls.target.lerpVectors(this.cameraAnim.fromTarget, this.cameraAnim.toTarget, ease);
        if (rawT >= 1) this.cameraAnim = null;
      }

      // Nachlass-Bewegung (Damping) abschneiden, sobald sie unter ~1/3 Pixel pro Frame liegt
      // -> Kamera & Labels kommen nach dem Loslassen zügig und danach exakt (0 px) zur Ruhe
      const ctl = this.controls;
      const dist = this.camera.position.distanceTo(ctl.target);
      const vh = this.container.clientHeight || 800;
      const worldPerPx = (2 * dist * Math.tan(MathUtils.degToRad(this.camera.fov * 0.5))) / vh;
      const epsAngle = (worldPerPx * 0.33) / Math.max(1, dist);
      if (ctl._sphericalDelta) {
        const sd = ctl._sphericalDelta;
        if (Math.hypot(sd.theta, sd.phi) * ctl.dampingFactor < epsAngle) {
          sd.theta = 0;
          sd.phi = 0;
        }
      }
      if (ctl._panOffset && ctl._panOffset.length() * ctl.dampingFactor < worldPerPx * 0.33) ctl._panOffset.set(0, 0, 0);

      this._stepZoom(dt);

      let insetMoving = false;
      if (this._viewInset !== this._viewInsetTarget) {
        const diff = this._viewInsetTarget - this._viewInset;
        this._viewInset = Math.abs(diff) < 0.5 ? this._viewInsetTarget : this._viewInset + diff * Math.min(1, dt * 9);
        this._applyViewOffset();
        insetMoving = true;
      }
      const cameraMoving = Boolean(this.controls.update()) || Boolean(this.cameraAnim) || insetMoving;
      if (this._paused) return;

      // Bei „Puls aus“ (oder prefers-reduced-motion) stehen SÄMTLICHE 3D-Animationen still
      const animating = !this.state.pulseOff && !this.reducedMotion;
      if (animating) {
        this.animTime += dt;
        this._applyAnimationsForTime(this.animTime);
      }

      // Ruhende Szene nicht ständig neu zeichnen (schont Akku und Lüfter); 1×/s als Sicherheitsnetz
      const idleTooLong = now - this._lastRenderNow > 1000;
      if (!(animating || cameraMoving || this._needsRender || idleTooLong)) return;
      this._needsRender = false;
      this._lastRenderNow = now;

      if (this.skyDome) this.skyDome.position.copy(this.camera.position);
      this.renderer.render(this.scene, this.camera);
      this.renderCount++;
      this._emitProjectedLabels();
    };
    this._rafId = requestAnimationFrame(tick);
  }
}

// Methoden der Teilmodule an die Klasse hängen (gleiches Verhalten wie zuvor, nur übersichtlicher verteilt)
Object.assign(InselweltScene.prototype, environmentMethods, islandMethods, buildingMethods);
