import { landmarkById } from '../../shared/world.js';
import { segments } from '../environments/geography.js';
import { clamp } from '../core/geometry.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  key = (p) => `${p.x},${p.z}`;
const network = new Map();
function node(x, z) {
  const id = `${x},${z}`;
  if (!network.has(id)) network.set(id, { x, z, links: [] });
  return network.get(id);
}
for (const s of segments) {
  const a = node(s.a[0], s.a[2]),
    b = node(s.b[0], s.b[2]);
  a.links.push(b);
  b.links.push(a);
}
function closestSegment(p) {
  let best,
    dist = Infinity;
  for (const s of segments) {
    const t = clamp(((p.x - s.a[0]) * s.dx + (p.z - s.a[2]) * s.dz) / s.len ** 2, 0, 1);
    const point = { x: s.a[0] + s.dx * t, z: s.a[2] + s.dz * t };
    const d = distance(point, p);
    if (d < dist) {
      best = { s, point };
      dist = d;
    }
  }
  return best;
}
export function walkingRoute(from, to) {
  if (distance(from, to) < 32) return [from, to];
  const a = closestSegment(from),
    b = closestSegment(to);
  if (a.s === b.s) return [from, a.point, b.point, to];
  const getEnds = (s) => [network.get(`${s.a[0]},${s.a[2]}`), network.get(`${s.b[0]},${s.b[2]}`)];
  const costs = new Map(),
    prev = new Map(),
    pending = new Set(network.values());
  for (const n of getEnds(a.s)) costs.set(n, distance(a.point, n));
  while (pending.size) {
    let current,
      min = Infinity;
    for (const n of pending)
      if ((costs.get(n) ?? Infinity) < min) {
        min = costs.get(n);
        current = n;
      }
    if (!current) break;
    pending.delete(current);
    for (const next of current.links) {
      const v = min + distance(current, next);
      if (v < (costs.get(next) ?? Infinity)) {
        costs.set(next, v);
        prev.set(next, current);
      }
    }
  }
  const ends = getEnds(b.s).sort(
    (x, y) =>
      (costs.get(x) ?? Infinity) +
      distance(x, b.point) -
      (costs.get(y) ?? Infinity) -
      distance(y, b.point),
  );
  if (!costs.has(ends[0])) return [from, to];
  const path = [];
  for (let n = ends[0]; n; n = prev.get(n)) path.unshift(n);
  return [from, a.point, ...path, b.point, to].filter((p, i, arr) => !i || key(p) !== key(arr[i - 1]));
}
export class Navigation {
  constructor(onArrive) {
    this.onArrive = onArrive;
    this.target = null;
    this.path = [];
    this.index = 0;
  }
  set(id, from) {
    const target = landmarkById(id);
    if (!target) return false;
    this.target = target;
    this.path = walkingRoute({ x: from.x, z: from.z }, target);
    this.index = 1;
    return true;
  }
  clear() {
    this.target = null;
    this.path = [];
    this.index = 0;
  }
  update(p) {
    if (!this.target) return;
    while (this.index < this.path.length - 1 && distance(p, this.path[this.index]) < 6) this.index++;
    if (distance(this.target, p) < 5.4) {
      const l = this.target;
      this.clear();
      this.onArrive(l);
    }
  }
  get next() {
    return this.path[this.index] || this.target;
  }
}
