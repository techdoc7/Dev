import * as T from 'three';
import { bake, beam, box, mat, mesh } from './geometry.js';

function turned(parent, profile, material, x = 0, y = 0, z = 0) {
  return mesh(
    parent,
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      48,
    ),
    material,
    x,
    y,
    z,
  );
}

function oval(parent, material, x, y, z, rx, ry, rz) {
  const part = mesh(parent, new T.SphereGeometry(1, 28, 20), material, x, y, z);
  part.scale.set(rx, ry, rz);
  return part;
}

function rim(parent, radius, thickness, material, x = 0, y = 0, z = 0) {
  return mesh(parent, new T.TorusGeometry(radius, thickness, 10, 64), material, x, y, z);
}

export function wispHousing() {
  const shell = new T.Group();
  const brass = mat('#bb9251', { metalness: 0.77, roughness: 0.3, flatShading: false });
  const bronze = mat('#46625d', { metalness: 0.64, roughness: 0.43, flatShading: false });
  const opal = mat('#84d5c1', { metalness: 0.23, roughness: 0.18, emissive: '#236d5e', flatShading: false });
  oval(shell, opal, 0, 0, 0, 0.242, 0.341, 0.242);
  turned(
    shell,
    [
      [0.27, -0.089],
      [0.306, -0.084],
      [0.318, -0.067],
      [0.321, 0.063],
      [0.306, 0.083],
      [0.27, 0.088],
    ],
    bronze,
  );
  for (const y of [-0.074, 0.074]) rim(shell, 0.311, 0.014, brass, 0, y, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const sweep = new T.CatmullRomCurve3(
      [
        [-0.405, 0.035],
        [-0.29, 0.197],
        [-0.1, 0.3],
        [0.11, 0.295],
        [0.31, 0.177],
        [0.44, 0.028],
      ].map(([y, r]) => new T.Vector3(r * Math.cos(a + 0.5 * y), y, r * Math.sin(a + 0.5 * y))),
    );
    mesh(shell, new T.TubeGeometry(sweep, 28, 0.022, 10, false), brass);
    const bearing = turned(
      shell,
      [
        [0.068, -0.039],
        [0.084, -0.021],
        [0.081, 0.011],
        [0.065, 0.023],
      ],
      brass,
      0.319 * Math.cos(a),
      0,
      0.319 * Math.sin(a),
    );
    bearing.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(Math.cos(a), 0, Math.sin(a)));
    oval(shell, opal, 0.346 * Math.cos(a), 0, 0.346 * Math.sin(a), 0.047, 0.047, 0.047);
  }
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18;
    box(
      shell,
      0.01,
      i % 3 === 0 ? 0.055 : 0.027,
      0.014,
      brass,
      0.322 * Math.sin(a),
      0.017,
      0.322 * Math.cos(a),
    ).rotation.y = a;
  }
  turned(
    shell,
    [
      [0.021, 0.383],
      [0.076, 0.401],
      [0.076, 0.43],
      [0.039, 0.447],
      [0.031, 0.492],
    ],
    bronze,
  );
  oval(shell, opal, 0, 0.522, 0, 0.049, 0.069, 0.049);
  bake(shell);
  return shell;
}

