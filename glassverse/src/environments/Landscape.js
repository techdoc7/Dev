import * as T from 'three';
import { Batch, Surface, TAU, random, smooth } from '../core/geometry.js';
import { bedHeight, segments, gallerySegments } from './geography.js';

function noise(x, z) {
  let a = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return a - Math.floor(a);
}
function smoothNoise(x, z) {
  const ix = Math.floor(x),
    iz = Math.floor(z),
    u = smooth(0, 1, x - ix),
    v = smooth(0, 1, z - iz);
  return (
    (noise(ix, iz) * (1 - u) + noise(ix + 1, iz) * u) * (1 - v) +
    (noise(ix, iz + 1) * (1 - u) + noise(ix + 1, iz + 1) * u) * v
  );
}
export function buildTerrain(world) {
  const group = new T.Group(),
    { materials: m } = world;
  function grid(name, x0, x1, z0, z1, nx, nz, fn) {
    const p = [],
      col = [],
      uv = [],
      idx = [];
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const x = x0 + ((x1 - x0) * i) / nx,
          z = z0 + ((z1 - z0) * j) / nz,
          [y, c] = fn(x, z);
        p.push(x, y, z);
        col.push(...c);
        uv.push(x, z);
        if (i < nx && j < nz) {
          const a = j * (nx + 1) + i;
          idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
        }
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, m.terrain);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.userData.mainViewOnly = true;
    // Reflections cover fewer pixels: use the same relief samples with a coarser index grid.
    const reflectedGeometry = new T.BufferGeometry();
    for (const [name, attribute] of Object.entries(g.attributes))
      reflectedGeometry.setAttribute(name, attribute);
    const reflectedIndices = [];
    for (let j = 0; j < nz; j += 4) {
      for (let i = 0; i < nx; i += 4) {
        const nextI = Math.min(i + 4, nx),
          nextJ = Math.min(j + 4, nz);
        const a = j * (nx + 1) + i,
          b = j * (nx + 1) + nextI;
        const c = nextJ * (nx + 1) + i,
          d = nextJ * (nx + 1) + nextI;
        reflectedIndices.push(a, c, b, b, c, d);
      }
    }
    reflectedGeometry.setIndex(reflectedIndices);
    const reflectedTerrain = new T.Mesh(reflectedGeometry, m.terrain);
    reflectedTerrain.name = name + ' · reflection LOD';
    reflectedTerrain.layers.set(1);
    group.add(mesh, reflectedTerrain);
  }
  grid('Vitreous bedrock', -463, 446, -545, 388, 154, 161, (x, z) => {
    const h = bedHeight(x, z),
      f = smoothNoise(x * 0.055, z * 0.055);
    return [h, [0.11 + 0.19 * f, 0.215 + 0.21 * f, 0.225 + 0.22 * f]];
  });
  const rng = random(8002),
    peaks = [];
  for (let i = 0; i < 31; i++)
    peaks.push([
      -950 + i * 65 + rng() * 32,
      -547 - rng() * 226,
      63 + rng() * 137,
      57 + rng() * 122,
      63 + rng() * 120,
    ]);
  for (let i = 0; i < 9; i++)
    peaks.push([
      i % 2 ? -485 - rng() * 110 : 487 + rng() * 128,
      -430 + i * 66,
      40 + rng() * 70,
      72 + rng() * 65,
      97 + rng() * 66,
    ]);
  const mountain = (x, z) => {
    let height = -5;
    const warp = smoothNoise(x * 0.017, z * 0.017) * 26;
    for (const [cx, cz, h, w, d] of peaks) {
      const dist = Math.hypot((x + warp - cx) / w, (z + warp * 0.6 - cz) / d);
      height = Math.max(height, h * (1 - dist * 0.73));
    }
    const detail =
      (1 - Math.abs(smoothNoise(x * 0.034, z * 0.028) * 2 - 1)) * 11 +
      smoothNoise(x * 0.08, z * 0.063) * 5;
    height += detail * smooth(0, 45, height);
    const frost = smooth(33, 149, height) * 0.59 + smoothNoise(x * 0.11, z * 0.11) * 0.14;
    return [height, [0.185 + frost, 0.287 + frost * 0.94, 0.36 + frost * 0.89]];
  };
  if (world.relief) {
    const samples = world.relief;
    grid('Northern crystal watershed', -1100, 1100, -1080, -429, 400, 120, (x, z) => {
      const i = Math.round(((x + 1100) / 2200) * 400),
        j = Math.round(((z + 1080) / 651) * 120),
        n = samples[j * 401 + i] / 65535;
      const fade = smooth(429, 504, -z),
        h = n * 255 * fade - 7;
      const dx =
        ((samples[j * 401 + Math.min(i + 1, 400)] - samples[j * 401 + Math.max(i - 1, 0)]) / 65535) *
        22.8;
      const dz =
        ((samples[Math.min(j + 1, 120) * 401 + i] - samples[Math.max(j - 1, 0) * 401 + i]) / 65535) *
        23.5;
      const snow =
        smooth(0.13, 0.62, n - 0.35 * Math.hypot(dx, dz)) *
        (0.84 + 0.16 * smoothNoise(x * 0.27, z * 0.27));
      const rock =
        0.62 + 0.24 * smoothNoise(x * 0.083, z * 0.083) + 0.14 * Math.sin(z * 0.16 + h * 0.23);
      return [
        h,
        [(0.079 + 0.72 * snow) * rock, (0.126 + 0.69 * snow) * rock, (0.16 + 0.65 * snow) * rock],
      ];
    });
  } else grid('Northern crystal watershed', -1120, 1120, -970, -428, 270, 65, mountain);
  grid('Western escarpment', -780, -397, -480, 330, 47, 118, mountain);
  grid('Eastern escarpment', 391, 770, -480, 330, 46, 118, mountain);
  return group;
}
export function buildBridges(world) {
  const group = new T.Group(),
    b = new Batch(group),
    top = new Surface(),
    { materials: m } = world;
  for (const s of segments) {
    const { a, dx, dz, nx, nz, len, route } = s,
      w = route.width * 0.5;
    const point = (t, offset, up = 0) => [
      a[0] + t * dx + offset * nx,
      a[1] + (s.b[1] - a[1]) * t + up,
      a[2] + t * dz + offset * nz,
    ];
    const p0 = point(0, -w),
      p1 = point(0, w),
      p2 = point(1, w),
      p3 = point(1, -w);
    top.quad(p0, p1, p2, p3, w * 2, len);
    if (route.id === 'meridian') {
      for (const sign of [-1, 1]) {
        b.beam(
          m.silver,
          point(0, sign * (w - 0.47), 0.015),
          point(1, sign * (w - 0.47), 0.015),
          0.043,
          'box',
        );
        b.beam(
          m.amber,
          point(0, sign * (w - 0.59), 0.021),
          point(1, sign * (w - 0.59), 0.021),
          0.022,
          'box',
        );
      }
    }
    for (const side of [-1, 1]) {
      const p = point(0, w * side, -0.4),
        q = point(1, w * side, -0.4);
      b.beam(m.textured, p, q, 0.72, 'box');
      const n = Math.max(1, Math.round(len / 5.7));
      for (let i = 0; i < n; i++) {
        const t = i / n,
          t1 = (i + 1) / n,
          mid = (t + t1) * 0.5;
        if (!route.rail) continue;
        // Break the balustrades at every junction and at the entrance to each landing.
        const pp = point(mid, w * side);
        if (
          Math.hypot(pp[0], pp[2] + 55) < 11 ||
          Math.hypot(pp[0] + 46, pp[2] + 61) < 8 ||
          Math.hypot(pp[0] - 4, pp[2] - 229) < 13 ||
          Math.hypot(pp[0], pp[2] + 103) < 26
        )
          continue;
        const k = point(t, w * side),
          l = point(t1, w * side),
          rot = -Math.atan2(dz, dx);
        b.put('box', m.silver, k[0], k[1] + 0.58, k[2], 0.105, 1.23, 0.13, 0, rot);
        b.put('box', m.clear, pp[0], pp[1] + 0.56, pp[2], len / n - 0.12, 0.89, 0.082, 0, rot);
        b.beam(m.silver, point(t, w * side, 1.19), point(t1, w * side, 1.19), 0.087, 'box');
        b.beam(m.edge, point(t, w * side, 0.17), point(t1, w * side, 0.17), 0.06, 'box');
        world.collision.wall([k[0], k[2]], [l[0], l[2]], k[1] - 0.16, k[1] + 1.21, 0.08);
        if (i % 3 === 0 && k[1] > 0) {
          b.beam(
            m.textured,
            point(t, w * side, -0.5),
            point(t + 0.08, w * side * 0.73, -7),
            0.64,
            'box',
          );
          b.beam(
            m.silver,
            point(t, w * side, -0.7),
            point(Math.min(t + 0.13, 1), w * side, -5),
            0.29,
            'box',
          );
        }
      }
    }
  }
  group.add(top.mesh(m.deck));
  const vault = new Surface();
  for (const s of gallerySegments) {
    const entrance = s === gallerySegments[0] ? 0.55 : 0;
    const arch = (fraction, a) => {
      const t = entrance + fraction * (1 - entrance);
      return [
        s.a[0] + s.dx * t + s.nx * Math.cos(a) * 2.12,
        s.a[1] + (s.b[1] - s.a[1]) * t + Math.sin(a) * 3.25,
        s.a[2] + s.dz * t + s.nz * Math.cos(a) * 2.12,
      ];
    };
    const spans = Math.ceil(s.len / 4);
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 12,
        c = ((k + 1) * Math.PI) / 12;
      vault.quad(arch(0, a), arch(0, c), arch(1, c), arch(1, a), 1, s.len);
      for (let j = 0; j < spans; j++) b.beam(m.silver, arch(j / spans, a), arch(j / spans, c), 0.065);
    }
    for (const angle of [0, Math.PI]) {
      const p = arch(0, angle),
        q = arch(1, angle);
      world.collision.wall(
        [p[0], p[2]],
        [q[0], q[2]],
        Math.min(p[1], q[1]) - 0.3,
        Math.max(p[1], q[1]) + 2.4,
        0.09,
      );
    }
  }
  group.add(vault.mesh(m.clear));
  b.put('disc', m.textured, 4, 2.55, 229, 11, 3.7, 11);
  b.put('disc', m.silver, 4, 4.4, 229, 11, 0.2, 11);
  // The observatory is open above and below the southern tidal shelf.
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7;
    b.put('column', m.crystal, 4 + Math.cos(a) * 8, 7.3, 229 + Math.sin(a) * 8, 0.26, 5.6, 0.26);
  }
  b.put('ring', m.silver, 4, 10.1, 229, 8.1, 8.1, 8.1, Math.PI / 2);
  b.flush();
  return group;
}
