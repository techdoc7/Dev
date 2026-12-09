import * as T from 'three';

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export function random(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const primitives = {
  box: new T.BoxGeometry(1, 1, 1),
  column: new T.CylinderGeometry(1, 1, 1, 12),
  rod: new T.CylinderGeometry(0.78, 1, 1, 5),
  pebble: new T.IcosahedronGeometry(1, 0),
  sphere: new T.SphereGeometry(1, 20, 12),
  ring: new T.TorusGeometry(1, 0.052, 6, 48),
  disc: new T.CylinderGeometry(1, 1, 1, 48),
  leaf: new T.OctahedronGeometry(1),
};
function shardGeometry() {
  const points = [],
    n = 6,
    rings = [
      [0, 0.72, 0],
      [0.14, 1, 0],
      [0.72, 0.83, 0.12],
      [1, 0.035, 0.31],
    ];
  const v = (r, i) => [Math.cos((i * TAU) / n) * r[1] + r[2], r[0], Math.sin((i * TAU) / n) * r[1]];
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < n; i++) {
      const a = v(rings[j], i),
        b = v(rings[j], i + 1),
        c = v(rings[j + 1], i),
        d = v(rings[j + 1], i + 1);
      points.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  return g;
}
primitives.shard = shardGeometry();
const transform = new T.Object3D(),
  start = new T.Vector3(),
  end = new T.Vector3(),
  axis = new T.Vector3(0, 1, 0);
/** A region owns one draw call per geometry/material combination, including its foliage. */
export class Batch {
  constructor(group) {
    this.group = group;
    this.entries = new Map();
  }
  put(shape, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    transform.position.set(x, y, z);
    transform.scale.set(sx, sy, sz);
    transform.rotation.set(rx, ry, rz);
    transform.updateMatrix();
    this.addMatrix(shape, mat, transform.matrix);
  }
  addMatrix(shape, mat, matrix) {
    const key = shape + mat.uuid;
    let e = this.entries.get(key);
    if (!e) {
      e = { shape, mat, matrices: [] };
      this.entries.set(key, e);
    }
    e.matrices.push(matrix.clone());
  }
  beam(mat, a, b, r, shape = 'rod') {
    start.fromArray(a);
    end.fromArray(b);
    const len = start.distanceTo(end);
    transform.position.copy(start).lerp(end, 0.5);
    transform.quaternion.setFromUnitVectors(axis, end.sub(start).normalize());
    transform.scale.set(r, len, r);
    transform.updateMatrix();
    this.addMatrix(shape, mat, transform.matrix);
  }
  flush() {
    for (const { shape, mat, matrices } of this.entries.values()) {
      const mesh = new T.InstancedMesh(primitives[shape], mat, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.computeBoundingSphere();
      mesh.castShadow = !mat.transparent;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    this.entries.clear();
  }
}
export class Surface {
  constructor() {
    this.p = [];
    this.uv = [];
    this.colors = [];
  }
  tri(a, b, c, ua = [0, 0], ub = [1, 0], uc = [0, 1], color = [1, 1, 1]) {
    this.p.push(...a, ...b, ...c);
    this.uv.push(...ua, ...ub, ...uc);
    this.colors.push(...color, ...color, ...color);
  }
  quad(a, b, c, d, w = 1, h = 1, color = [1, 1, 1], v = 0) {
    this.tri(a, b, d, [0, v], [w, v], [0, v + h], color);
    this.tri(b, c, d, [w, v], [w, v + h], [0, v + h], color);
  }
  mesh(mat) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new T.Mesh(g, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
}
export class Lines {
  constructor() {
    this.p = [];
    this.c = [];
  }
  add(a, b, color = [0.55, 0.79, 0.85]) {
    this.p.push(...a, ...b);
    this.c.push(...color, ...color);
  }
  mesh(opacity = 0.65) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    return new T.LineSegments(
      g,
      new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false }),
    );
  }
}
