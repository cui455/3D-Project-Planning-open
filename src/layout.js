import { resolveRoutes } from './route-layout.js';
import { islandProfileY } from './terrain.js';
// Organisches, asymmetrisches 3D-Inselwelt-Layout (ohne three.js)

// Höchstmögliche Geländehöhe der Hauptinsel an einem lokalen Punkt (konservativ: Küsten-Wobble und
// Plateau-Rauschen von makeSoftIsland eingerechnet). Terrassen müssen darüber liegen, sonst versinken sie.
const TERRAIN_TOP_Y = 0.95;
const TERRAIN_WOBBLE = 0.075;
const TERRAIN_NOISE = 0.09;
function maxGroundY(x, z, terrainRadius) {
  const f = Math.hypot(x, z) / (terrainRadius * (1 + TERRAIN_WOBBLE));
  return islandProfileY(f, TERRAIN_TOP_Y) + TERRAIN_NOISE;
}
function maxGroundUnderTerrace(t, terrainRadius) {
  let m = maxGroundY(t.x, t.z, terrainRadius);
  const footR = t.radius + 0.5; // Klippenfuß ist etwas breiter als das Plateau
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    for (const k of [0.5, 1]) {
      m = Math.max(m, maxGroundY(t.x + Math.cos(a) * footR * k, t.z + Math.sin(a) * footR * k, terrainRadius));
    }
  }
  return m;
}
// Mindestabstand der Plateau-Oberkante über dem Gelände
const MIN_RISE = { main: 0.06, entfallen: 0.32 };

function terraceRadiusForAps(count) {
  if (count <= 2) return 2.9;
  if (count <= 4) return 3.5;
  if (count <= 6) return 4.1;
  if (count <= 9) return 4.7;
  return 5.3;
}

function layoutBuildingsOnTerrace(aps, radius) {
  const n = aps.length;
  const positions = [];
  if (n === 0) return positions;
  const usable = radius * 0.68;
  if (n === 1) {
    positions.push({ x: 0, z: 0, rotY: 0.4 });
    return positions;
  }
  if (n <= 6) {
    const r = n <= 3 ? usable * 0.56 : usable * 0.76;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.35;
      positions.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, rotY: -a + Math.PI * 0.5 });
    }
    return positions;
  }
  const innerCount = n >= 10 ? 3 : (n >= 8 ? 2 : 1);
  const outerCount = n - innerCount;
  const rInner = innerCount === 1 ? 0 : usable * 0.34;
  const rOuter = usable * 0.87;
  for (let i = 0; i < innerCount; i++) {
    const a = (i / innerCount) * Math.PI * 2 + 0.5;
    positions.push({ x: Math.cos(a) * rInner, z: Math.sin(a) * rInner, rotY: -a + 0.6 });
  }
  for (let i = 0; i < outerCount; i++) {
    const a = (i / outerCount) * Math.PI * 2 + 0.2;
    positions.push({ x: Math.cos(a) * rOuter, z: Math.sin(a) * rOuter, rotY: -a + Math.PI * 0.5 });
  }
  return positions;
}

