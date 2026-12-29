// Reine Gelände-Mathematik ohne three.js (von layout.js und der 3D-Szene gemeinsam genutzt)
export function smooth01(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Höhenprofil der Inseln beim Radiusfaktor f (Wiese → Küstengras → Strand → Wasser)
export function islandProfileY(f, topY) {
  if (f <= 0.64) return topY;
  if (f <= 0.86) return topY - smooth01(0.64, 0.86, f) * (topY - 0.42);
  if (f <= 1.0) return 0.42 - smooth01(0.86, 1.0, f) * 0.30;
  return 0.12 - smooth01(1.0, 1.21, f) * 0.62;
}
