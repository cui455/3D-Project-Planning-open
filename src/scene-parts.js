// Baukasten für detaillierte Objekte: fasst viele Einzelteile zu einer Geometrie zusammen (ein Zeichenaufruf)
import { BufferGeometry, Color, Euler, Float32BufferAttribute, Matrix4, Quaternion, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SHARED_GEOS, hash2 } from './scene-common.js';

// Sammelt Einzelteile und fasst sie zu einer Geometrie mit Farbe je Eckpunkt zusammen
export class Part {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; }

  // uv: 'box' = Projektion nach Hauptrichtung (Maßstab scale), 'grain' = wie box, Maserung entlang der längsten Kante,
  //     'flat' = ein Texturpunkt, 'keep' = vorhandene UVs. shade(x, y, z) dunkelt je Eckpunkt ab.
  add(geo, { at = [0, 0, 0], rot = [0, 0, 0], color = '#ffffff', uv = 'flat', scale = 1, shade = null } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    const q = new Quaternion().setFromEuler(new Euler(rot[0], rot[1], rot[2]));
    const m = new Matrix4().compose(new Vector3(at[0], at[1], at[2]), q, new Vector3(1, 1, 1));
    const c = new Color(color);
    g.computeBoundingBox();
    const size = g.boundingBox.getSize(new Vector3()).toArray();
    const long = size.indexOf(Math.max(...size));
    const off = hash2(at[0] * 7 + at[1], at[2] * 5 + at[1] * 3);
    const v = new Vector3(), nn = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n, i);
      let tu = 0.37, tv = 0.37;
      if (uv === 'keep') { tu = t.getX(i); tv = t.getY(i); } else if (uv === 'box' || uv === 'grain') {
        // Hauptrichtung je Dreieck, sonst verzerrt die Textur an gefasten Kanten
        const k = i - (i % 3);
        const a = [0, 1, 2].map((ax) => Math.abs(n.getComponent(k, ax) + n.getComponent(k + 1, ax) + n.getComponent(k + 2, ax)));
        const axis = a.indexOf(Math.max(...a));
        const l = [v.x, v.y, v.z];
        let ua = axis === 0 ? 2 : 0, va = axis === 1 ? 2 : 1;
        if (uv === 'grain' && va === long) [ua, va] = [va, ua];
        tu = l[ua] * scale + (uv === 'grain' ? off : 0);
        tv = l[va] * scale + (uv === 'grain' ? off * 3.7 : 0);
      }
      v.applyMatrix4(m); nn.applyQuaternion(q);
      const s = shade ? shade(v.x, v.y, v.z) : 1;
      this.pos.push(v.x, v.y, v.z);
      this.nor.push(nn.x, nn.y, nn.z);
      this.uv.push(tu, tv);
      this.col.push(c.r * s, c.g * s, c.b * s);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
    return this;
  }

  // Dreieck/Viereck direkt: pts, uvs und colors je Ecke; normals je Ecke oder eine für alle. Vorderseite zeigt zur Normale.
  face(pts, { normals, uvs, colors }) {
    const N = Array.isArray(normals) ? normals : pts.map(() => normals);
    const e1 = new Vector3().subVectors(pts[1], pts[0]), e2 = new Vector3().subVectors(pts[2], pts[0]);
    const flip = e1.cross(e2).dot(N[0]) < 0;
    const order = pts.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3];
    if (flip) order.reverse();
    for (const k of order) {
      this.pos.push(pts[k].x, pts[k].y, pts[k].z);
      this.nor.push(N[k].x, N[k].y, N[k].z);
      this.uv.push(uvs[k][0], uvs[k][1]);
      this.col.push(colors[k].r, colors[k].g, colors[k].b);
    }
    return this;
  }

  // Ergebnis gilt als geteilt: bleibt bei Neuaufbau der Welt erhalten (Aufrufer speichern es zwischen)
  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    SHARED_GEOS.add(g);
    return g;
  }
}

// Quader mit leicht gerundeten Kanten
export const bevel = (w, h, d, r = 0.012) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w * 0.45, h * 0.45, d * 0.45));

// Zwischenspeicher für lageabhängige Formen (Plateaus, Brücken): Bei Farb-, Namens- oder Statusänderungen
// bleiben sie gleich. build() liefert ein Objekt aus Geometrien; über max wird der älteste Eintrag freigegeben.
export function geometryCache(max) {
  const map = new Map();
  return {
    get(key, build) {
      let entry = map.get(key);
      if (entry) map.delete(key);
      else {
        entry = build();
        if (map.size >= max) {
          const [oldKey, old] = map.entries().next().value;
          for (const g of Object.values(old)) { SHARED_GEOS.delete(g); g.dispose(); }
          map.delete(oldKey);
        }
      }
      map.set(key, entry); // zuletzt benutzt ans Ende
      return entry;
    },
  };
}

// Drehkörper um die y-Achse aus einem Profil [[Radius, Höhe], …]; smooth = weiche Übergänge entlang des Profils.
// tiles = Texturkacheln je Umfang, scale = Kacheln je Höheneinheit, shade(y) dunkelt ab.
export function lathe(part, profile, { segs = 20, color = '#ffffff', smooth = false, tiles = 4, scale = 1, shade = null, at = [0, 0, 0] } = {}) {
  const base = new Color(color);
  const slope = profile.slice(1).map(([r, y], i) => new Vector3(y - profile[i][1], profile[i][0] - r, 0).normalize());
  const normalAt = (i, j) => { // Profilpunkt j als Teil des Abschnitts i
    if (!smooth) return slope[i];
    const o = j === i ? slope[i - 1] : slope[i + 1];
    return o ? slope[i].clone().add(o).normalize() : slope[i];
  };
  let run = 0;
  for (let i = 0; i < profile.length - 1; i++) {
    const l = Math.hypot(profile[i + 1][0] - profile[i][0], profile[i + 1][1] - profile[i][1]);
    for (let k = 0; k < segs; k++) {
      const corner = (j, kk) => {
        const a = (kk / segs) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), [r, y] = profile[j], n = normalAt(i, j);
        return {
          p: new Vector3(at[0] + c * r, at[1] + y, at[2] + s * r), n: new Vector3(c * n.x, n.y, s * n.x),
          uv: [(kk / segs) * tiles, (run + (j > i ? l : 0)) * scale], c: base.clone().multiplyScalar(shade ? shade(y) : 1),
        };
      };
      let q = [corner(i, k), corner(i, k + 1), corner(i + 1, k + 1), corner(i + 1, k)];
      if (profile[i][0] < 1e-4) q = [q[0], q[2], q[3]]; else if (profile[i + 1][0] < 1e-4) q = [q[0], q[1], q[2]];
      part.face(q.map((v) => v.p), { normals: q.map((v) => v.n), uvs: q.map((v) => v.uv), colors: q.map((v) => v.c) });
    }
    run += l;
  }
  return part;
}