function layoutMainTerraces(mainPhases) {
  const n = mainPhases.length;
  const result = [];
  if (n === 0) return result;
  const stepY = 0.78;
  const baseY = 1.1;

  if (n === 1) {
    const r = terraceRadiusForAps(mainPhases[0].aps.length);
    result.push({ phase: mainPhases[0], x: 0, y: baseY, z: 0, radius: r });
    return result;
  }

  if (n === 2) {
    const coords = [{ x: -4.2, z: 3.2 }, { x: 4.4, z: -2.8 }];
    for (let i = 0; i < 2; i++) {
      const r = terraceRadiusForAps(mainPhases[i].aps.length);
      result.push({ phase: mainPhases[i], x: coords[i].x, y: baseY + i * stepY, z: coords[i].z, radius: r });
    }
    return result;
  }

  if (n === 3) {
    const coords = [{ x: -5.2, z: 5.0 }, { x: 5.4, z: 2.8 }, { x: 0.2, z: -4.8 }];
    for (let i = 0; i < 3; i++) {
      const r = terraceRadiusForAps(mainPhases[i].aps.length);
      result.push({ phase: mainPhases[i], x: coords[i].x, y: baseY + i * stepY, z: coords[i].z, radius: r });
    }
    return result;
  }

  if (n === 4) {
    const coords = [{ x: -5.6, z: 5.4 }, { x: 4.8, z: 5.0 }, { x: 5.8, z: -3.6 }, { x: -3.8, z: -4.6 }];
    for (let i = 0; i < 4; i++) {
      const r = terraceRadiusForAps(mainPhases[i].aps.length);
      result.push({ phase: mainPhases[i], x: coords[i].x, y: baseY + i * stepY, z: coords[i].z, radius: r });
    }
    return result;
  }

  if (n === 5) {
    const coords = [
      { x: -6.0, z: 6.6 }, { x: 5.0, z: 6.4 }, { x: 7.8, z: -0.8 },
      { x: -4.6, z: -1.2 }, { x: 1.6, z: -7.4 },
    ];
    for (let i = 0; i < 5; i++) {
      const r = terraceRadiusForAps(mainPhases[i].aps.length);
      result.push({ phase: mainPhases[i], x: coords[i].x, y: baseY + i * stepY, z: coords[i].z, radius: r });
    }
    return result;
  }

  if (n === 6) {
    const coords = [
      { x: -6.4, z: 7.0 }, { x: 4.2, z: 7.2 }, { x: 8.8, z: 0.4 },
      { x: 4.6, z: -6.6 }, { x: -6.0, z: -0.6 }, { x: -2.2, z: -7.6 },
    ];
    for (let i = 0; i < 6; i++) {
      const r = terraceRadiusForAps(mainPhases[i].aps.length);
      result.push({ phase: mainPhases[i], x: coords[i].x, y: baseY + i * stepY, z: coords[i].z, radius: r });
    }
    return result;
  }

  if (n === 8) {
    const coords = [
      { x: -7.4, z: 9.4 }, { x: 1.5, z: 10.4 }, { x: 9.4, z: 6.4 }, { x: 10.6, z: -1.6 },
      { x: 6.4, z: -8.6 }, { x: -3.2, z: -10.5 }, { x: -9.8, z: -2.4 }, { x: 0.4, z: -0.6 },
    ];
    for (let i = 0; i < 8; i++) {
      const r = terraceRadiusForAps(mainPhases[i].aps.length);
      const y = baseY + i * 0.68 + (i === 7 ? 0.75 : 0);
      result.push({ phase: mainPhases[i], x: coords[i].x, y, z: coords[i].z, radius: r });
    }
    return result;
  }

  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1);
    const angle = Math.PI * 0.65 - t * Math.PI * 1.95;
    const dist = 10.5 * (1 - t * 0.48);
    const r = terraceRadiusForAps(mainPhases[i].aps.length);
    result.push({
      phase: mainPhases[i],
      x: Math.cos(angle) * dist,
      y: baseY + i * 0.68,
      z: Math.sin(angle) * dist,
      radius: r,
    });
  }
  return result;
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