export function surveyRelic(id, holder, brass, amber, paper, dark) {
  if (id === 'lens') {
    const glass = mat('#62aea4', { metalness: 0.58, roughness: 0.13, flatShading: false });
    oval(holder, glass, 0, 0, 0, 0.32, 0.32, 0.115);
    rim(holder, 0.33, 0.048, brass);
    for (const side of [-1, 1]) rim(holder, 0.316, 0.014, brass, 0, 0, side * 0.078);
    beam(holder, [0, -0.32, 0], [0, -0.59, 0], 0.055, dark, 0.044, 20);
    rim(holder, 0.07, 0.014, brass, 0, -0.62, 0);
  } else if (id === 'astrolabe') {
    oval(holder, dark, 0, 0, 0, 0.355, 0.355, 0.05);
    for (const r of [0.21, 0.31, 0.37]) rim(holder, r, 0.016, brass, 0, 0, 0.051);
    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI) / 18,
        r = i % 3 === 0 ? 0.265 : 0.29;
      beam(
        holder,
        [r * Math.cos(a), r * Math.sin(a), 0.058],
        [0.31 * Math.cos(a), 0.31 * Math.sin(a), 0.058],
        0.006,
        brass,
      );
    }
    beam(holder, [-0.26, -0.19, 0.072], [0.26, 0.19, 0.072], 0.019, brass, 0.009, 16);
    oval(holder, amber, 0, 0, 0.085, 0.047, 0.047, 0.026);
    rim(holder, 0.062, 0.013, brass, 0, 0.427, 0);
  } else if (id === 'seed') {
    const kernel = turned(
      holder,
      [
        [0.005, -0.39],
        [0.14, -0.24],
        [0.23, -0.03],
        [0.225, 0.12],
        [0.15, 0.24],
        [0.018, 0.36],
      ],
      amber,
    );
    kernel.scale.z = 0.82;
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      const vein = new T.CatmullRomCurve3(
        [
          [-0.37, 0.009],
          [-0.18, 0.19],
          [0.08, 0.239],
          [0.27, 0.114],
          [0.37, 0.01],
        ].map(([y, r]) => new T.Vector3(r * Math.cos(a + y), y, r * 0.83 * Math.sin(a + y))),
      );
      mesh(holder, new T.TubeGeometry(vein, 18, 0.013, 7, false), brass);
    }
  } else {
    box(holder, 0.55, 0.68, 0.023, paper, 0, 0, 0);
    for (const y of [-0.34, 0.34]) {
      const roll = mesh(holder, new T.CylinderGeometry(0.063, 0.063, 0.65, 24), paper, 0, y, 0.024);
      roll.rotation.z = Math.PI / 2;
    }
    const stars = [
      [-0.2, -0.17],
      [-0.11, 0.016],
      [0.014, -0.045],
      [0.075, 0.12],
      [0.2, 0.19],
    ];
    stars.forEach(([x, y], i) => {
      oval(holder, brass, x, y, 0.025, 0.021, 0.021, 0.012);
      if (i) beam(holder, [...stars[i - 1], 0.019], [x, y, 0.019], 0.006, dark);
    });
    rim(holder, 0.18, 0.006, brass, 0, 0, 0.02);
  }
  bake(holder);
}

export function archiveGlyph(index, brass, slate) {
  const glyph = new T.Group();
  const disc = mesh(glyph, new T.CylinderGeometry(0.417, 0.433, 0.113, 48), slate, 0, 0, -0.062);
  disc.rotation.x = Math.PI / 2;
  rim(glyph, 0.378, 0.018, brass, 0, 0, 0.006);
  if (index === 0) {
    const leaf = new T.Shape();
    leaf.moveTo(-0.17, -0.21);
    leaf.quadraticCurveTo(-0.23, 0.14, 0.2, 0.238);
    leaf.quadraticCurveTo(0.215, -0.13, -0.17, -0.21);
    mesh(
      glyph,
      new T.ExtrudeGeometry(leaf, {
        depth: 0.027,
        bevelEnabled: true,
        bevelSize: 0.007,
        bevelThickness: 0.007,
        bevelSegments: 2,
      }),
      brass,
    );
    beam(glyph, [-0.191, -0.237, 0.039], [0.146, 0.185, 0.039], 0.009, slate);
  } else if (index === 1) {
    for (const y of [-0.115, 0.04]) {
      const path = new T.CatmullRomCurve3(
        [
          [-0.25, 0.017],
          [-0.12, 0.095],
          [0.014, 0.02],
          [0.13, -0.054],
          [0.25, 0.009],
        ].map(([x, dy]) => new T.Vector3(x, y + dy, 0.025)),
      );
      mesh(glyph, new T.TubeGeometry(path, 28, 0.024, 8, false), brass);
    }
  } else {
    oval(glyph, brass, 0, 0, 0.027, 0.108, 0.108, 0.037);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      beam(
        glyph,
        [0.15 * Math.cos(a), 0.15 * Math.sin(a), 0.024],
        [0.25 * Math.cos(a), 0.25 * Math.sin(a), 0.024],
        0.013,
        brass,
        0.008,
      );
    }
  }
  bake(glyph);
  return glyph;
}

