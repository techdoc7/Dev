import * as T from 'three';
import { Batch, Surface, random, TAU } from '../core/geometry.js';
import { bedHeight, groundHeight, pathClearance } from './geography.js';
import { contactShadows, lightShafts } from './OpticalDetails.js';

function crystalCluster(b, m, x, y, z, h, rng, count = 7) {
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU,
      d = i ? rng() * h * 0.39 : 0,
      ht = h * (i ? 0.23 + rng() * 0.56 : 1),
      width = ht * (0.1 + rng() * 0.1);
    const xx = x + Math.cos(a) * d,
      zz = z + Math.sin(a) * d,
      rx = (rng() - 0.5) * 0.49,
      rz = (rng() - 0.5) * 0.52;
    const mat = rng() > 0.17 ? m.quartz : m.iridescent;
    b.put('shard', mat, xx, y, zz, width * 0.81, ht * 0.88, width * 0.72, rx, a, rz);
    b.put('shard', m.clear, xx, y, zz, width, ht, width * 0.9, rx, a, rz);
  }
}
function tree(b, m, x, y, z, h, rng) {
  const bend = (rng() - 0.5) * h * 0.16,
    top = [x + bend, y + h * 0.64, z];
  b.beam(m.textured, [x, y, z], top, h * 0.043);
  b.beam(m.clear, [x, y, z], top, h * 0.068);
  const limbs = 6 + Math.floor(rng() * 3),
    base = rng() * TAU;
  for (let j = 0; j < limbs; j++) {
    const a = base + j * 2.399 + rng() * 0.35,
      wide = h * (0.21 + rng() * 0.17),
      t = 0.37 + rng() * 0.22;
    const fork = [
      x + bend * 0.72 + Math.cos(a) * wide * 0.52,
      y + h * (0.62 + rng() * 0.16),
      z + Math.sin(a) * wide * 0.52,
    ];
    b.beam(m.crystal, [x + bend * t, y + h * t, z], fork, h * 0.024);
    for (let k = 0; k < 3; k++) {
      const ang = a + (k - 1) * 0.81,
        tip = [
          fork[0] + Math.cos(ang) * wide * 0.71,
          fork[1] + h * (0.12 + rng() * 0.2),
          fork[2] + Math.sin(ang) * wide * 0.71,
        ];
      b.beam(m.silver, fork, tip, h * 0.009);
      for (let l = 0; l < 3; l++) {
        const f = 0.45 + l * 0.29;
        b.put(
          'leaf',
          l === 1 ? m.iridescent : m.leaf,
          fork[0] + (tip[0] - fork[0]) * f,
          fork[1] + (tip[1] - fork[1]) * f,
          fork[2] + (tip[2] - fork[2]) * f,
          h * 0.062,
          h * (0.09 + rng() * 0.041),
          h * 0.038,
          rng() * 0.7,
          ang,
          rng() * 0.8 - 0.4,
        );
      }
    }
  }
}
export function buildGardens(world) {
  const g = new T.Group(),
    b = new Batch(g),
    m = world.materials,
    r = random(42);
  for (const [x, z, h] of [
    [-24, 66, 16],
    [30, 52, 14],
    [-38, 3, 20],
    [50, 8, 15],
    [-69, 32, 10],
    [17, -8, 4.4],
    [-12, -31, 4],
    [-32, 81, 7],
    [70, -16, 7],
    [-97, 19, 15],
  ])
    crystalCluster(b, m, x, -0.8, z, h, r, 9);
  for (const [x, z, radius] of [
    [-34, 24, 10],
    [36, 10, 10],
    [-58, -4, 13],
    [69, -2, 12],
    [-100, -46, 12],
    [-25, -91, 9],
    [36, -114, 10],
    [103, -52, 13],
  ]) {
    b.put('disc', m.textured, x, 0.65, z, radius, 2.3, radius * 0.72);
    b.put('disc', m.frosted, x, 1.77, z, radius, 0.22, radius * 0.72);
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4,
        dist = r() * 0.76 * radius;
      tree(b, m, x + Math.cos(a) * dist, 1.86, z + Math.sin(a) * dist * 0.7, 4 + r() * 6, r);
    }
  }
  b.flush();
  return g;
}
export function buildForest(world) {
  const g = new T.Group(),
    b = new Batch(g),
    m = world.materials,
    r = random(790),
    shadows = [];
  for (let i = 0; i < 168; i++) {
    const a = r() * TAU,
      rad = Math.sqrt(r()) * 106,
      x = -224 + Math.cos(a) * rad,
      z = -176 + Math.sin(a) * rad * 0.88,
      h = 6 + r() * 10;
    if (pathClearance(x, z) < 1.25 || (Math.abs(x + 214) < 7 && Math.abs(z + 157) < 9)) continue;
    const y = bedHeight(x, z);
    if (y < 1.6) continue;
    tree(b, m, x, y, z, h, r);
    world.collision.circle(x, z, h * 0.054, y, y + h * 0.66);
    shadows.push([x, y, z, h * 0.32, h * 0.26]);
    if (i % 3 === 0) crystalCluster(b, m, x + 2, y, z + 1, 1.1 + r() * 2.8, r, 4);
    for (let k = 0; k < 7; k++) {
      const xx = x + (r() - 0.5) * 6,
        zz = z + (r() - 0.5) * 6;
      b.put(
        'leaf',
        m.leaf,
        xx,
        bedHeight(xx, zz) + 0.3,
        zz,
        0.13,
        0.48 + r() * 0.36,
        0.12,
        0.2,
        r() * TAU,
        0.22,
      );
    }
    if (i % 4 === 0) {
      b.put('rod', m.crystal, x + 1.7, y + 0.33, z + 1, 0.1, 0.7, 0.1);
      b.put('sphere', m.violet, x + 1.7, y + 0.68, z + 1, 0.49, 0.19, 0.49);
    }
  }
  g.add(
    contactShadows(shadows),
    lightShafts(world, [
      [-209, 14, -157, 2.3, 17],
      [-196, 13, -178, 1.6, 14],
      [-224, 15, -166, 2.7, 19],
    ]),
  );
  b.flush();
  return g;
}
export function buildDistantGrove(world) {
  const g = new T.Group(),
    b = new Batch(g),
    m = world.materials,
    r = random(790);
  for (let i = 0; i < 126; i++) {
    const a = r() * TAU,
      rad = Math.sqrt(r()) * 102,
      x = -224 + Math.cos(a) * rad,
      z = -176 + Math.sin(a) * rad * 0.88,
      y = bedHeight(x, z),
      h = 6 + r() * 9;
    if (y < 1.7) continue;
    b.put('rod', m.textured, x, y + h * 0.37, z, h * 0.045, h * 0.74, h * 0.045);
    for (let k = 0; k < 5; k++)
      b.put(
        'pebble',
        m.frosted,
        x + Math.cos(k * 2.4) * h * 0.2,
        y + h * (0.71 + r() * 0.17),
        z + Math.sin(k * 2.4) * h * 0.2,
        h * 0.16,
        h * 0.19,
        h * 0.13,
        0,
        r() * TAU,
      );
  }
  b.flush();
  return g;
}
export function buildMountains(world) {
  const g = new T.Group(),
    b = new Batch(g),
    m = world.materials,
    r = random(4163);
  for (let i = 0; i < 67; i++) {
    const x = -115 + (r() - 0.5) * 205,
      z = -408 + (r() - 0.5) * 108;
    if (Math.abs(x + 117) < 13 || (Math.abs(x + 148) < 11 && z > -360)) continue;
    crystalCluster(b, m, x, bedHeight(x, z) - 1, z, 5 + r() * 15, r, 4);
  }
  const y = groundHeight(-117, -390);
  b.put('disc', m.frosted, -117, y - 0.33, -390, 6, 0.65, 6);
  b.put('ring', m.silver, -117, y + 3.2, -394, 3, 3, 3, 0, -0.3, 0.15);
  b.flush();
  return g;
}
export function buildPalace(world) {
  const g = new T.Group(),
    b = new Batch(g),
    m = world.materials,
    c = world.collision,
    r = random(668),
    x = 176,
    z = -237,
    y = 10.4;
  b.put('box', m.textured, x, y - 1.9, z, 45, 3.8, 55);
  b.put('box', m.silver, x, y - 0.12, z, 45, 0.24, 55);
  for (let i = 0; i < 17; i++) {
    const yy = 6.6 + i * 0.235;
    b.put('box', m.frosted, x, yy - 0.18, -192 - i * 1.2, 28, 0.36, 1.24);
    b.put('box', m.silver, x, yy + 0.01, -191.52 - i * 1.2, 28, 0.025, 0.11);
  }
  function column(xx, zz, h, rad) {
    b.put('column', m.crystal, xx, y + h / 2, zz, rad * 0.7, h, rad * 0.7);
    b.put('column', m.clear, xx, y + h / 2, zz, rad, h, rad);
    for (const ht of [0.24, 0.88, h - 0.85, h - 0.2])
      b.put('column', m.silver, xx, y + ht, zz, rad * 1.28, 0.28, rad * 1.28);
    c.circle(xx, zz, rad, y, y + h);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) column(x + side * 20, z - 23 + i * 7.7, 18, 1.1);
    b.put('box', m.silver, x + side * 20, y + 18, z, 2.7, 0.7, 50);
    for (let i = 0; i < 6; i++) {
      const zz = z - 19.15 + i * 7.7;
      b.put('box', m.clear, x + side * 20, y + 7.7, zz, 0.25, 15.4, 6.2);
      c.wall([x + side * 20, zz - 3.1], [x + side * 20, zz + 3.1], y, y + 15.4, 0.15);
    }
    for (const zz of [z - 13, z + 13]) {
      b.put('box', m.clear, x + side * 14.5, y + 4.2, zz, 9.4, 8.4, 0.2);
      c.wall([x + side * 10, zz], [x + side * 19, zz], y, y + 8.4, 0.13);
    }
  }
  function dome(cx, cz, cy, rad, rise) {
    const shell = new T.Mesh(new T.SphereGeometry(1, 36, 15, 0, TAU, 0, Math.PI / 2), m.clear);
    shell.position.set(cx, cy, cz);
    shell.scale.set(rad, rise, rad);
    g.add(shell);
    for (let i = 0; i < 18; i++) {
      const a = (i * TAU) / 18;
      for (let k = 0; k < 10; k++) {
        const v = (t) => [
          cx + Math.cos(a) * Math.cos(t) * rad,
          cy + Math.sin(t) * rise,
          cz + Math.sin(a) * Math.cos(t) * rad,
        ];
        b.beam(m.silver, v((k * Math.PI) / 20), v(((k + 1) * Math.PI) / 20), 0.1);
      }
    }
    for (const t of [0, 0.34, 0.69, 1.06])
      b.put(
        'ring',
        m.silver,
        cx,
        cy + Math.sin(t) * rise,
        cz,
        rad * Math.cos(t),
        rad * Math.cos(t),
        rad * Math.cos(t),
        Math.PI / 2,
      );
    b.put('shard', m.amber, cx, cy + rise - 0.2, cz, 0.75, 4, 0.75);
  }
  dome(x, z, y + 18.4, 19, 17);
  for (const xx of [-1, 1])
    for (const zz of [-1, 1]) {
      const cx = x + xx * 19,
        cz = z + zz * 22;
      dome(cx, cz, y + 18.7, 4.5, 5.2);
    }
  for (const xx of [-13, -6.8, 6.8, 13]) column(x + xx, z + 24, 15, 1.05);
  b.put('box', m.silver, x, y + 15.3, z + 24, 31, 0.7, 3.2);
  b.put('ring', m.amber, x, y + 14, z, 4, 4, 4, Math.PI / 2);
  for (let k = 0; k < 30; k++) {
    const a = (k * TAU) / 30,
      rr = 1 + r() * 2.9,
      top = [x + Math.cos(a) * rr, y + 15, z + Math.sin(a) * rr],
      bot = [top[0], y + 7 + r() * 4, top[2]];
    b.beam(m.silver, top, bot, 0.035);
    b.put('leaf', m.lens, ...bot, 0.27, 1.3, 0.27);
  }
  const light = new T.PointLight('#ffe2a4', 160, 28, 2);
  light.position.set(x, y + 10, z);
  g.add(
    light,
    lightShafts(world, [
      [x, y + 10, z, 4.5, 20],
      [x - 12, y + 8, z + 11, 2.1, 16],
    ]),
  );
  b.flush();
  return g;
}
export function buildCaves(world) {
  const g = new T.Group(),
    m = world.materials,
    b = new Batch(g),
    shell = new Surface(),
    r = random(7771);
  const ring = (j, k) => {
    const a = (k * Math.PI) / 12,
      rad = 13 + 2 * Math.sin(j * 0.7) + 1.3 * Math.cos(j * 1.3 + a * 3);
    return [-291 + Math.cos(a) * rad, 5.6 + Math.sin(a) * (13 + Math.sin(j) * 2), -316 - j * 4.5];
  };
  for (let j = 0; j < 16; j++)
    for (let k = 0; k < 12; k++) {
      const a = ring(j, k),
        d = ring(j + 1, k);
      shell.quad(a, ring(j, k + 1), ring(j + 1, k + 1), d, 2, 4, [
        0.13 + r() * 0.21,
        0.18 + r() * 0.16,
        0.33 + r() * 0.25,
      ]);
      if (k === 0 || k === 11) {
        const v = ring(j, k === 0 ? 0 : 12),
          w = ring(j + 1, k === 0 ? 0 : 12);
        world.collision.wall([v[0], v[2]], [w[0], w[2]], 4, 22, 0.4);
      }
      if (k > 2 && k < 10 && r() > 0.76)
        b.put('shard', m.violet, a[0], a[1], a[2], 0.4 + r() * 0.55, 1 + r() * 3, 0.6, Math.PI, r() * 3);
    }
  g.add(shell.mesh(m.terrain));
  for (let i = 0; i < 30; i++) {
    const x = -291 + (i % 2 ? 1 : -1) * (8 + r() * 2),
      z = -319 - r() * 68;
    crystalCluster(b, m, x, bedHeight(x, z), z, 2 + r() * 5, r, 4);
  }
  for (let i = 0; i < 3; i++) {
    const l = new T.PointLight(i % 2 ? '#c2a6ff' : '#86dfe4', 90, 24);
    l.position.set(-291, 12, -328 - i * 21);
    g.add(l);
    b.put('disc', m.crystal, -296, 6.28, -330 - i * 21, 2.8, 0.11, 4);
  }
  b.flush();
  return g;
}
export function buildReef(world) {
  const g = new T.Group(),
    m = world.materials,
    b = new Batch(g),
    r = random(128);
  for (let i = 0; i < 63; i++) {
    const x = (r() - 0.5) * 157,
      z = 143 + r() * 169;
    crystalCluster(b, m, x, bedHeight(x, z), z, 2 + r() * 6, r, 5);
  }
  for (let j = 0; j < 10; j++) {
    const z = 213 + j * 2.3;
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 9;
      b.put(
        'pebble',
        k % 3 === 0 ? m.clear : m.crystal,
        34 + Math.cos(a) * 4,
        bedHeight(34, z) + Math.sin(a) * 4.6,
        z,
        1.3,
        1.5,
        1.65,
        0,
        a,
        0.2,
      );
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = (r() - 0.5) * 80,
      z = 170 + r() * 101,
      y = bedHeight(x, z);
    for (let j = 0; j < 5; j++) {
      const a = r() * TAU,
        f = [x + Math.cos(a) * 0.8, y + 1.3, z + Math.sin(a) * 0.8];
      b.beam(m.violet, [x, y, z], f, 0.17);
      for (const k of [-1, 1])
        b.beam(m.iridescent, f, [f[0] + k * 0.48, f[1] + 0.65, f[2] + 0.38], 0.09);
    }
  }
  b.flush();
  return g;
}