// Findet eine harmonische, organische, asymmetrische Position ohne Überlappung mit bestehenden Inseln
export function findOrganicIslandPos(placedIslands, newOuterRadius, seedStr = 'island') {
  const minWaterGap = 15.5;
  const seedAngle = hashStr(seedStr) * Math.PI * 2;
  const goldenAngle = 2.399963229728653;

  if (placedIslands.length === 0) {
    return { x: -12.5, z: -6.5 };
  }

  // Schwerpunkt der bestehenden Inseln berechnen, damit neue Inseln harmonisch ums Archipel wachsen
  let cx = 0;
  let cz = 0;
  for (const isl of placedIslands) {
    cx += isl.x;
    cz += isl.z;
  }
  cx /= placedIslands.length;
  cz /= placedIslands.length;

  for (let step = 0; step < 180; step++) {
    const ringDist = 26 + step * 2.1;
    const angle = seedAngle + step * goldenAngle;
    // Leicht asymmetrische Ellipsen-Gewichtung (1.18 : 0.88) für angenehme Widescreen-Wirkung
    const jitter = (hashStr(seedStr + '-' + step) - 0.5) * 4.5;
    const candX = cx + Math.cos(angle) * ringDist * 1.16 + jitter;
    const candZ = cz + Math.sin(angle) * ringDist * 0.88 - jitter * 0.6;

    let ok = true;
    for (const other of placedIslands) {
      const dist = Math.hypot(candX - other.x, candZ - other.z);
      if (dist < newOuterRadius + other.outerRadius + minWaterGap) {
        ok = false;
        break;
      }
    }
    if (ok) {
      return { x: Math.round(candX * 10) / 10, z: Math.round(candZ * 10) / 10 };
    }
  }
  return { x: Math.round((cx + 75) * 10) / 10, z: Math.round((cz + 35) * 10) / 10 };
}

// Position direkt im Raw-Projekt verankern, damit sie beim Speichern erhalten bleibt
function anchorProject(model, project, pos) {
  const rawProj = model.raw && model.raw.projects.find((rp) => rp.id === project.id);
  if (rawProj) rawProj.pos = { ...pos };
  project.pos = { ...pos };
}