export function skiffHull(wood, plank, brass) {
  const craft = new T.Group(),
    positions = [],
    uv = [],
    indices = [];
  const timber = plank.clone();
  timber.side = T.DoubleSide;
  timber.flatShading = false;
  function hull(t, side, v) {
    const breadth = Math.sin(t * Math.PI) ** 0.79;
    return new T.Vector3(
      side * breadth * (0.175 + 0.81 * Math.sin(v * 1.53)),
      0.015 + 0.565 * v + 0.41 * (1 - breadth) ** 2,
      (t - 0.5) * 5.27,
    );
  }
  for (const side of [-1, 1]) {
    for (let strake = 0; strake < 5; strake++) {
      const start = positions.length / 3;
      for (let i = 0; i <= 32; i++) {
        const t = i / 32;
        for (const edge of [0, 1]) {
          const v = Math.max(0, (strake + edge - (edge === 0 ? 0.14 : 0)) / 5),
            vertex = hull(t, side, v);
          if (edge === 0) vertex.x += side * 0.019 * Math.sin(t * Math.PI);
          positions.push(vertex.x, vertex.y, vertex.z);
          uv.push(t * 1.6, 0.18 * edge + strake * 0.185);
        }
        if (i < 32) {
          const a = start + i * 2;
          indices.push(
            ...(side === 1 ? [a, a + 1, a + 2, a + 1, a + 3, a + 2] : [a, a + 2, a + 1, a + 1, a + 2, a + 3]),
          );
        }
      }
    }
    const gunwale = new T.CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => hull(i / 20, side, 1)));
    mesh(craft, new T.TubeGeometry(gunwale, 40, 0.044, 10, false), wood);
  }
  const skin = new T.BufferGeometry();
  skin.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  skin.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  skin.setIndex(indices);
  skin.computeVertexNormals();
  mesh(craft, skin, timber);
  // Seal the floor between the garboards; the lake must not show through
  // the gaps between the removable floorboards at the rowing seat.
  const floor = [],
    floorUV = [];
  for (let i = 0; i < 32; i++) {
    const a = hull(i / 32, -1, 0.16),
      b = hull(i / 32, 1, 0.16);
    const c = hull((i + 1) / 32, -1, 0.16),
      d = hull((i + 1) / 32, 1, 0.16);
    for (const pt of [a, b, c, c, b, d]) {
      floor.push(pt.x, pt.y, pt.z);
      floorUV.push(pt.x + 0.5, pt.z * 0.36);
    }
  }
  const bottom = new T.BufferGeometry();
  bottom.setAttribute('position', new T.Float32BufferAttribute(floor, 3));
  bottom.setAttribute('uv', new T.Float32BufferAttribute(floorUV, 2));
  bottom.computeVertexNormals();
  mesh(craft, bottom, timber);
  for (let i = 1; i < 9; i++) {
    const t = i / 9,
      ribs = [];
    for (const [side, v] of [
      [-1, 0.93],
      [-1, 0.52],
      [-1, 0.1],
      [-1, 0],
      [1, 0],
      [1, 0.1],
      [1, 0.52],
      [1, 0.93],
    ]) {
      const point = hull(t, side, v);
      point.x *= 0.965;
      point.y += 0.02;
      ribs.push(point);
    }
    mesh(craft, new T.TubeGeometry(new T.CatmullRomCurve3(ribs), 22, 0.034, 8, false), wood);
  }
  for (const x of [-0.16, 0, 0.16]) box(craft, 0.148, 0.065, 3.05, plank, x, 0.13, 0);
  for (const z of [-1.05, 0.08, 1.05]) box(craft, 1.55 * Math.cos(z * 0.43), 0.085, 0.29, plank, 0, 0.452, z);
  for (const side of [-1, 1]) rim(craft, 0.063, 0.014, brass, side * 0.96, 0.645, 0.19);
  bake(craft);
  return craft;
}

export function archiveSentinel(material, patina, brass) {
  const owl = new T.Group();
  turned(
    owl,
    [
      [0.57, -1.38],
      [0.57, -1.2],
      [0.45, -1.16],
      [0.42, -1.06],
      [0.32, -1.02],
      [0.28, -0.63],
    ],
    material,
  );
  oval(owl, material, 0, -0.2, 0, 0.47, 0.73, 0.4);
  oval(owl, material, 0, 0.46, 0.05, 0.48, 0.39, 0.38);
  for (let row = 0; row < 4; row++)
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.118 + (row % 2) * 0.028,
        y = 0.15 - row * 0.15;
      const z = 0.4 * Math.sqrt(Math.max(0.08, 1 - (x / 0.47) ** 2 - ((y + 0.2) / 0.73) ** 2));
      oval(owl, material, x, y, z - 0.018, 0.091, 0.114, 0.035).rotation.z = -x * 0.7;
    }
  for (const s of [-1, 1]) {
    oval(owl, patina, s * 0.375, -0.17, 0, 0.169, 0.53, 0.31).rotation.z = s * 0.18;
    for (let j = 0; j < 4; j++)
      oval(
        owl,
        material,
        s * (0.31 + j * 0.035),
        -0.45 + j * 0.08,
        0.21 - j * 0.075,
        0.066,
        0.33,
        0.08,
      ).rotation.z = -s * 0.16;
    const brow = oval(owl, material, s * 0.23, 0.71, 0.17, 0.29, 0.12, 0.18);
    brow.rotation.z = s * 0.51;
    rim(owl, 0.133, 0.035, patina, s * 0.206, 0.5, 0.366);
    oval(owl, brass, s * 0.206, 0.5, 0.367, 0.085, 0.088, 0.035);
    oval(owl, patina, s * 0.206, 0.5, 0.398, 0.041, 0.047, 0.018);
  }
  const beak = mesh(owl, new T.ConeGeometry(0.102, 0.24, 18), patina, 0, 0.344, 0.394);
  beak.rotation.x = Math.PI - 0.28;
  bake(owl);
  return owl;
}

