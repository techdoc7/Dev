import * as T from 'three';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';
// The mirror sees a reduced landscape, shoreline structures and tree silhouettes.
// Layer zero remains the world seen by the player and by interaction rays.
export const REFLECTION_LAYER = 1;

export function gridIndices(columns, rows, stride = 1) {
  const indices = [];
  for (let z = 0; z < rows - 1; z += stride) {
    const next = Math.min(z + stride, rows - 1);
    for (let x = 0; x < columns - 1; x += stride) {
      const right = Math.min(x + stride, columns - 1);
      const a = z * columns + x, b = next * columns + x;
      indices.push(a, b, z * columns + right, z * columns + right, b, next * columns + right);
    }
  }
  return indices;
}

export function addReflectionGrid(scene, surface, columns, rows, stride) {
  const geometry = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(surface.geometry.attributes))
    geometry.setAttribute(name, attribute);
  geometry.setIndex(gridIndices(columns, rows, stride));
  const proxy = new T.Mesh(geometry, surface.material);
  proxy.layers.set(REFLECTION_LAYER);
  scene.add(proxy);
}
export const mat = (color, opts = {}) =>
  new T.MeshStandardMaterial({
    color,
    roughness: 0.94,
    flatShading: true,
    ...opts,
  });
export function mesh(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
export function beam(parent, a, b, r, material, top = r, n = 7) {
  let v = new T.Vector3(...a),
    w = new T.Vector3(...b);
  let m = mesh(parent, new T.CylinderGeometry(top, r, v.distanceTo(w), n), material);
  m.position.addVectors(v, w).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), w.sub(v).normalize());
  return m;
}
export function box(parent, w, h, d, material, x, y, z) {
  return mesh(parent, new T.BoxGeometry(w, h, d), material, x, y, z);
}
export function coloredGeometry(positions, colors) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
export function bake(group) {
  const byMat = new Map();
  group.updateWorldMatrix(true, true);
  const inv = group.matrixWorld.clone().invert();
  group.traverse((m) => {
    if (m.isMesh) {
      const list = byMat.get(m.material) || [];
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      list.push(g);
      byMat.set(m.material, list);
      m.geometry.dispose();
    }
  });
  group.clear();
  for (let [material, list] of byMat) {
    const g = mergeGeometries(list);
    mesh(group, g, material);
    for (const old of list) old.dispose();
  }
}
export class Obstacles {
  constructor() {
    this.cells = new Map();
  }
  add(x, z, rx, rz = rx, active = () => true, bottom = -Infinity, top = Infinity) {
    const o = {
      x,
      z,
      rx,
      rz,
      active,
      bottom,
      top,
    };
    for (let i = Math.floor((x - rx - 1) / 12); i <= Math.floor((x + rx + 1) / 12); i++)
      for (let j = Math.floor((z - rz - 1) / 12); j <= Math.floor((z + rz + 1) / 12); j++) {
        const k = i + ',' + j;
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k).push(o);
      }
  }
  hit(x, z, y, r = 0.36) {
    return (this.cells.get(Math.floor(x / 12) + ',' + Math.floor(z / 12)) || []).some(
      (o) =>
        o.active() &&
        y + 1.6 > o.bottom &&
        y < o.top &&
        Math.abs(x - o.x) < o.rx + r &&
        Math.abs(z - o.z) < o.rz + r,
    );
  }
}