export function computeArchipelagoLayout(model) {
  const islands = [];
  const terraceMap = new Map();
  const buildingMap = new Map();

  // 1. Durchgang: Größe und Position jeder Insel
  const plans = [];
  for (const project of model.projects) {
    const mainPhases = project.phases.filter((ph) => ph.kind === 'main');
    const entfallenPhases = project.phases.filter((ph) => ph.kind === 'entfallen');
    const sidePhases = project.phases.filter((ph) => ph.kind === 'side');

    const placedMain = layoutMainTerraces(mainPhases);

    const placedEntfallen = entfallenPhases.map((ph, idx) => {
      const r = terraceRadiusForAps(ph.aps.length) * 0.92;
      const x = -9.6 - idx * 3.5;
      const z = -7.8 - idx * 2.5;
      return { phase: ph, x, y: 0.52, z, radius: r };
    });

    let maxExtent = 8.5;
    for (const t of [...placedMain, ...placedEntfallen]) {
      const dist = Math.hypot(t.x, t.z) + t.radius + 2.2;
      if (dist > maxExtent) maxExtent = dist;
    }
    const islandRadius = Math.min(18.5, Math.max(10.5, maxExtent));
    const outerRadius = islandRadius + (sidePhases.length > 0 ? 5.5 : 1.5);

    // Gespeicherte Position nutzen oder organisch-asymmetrisch platzieren
    let anchor = project.pos;
    if (!anchor || typeof anchor.x !== 'number' || typeof anchor.z !== 'number') {
      anchor = findOrganicIslandPos(plans, outerRadius, project.id);
      anchorProject(model, project, anchor);
    }

    const placedSide = sidePhases.map((ph, idx) => {
      const r = terraceRadiusForAps(ph.aps.length) * 0.95;
      const angle = Math.PI * 0.86 + idx * 0.34;
      const bridgeGap = 3.2;
      const dist = islandRadius + bridgeGap + r;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const shoreX = Math.cos(angle) * (islandRadius - 0.5);
      const shoreZ = Math.sin(angle) * (islandRadius - 0.5);
      const isletShoreX = Math.cos(angle) * (dist - r + 0.3);
      const isletShoreZ = Math.sin(angle) * (dist - r + 0.3);
      return {
        phase: ph,
        x,
        y: 0.95,
        z,
        radius: r,
        bridge: {
          from: { x: shoreX, y: 0.72, z: shoreZ },
          to: { x: isletShoreX, y: 0.72, z: isletShoreZ },
        },
      };
    });

    plans.push({
      project, placedMain, placedEntfallen, placedSide, islandRadius, outerRadius,
      id: project.id, x: anchor.x, z: anchor.z, radius: islandRadius,
      islets: placedSide.map((t) => ({ x: t.x, z: t.z, r: t.radius + 1.6 })),
    });
  }

  // Handelsrouten dürfen nicht über dazwischenliegende Inseln führen: Inseln bei Bedarf umordnen
  const indexOf = new Map(plans.map((p, i) => [p.id, i]));
  const pairs = new Map();
  for (const r of model.tradeRoutes || []) {
    const a = indexOf.get(r.fromProjectId), b = indexOf.get(r.toProjectId);
    if (a !== undefined && b !== undefined && a !== b) pairs.set(Math.min(a, b) + '-' + Math.max(a, b), { a, b });
  }
  const moved = resolveRoutes(plans, [...pairs.values()]).map((i) => plans[i].id);
  for (const p of plans) if (moved.includes(p.id)) anchorProject(model, p.project, { x: p.x, z: p.z });

  // 2. Durchgang: Plateaus, Gebäude und Wege an ihre Weltposition setzen
  for (const plan of plans) {
    const { project, placedMain, placedEntfallen, placedSide, islandRadius, outerRadius } = plan;
    const anchor = { x: plan.x, z: plan.z };

    // Haupt- und Brache-Plateaus stehen auf der Hauptinsel: nie unter deren Oberfläche absenken
    const terrainRadius = islandRadius + 0.55;
    for (const t of [...placedMain, ...placedEntfallen]) {
      const rise = t.phase.kind === 'entfallen' ? MIN_RISE.entfallen : MIN_RISE.main;
      const minY = maxGroundUnderTerrace(t, terrainRadius) + rise;
      if (t.y < minY) t.y = Math.round(minY * 100) / 100;
    }

    const allTerraces = [...placedMain, ...placedEntfallen, ...placedSide].map((t) => {
      const worldX = anchor.x + t.x;
      const worldZ = anchor.z + t.z;
      const bCoords = layoutBuildingsOnTerrace(t.phase.aps, t.radius);
      const buildings = t.phase.aps.map((ap, i) => {
        const bc = bCoords[i] || { x: 0, z: 0, rotY: 0 };
        const bItem = {
          ap,
          localX: bc.x,
          localZ: bc.z,
          worldX: worldX + bc.x,
          worldY: t.y,
          worldZ: worldZ + bc.z,
          rotY: bc.rotY,
        };
        buildingMap.set(ap.id, bItem);
        return bItem;
      });

      const terraceObj = {
        phase: t.phase,
        project,
        localX: t.x,
        localY: t.y,
        localZ: t.z,
        worldX,
        worldY: t.y,
        worldZ,
        radius: t.radius,
        bridge: t.bridge || null,
        buildings,
      };
      terraceMap.set(t.phase.id, terraceObj);
      return terraceObj;
    });

    const phasePaths = [];
    for (let i = 0; i < placedMain.length - 1; i++) {
      const a = terraceMap.get(placedMain[i].phase.id);
      const b = terraceMap.get(placedMain[i + 1].phase.id);
      if (a && b) {
        phasePaths.push({ from: a, to: b, completed: a.phase.isComplete });
      }
    }

    const harborAngle = Math.PI * 0.54;
    const harbor = {
      x: Math.cos(harborAngle) * (islandRadius + 0.4),
      z: Math.sin(harborAngle) * (islandRadius + 0.4),
      angle: harborAngle,
    };

    let peakY = 2.0;
    for (const t of allTerraces) {
      if (t.localY > peakY) peakY = t.localY;
    }

    islands.push({
      project,
      x: anchor.x,
      z: anchor.z,
      radius: islandRadius,
      outerRadius,
      peakY,
      harbor,
      terraces: allTerraces,
      phasePaths,
    });
  }

  return { islands, terraceMap, buildingMap, moved };
}