export function flutedColumn(height) {
  const rings = [
    [0.82, 0],
    [0.84, 0.08],
    [0.81, 0.15],
    [0.72, 0.19],
    [0.72, 0.26],
    [0.77, 0.32],
    [0.71, 0.39],
    [0.65, 0.44],
    [0.625, height * 0.53],
    [0.56, height - 0.32],
    [0.6, height - 0.27],
    [0.66, height - 0.22],
    [0.66, height - 0.17],
    [0.76, height - 0.1],
    [0.79, height],
  ];
  const geometry = new T.LatheGeometry(
    rings.map(([r, h]) => new T.Vector2(r, h)),
    96,
  );
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i);
    const flute = 0.5 + 0.5 * Math.cos(16 * Math.atan2(x, z));
    const scale = y >= 0.44 && y <= height - 0.32 ? 1 - 0.104 * flute * flute : 1;
    points.setXYZ(i, x * scale, y, z * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function cottageJoinery(group, x, y, z, w, h, d, wood, plank, glass, plaster, stone) {
  const front = z + d / 2;
  const rise = w * 0.25 * Math.tan(0.47) + 0.77;
  // The truss closes the triangular opening beneath each roof; the timber
  // members and the recessed glazing stand proud of the limewash.
  const gable = new T.Shape();
  gable.moveTo(-w / 2, 0);
  gable.lineTo(w / 2, 0);
  gable.lineTo(0, rise);
  gable.closePath();
  for (const side of [-1, 1]) {
    const end = z + (side * d) / 2;
    mesh(
      group,
      new T.ExtrudeGeometry(gable, { depth: 0.14, bevelEnabled: false }),
      plaster,
      x,
      y + h,
      end - 0.07,
    );
    beam(group, [x, y + h, end + side * 0.14], [x, y + h + rise, end + side * 0.14], 0.075, wood, 0.075, 8);
    for (const sx of [-1, 1]) {
      beam(
        group,
        [x + sx * w * 0.5, y + h, end + side * 0.14],
        [x, y + h + rise, end + side * 0.14],
        0.1,
        wood,
        0.1,
        8,
      );
      beam(
        group,
        [x + sx * w * 0.27, y + h, end + side * 0.13],
        [x, y + h + rise * 0.77, end + side * 0.13],
        0.057,
        plank,
      );
    }
  }
  for (const side of [-1, 1]) {
    const cx = x + side * (w * 0.25 + 0.37);
    box(group, 1.04, 1.17, 0.07, glass, cx, y + 1.95, front + 0.16);
    for (const dx of [-0.53, 0, 0.53])
      box(group, dx === 0 ? 0.042 : 0.1, 1.29, 0.105, wood, cx + dx, y + 1.95, front + 0.235);
    for (const dy of [-0.62, 0, 0.62])
      box(group, 1.15, dy === 0 ? 0.044 : 0.11, 0.105, wood, cx, y + 1.95 + dy, front + 0.237);
    box(group, 1.38, 0.13, 0.37, plank, cx, y + 1.28, front + 0.22);
    box(group, 0.13, 2.94, 0.18, wood, x + side, y + 1.47, front + 0.2);
  }
  box(group, 2.18, 0.2, 0.23, plank, x, y + 2.94, front + 0.21);
  for (let i = 0; i < 5; i++)
    box(group, 0.97, 0.065, 1.04, stone, x + w * 0.27, y + h + 0.53 + i * 0.49, z - 1);
  box(group, 1.16, 0.16, 1.22, stone, x + w * 0.27, y + h + 2.86, z - 1);
}
