import * as T from 'three';
import { Batch, Surface, Lines, TAU, random } from '../core/geometry.js';
import { pathClearance } from './geography.js';

export function buildCity(world) {
  const { materials: m, collision } = world,
    group = new T.Group(),
    batch = new Batch(group),
    walls = new Surface(),
    veils = new Surface(),
    lines = new Lines(),
    rng = random(1904);
  group.name = 'Glass City · Meridian archipelago';
  function tower(x, z, w, d, h, style, angle = 0, secondary = false) {
    const y = 5.3,
      sides = style === 2 ? 14 : 8,
      twist = style === 2 ? 0.85 : style === 3 ? -0.22 : 0.014,
      lean = style === 1 ? w * 0.97 : 0;
    const shape = Array.from({ length: sides }, (_, i) => {
      const a = (i * TAU) / sides + Math.PI / 8;
      if (style === 0 || style === 3 || style === 4)
        return [
          [1, 0.58],
          [0.62, 1],
          [-0.62, 1],
          [-1, 0.58],
          [-1, -0.55],
          [-0.63, -1],
          [0.59, -1],
          [1, -0.55],
        ][i];
      return [Math.cos(a), Math.sin(a)];
    });
    const sections =
      style === 4
        ? [
            [0, 1.12],
            [0.13, 1.12],
            [0.134, 0.96],
            [0.48, 0.96],
            [0.484, 0.74],
            [0.77, 0.74],
            [0.774, 0.54],
            [0.92, 0.54],
            [0.924, 0.32],
            [1, 0.32],
          ]
        : style === 3
          ? [
              [0, 1.17],
              [0.12, 1],
              [0.52, 0.91],
              [0.68, 0.72],
              [0.79, 0.66],
              [1, 0.018],
            ]
          : style === 2
            ? [
                [0, 0.88],
                [0.12, 1],
                [0.33, 1.03],
                [0.55, 0.89],
                [0.77, 0.98],
                [0.91, 0.9],
                [1, 0.82],
              ]
            : style === 1
              ? [
                  [0, 1.12],
                  [0.14, 1],
                  [0.48, 0.89],
                  [0.67, 0.91],
                  [1, 0.1],
                ]
              : [
                  [0, 1.14],
                  [0.12, 1],
                  [0.57, 0.99],
                  [1, 0.92],
                ];
    const rings = sections.map(([t, s], j) =>
      shape.map(([a, b]) => {
        const r = angle + t * twist,
          dx = a * w * s,
          dz = b * d * s;
        let ht = t * h;
        if (style === 0 && j === sections.length - 1) ht -= h * (a + 1) * 0.169;
        if (style === 2 && j === sections.length - 1) ht -= h * (b + 1) * 0.05;
        const offset = style === 3 && j === sections.length - 1 ? w * 0.53 : 0;
        return [
          x + Math.cos(r) * dx - Math.sin(r) * dz + t * t * lean + offset,
          y + ht,
          z + Math.sin(r) * dx + Math.cos(r) * dz,
        ];
      }),
    );
    const wall = secondary ? veils : walls,
      tint = [0.75 + rng() * 0.22, 0.91 + rng() * 0.15, 0.94 + rng() * 0.15];
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < sides; i++) {
        const n = (i + 1) % sides,
          a = rings[j][i],
          b = rings[j][n],
          c = rings[j + 1][n],
          e = rings[j + 1][i];
        const cap = j === rings.length - 2 && (style === 3 || style === 1);
        const width = Math.hypot(a[0] - b[0], a[2] - b[2]);
        wall.quad(
          a,
          b,
          c,
          e,
          width,
          (sections[j + 1][0] - sections[j][0]) * h,
          cap ? [0.89, 1.04, 2] : tint,
          sections[j][0] * h,
        );
        lines.add(a, e, [0.72, 0.89, 0.88]);
        if (j === rings.length - 2 || j === 0) lines.add(e, c, [0.69, 0.77, 0.74]);
        if (h > 59 && i % 2 === 0) batch.beam(m.silver, a, e, style === 3 ? 0.16 : 0.096);
        if (style === 3 && i % 2 === 0 && j > 0) {
          lines.add(a, c, [0.52, 0.7, 0.7]);
        }
      }
    for (let i = 1; i < sides - 1; i++) wall.tri(rings.at(-1)[0], rings.at(-1)[i], rings.at(-1)[i + 1]);
    if (secondary) {
      batch.put('column', m.textured, x, y + h * 0.38, z, w * 0.34, h * 0.76, d * 0.34);
      for (let k = 3; k < h * 0.69; k += 3.8) {
        const t = k / h;
        batch.put(
          'box',
          m.silver,
          x + t * t * lean,
          y + k,
          z,
          w * 0.93 * (1 - t * 0.35),
          0.16,
          d * 0.94 * (1 - t * 0.3),
          0,
          -angle - t * twist,
        );
      }
    }
    // Stepped podiums establish a street scale below the much larger tower faces.
    if (!secondary && h > 31) {
      const bh = 3.5 + h * 0.06;
      for (let j = 0; j < 3; j++) {
        const f = 1.48 - j * 0.13,
          lo = 5.39 + (j * bh) / 3,
          hi = lo + bh / 3 - 0.16;
        for (let i = 0; i < 8; i++) {
          const a = angle + (i * TAU) / 8,
            b = angle + ((i + 1) * TAU) / 8,
            p = [x + Math.cos(a) * w * f, lo, z + Math.sin(a) * d * f],
            q = [x + Math.cos(b) * w * f, lo, z + Math.sin(b) * d * f];
          walls.quad(
            p,
            q,
            [q[0], hi, q[2]],
            [p[0], hi, p[2]],
            Math.hypot(q[0] - p[0], q[2] - p[2]),
            hi - lo,
            [0.63, 0.89, 0.89],
          );
        }
        batch.put('column', m.dark, x, hi + 0.08, z, w * f, 0.16, d * f, 0, -angle);
      }
      collision.circle(x, z, Math.min(w, d) * 1.4, 5.25, 5.39 + bh);
    }
    collision.polygon(
      rings[0].map((p) => [p[0], p[2]]),
      -7,
      y + h,
    );
    collision.floors.push({ x, z, rx: w * 1.72, rz: d * 1.72, y: 5.39 });
    batch.put('disc', m.textured, x, 1.9, z, w * 1.68, 6.9, d * 1.68);
    batch.put('disc', m.silver, x, 5.27, z, w * 1.72, 0.24, d * 1.72);
    for (let k = 0; k < 3; k++)
      batch.put(
        'disc',
        m.dark,
        x,
        -0.26 + k * 0.43,
        z,
        w * (1.79 - k * 0.035),
        0.2,
        d * (1.79 - k * 0.035),
      );
  }
  // A compound spire: six independently cut buttresses converge on its slender central needle.
  tower(0, -144, 12.9, 10.9, 123, 3, 0.04);
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    tower(Math.cos(a) * 8.2, -144 + Math.sin(a) * 8.2, 4.4, 4, 68 + (i % 3) * 10.2, 3, -a, true);
  }
  const signature = [
    [-51, -23, 7.8, 6.4, 61, 1],
    [-75, -51, 8.2, 6.4, 53, 2],
    [-31, -78, 6, 5.8, 54, 3],
    [-105, -12, 7, 7, 36, 0],
    [47, -43, 8.6, 6.9, 65, 0],
    [70, -63, 6.4, 7.3, 79, 1],
    [33, -98, 5.7, 5, 52, 2],
    [91, -25, 8.4, 5.7, 43, 3],
    [-66, -111, 5.6, 7, 86, 3],
    [98, -106, 8, 7.6, 63, 2],
    [-108, -99, 8, 6, 44, 1],
    [-115, -136, 6, 6, 64, 0],
  ];
  signature[3][5] = 4;
  signature[6][5] = 4;
  signature[11][5] = 4;
  for (const t of signature) {
    while (pathClearance(t[0], t[1]) < Math.max(t[2], t[3]) * 1.73) t[0] += Math.sign(t[0]) * 1.5;
  }
  const placed = signature.map((t) => [t[0], t[1]]);
  signature.forEach((t, i) => tower(...t, rng() * 0.6, i === 0 || i === 7));
  for (let i = 0; i < 150; i++) {
    const x = (rng() - 0.5) * 255,
      z = -69 - rng() * 134;
    if (
      Math.abs(x) < 17 ||
      placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 14) ||
      (x > 60 && z < -150)
    )
      continue;
    const w = 3.2 + rng() * 4.3;
    if (pathClearance(x, z) < w * 1.97) continue;
    placed.push([x, z]);
    tower(x, z, w, w * (0.68 + rng() * 0.49), 16 + rng() * 47, Math.floor(rng() * 5), rng() * 1.4);
  }
  // Elevated, glazed galleries between the waterfront towers.
  function skybridge(a, b, y) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = Math.hypot(dx, dz),
      cx = (a[0] + b[0]) / 2,
      cz = (a[1] + b[1]) / 2,
      ry = -Math.atan2(dz, dx);
    batch.put('box', m.textured, cx, y, cz, l, 0.44, 3.1, 0, ry);
    batch.put('box', m.clear, cx, y + 1.55, cz, l, 3, 2.8, 0, ry);
    batch.put('box', m.silver, cx, y + 3, cz, l, 0.16, 3, 0, ry);
    for (let i = 1; i < l / 3; i++) {
      const t = (i * 3) / l;
      batch.put('box', m.silver, a[0] + dx * t, y + 1.5, a[1] + dz * t, 0.13, 3, 3, 0, ry);
    }
  }
  skybridge(signature[0], signature[1], 22);
  skybridge(signature[4], signature[5], 27);
  skybridge(signature[8], signature[2], 31);
  skybridge(signature[6], signature[4], 16);
  skybridge([-33, -83], [34, -94], 18.4);
  for (const side of [-1, 1])
    for (let i = 0; i < 26; i++) {
      const arch = (t) => [-33 + 67 * t, 8.3 + 17.4 * Math.sin(Math.PI * t), -83 - 11 * t + side * 2.1];
      batch.beam(m.silver, arch(i / 26), arch((i + 1) / 26), 0.39, 'box');
      if (i % 2 === 1) {
        const p = arch(i / 26);
        batch.beam(m.crystal, p, [p[0], 18.45, p[2]], 0.1);
      }
    }
  group.add(walls.mesh(m.facade), veils.mesh(m.veil), lines.mesh(0.38));
  batch.put('disc', m.textured, 0, 2.4, -103, 26, 6.9, 26);
  batch.put('disc', m.silver, 0, 5.89, -103, 26, 0.24, 26);
  // Fountain droplets trace a circular cascade around a floating armillary, leaving the axis open.
  for (const x of [-13, 13]) {
    batch.put('disc', m.frosted, x, 6.35, -102, 4.2, 0.7, 4.2);
    batch.put('ring', m.silver, x, 6.8, -102, 3.5, 3.5, 3.5, Math.PI / 2);
    batch.put('shard', m.iridescent, x, 7, -102, 0.8, 5, 0.7, 0, 0.4, -0.13);
    for (let k = 0; k < 7; k++) {
      const a = (k * TAU) / 7;
      for (let s = 1; s < 9; s++) {
        const t = s / 9;
        batch.put(
          'pebble',
          m.clear,
          x + Math.cos(a) * 2.9 * t,
          7 + Math.sin(Math.PI * t) * 2.2,
          -102 + Math.sin(a) * 2.9 * t,
          0.055,
          0.2,
          0.055,
        );
      }
    }
  }
  batch.flush();
  return group;
}
