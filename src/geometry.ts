/** Distance from point to segment. */
export function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

export function hitsPolyline(points: number[], x: number, y: number, radius: number): boolean {
  if (points.length === 2) return Math.hypot(points[0] - x, points[1] - y) <= radius;
  for (let i = 0; i + 3 < points.length; i += 2) {
    if (segmentDistance(x, y, points[i], points[i + 1], points[i + 2], points[i + 3]) <= radius) return true;
  }
  return false;
}

/** Smooth SVG path through the points using quadratic midpoints. */
export function toPath(p: number[]): string {
  if (p.length < 2) return "";
  const n = (v: number) => Math.round(v * 10) / 10;
  let d = `M${n(p[0])} ${n(p[1])}`;
  if (p.length === 2) return d + "l0.1 0";
  for (let i = 2; i + 3 < p.length; i += 2) {
    d += `Q${n(p[i])} ${n(p[i + 1])} ${n((p[i] + p[i + 2]) / 2)} ${n((p[i + 1] + p[i + 3]) / 2)}`;
  }
  return d + `L${n(p[p.length - 2])} ${n(p[p.length - 1])}`;
}
