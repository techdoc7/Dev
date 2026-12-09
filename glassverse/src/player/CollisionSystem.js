import { groundHeight } from '../environments/geography.js';

const cell = 24;
function edgeDistance(x, z, a, b) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2;
}
export class CollisionSystem {
  constructor() {
    this.cells = new Map();
    this.floors = [];
  }
  insert(shape, x0, z0, x1, z1) {
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++)
      for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) {
        const key = i + ',' + j;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(shape);
      }
  }
  circle(x, z, r, min, max) {
    this.insert({ type: 'circle', x, z, r, min, max }, x - r - 1, z - r - 1, x + r + 1, z + r + 1);
  }
  wall(a, b, min, max, r = 0.1) {
    this.insert(
      { type: 'wall', a, b, r, min, max },
      Math.min(a[0], b[0]) - 1,
      Math.min(a[1], b[1]) - 1,
      Math.max(a[0], b[0]) + 1,
      Math.max(a[1], b[1]) + 1,
    );
  }
  polygon(points, min, max) {
    const xx = points.map((p) => p[0]),
      zz = points.map((p) => p[1]);
    this.insert(
      { type: 'polygon', points, min, max },
      Math.min(...xx) - 1,
      Math.min(...zz) - 1,
      Math.max(...xx) + 1,
      Math.max(...zz) + 1,
    );
  }
  floor(x, z, maxSurface = Infinity) {
    let h = groundHeight(x, z, maxSurface);
    for (const f of this.floors) {
      if (
        f.y <= maxSurface &&
        Math.abs(x - f.x) < f.rx &&
        Math.abs(z - f.z) < f.rz &&
        ((x - f.x) / f.rx) ** 2 + ((z - f.z) / f.rz) ** 2 <= 1
      )
        h = Math.max(h, f.y);
    }
    return h;
  }
  blocked(x, feet, z, r = 0.35, height = 1.73) {
    if (x < -390 || x > 385 || z < -470 || z > 342) return true;
    const candidates = this.cells.get(Math.floor(x / cell) + ',' + Math.floor(z / cell));
    if (!candidates) return false;
    for (const s of candidates) {
      if (feet >= s.max - 0.015 || feet + height < s.min) continue;
      if (s.type === 'circle') {
        if ((x - s.x) ** 2 + (z - s.z) ** 2 < (r + s.r) ** 2) return true;
      } else if (s.type === 'wall') {
        if (edgeDistance(x, z, s.a, s.b) < (r + s.r) ** 2) return true;
      } else {
        let inside = false;
        const p = s.points;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
          if (edgeDistance(x, z, p[j], p[i]) < r * r) return true;
          if (
            p[i][1] > z !== p[j][1] > z &&
            x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
          )
            inside = !inside;
        }
        if (inside) return true;
      }
    }
    return false;
  }
  move(p, dx, dz) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.22));
    for (let i = 0; i < n; i++) {
      const x = p.x + dx / n,
        z = p.z + dz / n;
      if (!this.blocked(x, p.y, p.z) && this.floor(x, p.z, p.y + 2.1) < p.y + 0.63) p.x = x;
      if (!this.blocked(p.x, p.y, z) && this.floor(p.x, z, p.y + 2.1) < p.y + 0.63) p.z = z;
    }
  }
}
