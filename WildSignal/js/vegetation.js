import * as T from 'three';
import { reflectedConifer } from './conifers.js';
import { alderCrown, alderTrunk, distanceInstances } from './nature.js';
import { surfaceTexture } from './relief.js';
import { height, noise, rng, pathDistance, sites } from './land.js';
import { coloredGeometry, mat, REFLECTION_LAYER } from './geometry.js';

function sedgeTuft() {
  const random = rng(872),
    points = [],
    colors = [];
  const base = new T.Color('#5d6840'),
    tip = new T.Color('#c5b975');
  for (let i = 0; i < 13; i++) {
    const angle = random() * Math.PI * 2,
      dx = Math.cos(angle),
      dz = Math.sin(angle);
    const x = dx * random() * 0.22,
      z = dz * random() * 0.22,
      h = 0.58 + random() * 0.85;
    const width = 0.025 + random() * 0.024,
      lean = 0.15 + random() * 0.32;
    const a = [x - dz * width, 0, z + dx * width],
      b = [x + dz * width, 0, z - dx * width];
    const c = [a[0] + dx * lean * 0.27, h * 0.7, a[2] + dz * lean * 0.27];
    const d = [b[0] + dx * lean * 0.27, h * 0.7, b[2] + dz * lean * 0.27];
    points.push(...a, ...c, ...b, ...b, ...c, ...d, ...c, ...d, x + dx * lean, h, z + dz * lean);
    for (const tint of [base, tip, base, base, tip, tip, tip, tip, tip]) colors.push(tint.r, tint.g, tint.b);
  }
  return coloredGeometry(points, colors);
}

function groupInstances(scene, geo, material, records, shadow = true) {
  if (!records.length) return;
  const m = new T.InstancedMesh(geo, material, records.length),
    obj = new T.Object3D();
  records.forEach(([x, y, z, sx, sy, sz, a, tint], i) => {
    obj.position.set(x, y, z);
    obj.scale.set(sx, sy, sz);
    obj.rotation.y = a;
    obj.updateMatrix();
    m.setMatrixAt(i, obj.matrix);
    if (tint) m.setColorAt(i, tint);
  });
  m.computeBoundingSphere();
  m.castShadow = shadow;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
export function vegetation(scene, obstacles, nature) {
  const r = rng(23951),
    trees = [],
    rocks = [],
    blades = [],
    petals = [],
    mushrooms = [];
  const wind = {
    value: 0,
  };
  const foliage = mat('white', {
    vertexColors: true,
    side: T.DoubleSide,
  });
  foliage.onBeforeCompile = (s) => {
    s.uniforms.windTime = wind;
    s.vertexShader = 'uniform float windTime;\n' + s.vertexShader;
    s.vertexShader = s.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.x+=sin(windTime*.7+instanceMatrix[3].x*.4)*.006*position.y*position.y;',
    );
  };

  function tree(x, z, h, a) {
    const col = new T.Color().setRGB(0.72 + r() * 0.35, 0.78 + r() * 0.23, 0.76 + r() * 0.26);
    trees.push([x, height(x, z) - 0.18, z, h * (0.8 + r() * 0.35), h, h, a, col]);
    obstacles.add(x, z, 0.035 * h);
  }
  for (let i = 0; i < 6300; i++) {
    const x = r() * 340 - 170,
      z = r() * 325 - 180,
      y = height(x, z);
    if (
      y < 1.6 ||
      y > 39 + noise(x * 0.06, z * 0.08) * 12 ||
      pathDistance(x, z) < 2.9 ||
      noise(x * 0.037, z * 0.037) < 0.23
    )
      continue;
    if (
      sites.some((s) => Math.hypot(x - s.x, z - s.z) < (s.id === 'village' ? 27 : s.id === 'falls' ? 16 : 9))
    )
      continue;
    if (z > 51 && z < 112 && x > -36 && x < 43) continue;
    if (x > 8 && x < 65 && z > -12 && z < 33) continue;
    tree(x, z, (5 + r() ** 1.7 * 11) * (z < -105 ? 0.86 : 1), r() * 6.3);
  }
  // Trees frame the overlook, leaving a clear sightline across the lake.
  for (const [x, z, h] of [
    [-28, 74, 19],
    [-22, 77, 16],
    [-32, 81, 21],
    [43, 67, 18],
    [31, 77, 36],
    [36, 67, 22],
    [45, 63, 20],
    [-14, 81, 24],
    [53, 57, 17],
    [-16, 61, 11],
    [54, 39, 14],
    [38, 31, 9],
    [27, 1, 8],
  ])
    tree(x, z, h, r() * 6);
  const distant = reflectedConifer();
  for (const name of ['Fern', 'Grass', 'Daisy']) nature[name].material.onBeforeCompile = foliage.onBeforeCompile;
  for (const fir of [nature.Fir, nature.Forest_fir]) {
    fir.material.alphaToCoverage = true;
    fir.material.onBeforeCompile = (shader) => {
      foliage.onBeforeCompile(shader);
      // These normals describe clusters of needles. Looking at the back of
      // their textured surface shouldn't reverse the lighting of every needle.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif',
      );
    };
  }
  // Fixed branch clusters preserve a tree's identity when walking past it.
  // Batch by stand so the frustum can discard whole hillsides behind the camera.
  const stands = new Map();
  for (const tree of trees) {
    const [x, , z] = tree;
    const key = `${Math.floor(x / 32)},${Math.floor(z / 32)}`;
    if (!stands.has(key)) stands.set(key, []);
    stands.get(key).push(tree);
  }
  for (const stand of stands.values()) {
    // Retain a fully modeled specimen beside the trail in each visited stand.
    const specimen = stand.find(([x, , z]) => pathDistance(x, z) < 6);
    const fir = nature.Forest_fir;
    const batch = groupInstances(
      scene,
      fir.geometry,
      fir.material,
      stand.filter((tree) => tree !== specimen),
    );
    if (batch) batch.name = 'Fir stand';
    if (specimen)
      groupInstances(scene, nature.Fir.geometry, nature.Fir.material, [specimen]).name = 'Trail fir';
  }
  const detailUpdates = [];
  const reflectedTrees = groupInstances(scene, distant.geometry, distant.material, trees, false);
  reflectedTrees.layers.set(REFLECTION_LAYER);
  // One metre canopy mask. Bake broad, soft contact shade into the terrain
  // colours so the forest still sits on the ground with shadow maps disabled.
  const shadeSize = 373,
    origin = 186;
  const canopy = new Uint8Array(shadeSize * shadeSize);
  for (const [x, , z, , h] of trees) {
    const radius = 1.4 + h * 0.34;
    for (let j = Math.floor(z - radius); j <= z + radius; j++) {
      for (let i = Math.floor(x - radius); i <= x + radius; i++) {
        if (Math.abs(i) > origin || Math.abs(j) > origin) continue;
        const falloff = Math.max(0, 1 - ((i - x) ** 2 + (j - z) ** 2) / radius ** 2);
        const k = (j + origin) * shadeSize + i + origin;
        canopy[k] = Math.max(canopy[k], Math.round(255 * falloff * falloff));
      }
    }
  }
  for (let i = 0; i < 1150; i++) {
    const x = r() * 268 - 134,
      z = r() * 250 - 121,
      y = height(x, z),
      s = 0.22 + r() ** 3.3 * 2.1;
    if (y < -0.9 || pathDistance(x, z) < 2.35 || sites.some((p) => Math.hypot(x - p.x, z - p.z) < 9))
      continue;
    rocks.push([
      x,
      y - 0.17 * s,
      z,
      s * 1.6,
      s * 0.85,
      s * 1.24,
      r() * 6,
      new T.Color().setRGB(0.83 + r() * 0.17, 0.85 + r() * 0.15, 0.82 + r() * 0.17),
    ]);
    if (s > 0.5) obstacles.add(x, z, s * 0.92, s * 0.89, undefined, y - 0.6, y + s * 0.86);
  }
  for (const [index, name] of ['Boulder', 'Erratic'].entries()) {
    detailUpdates.push(
      distanceInstances(
        scene,
        rocks.filter((_, i) => i % 2 === index),
        [
          { model: nature[name], range: 0.46, limit: 12 },
          { model: nature[name + 'Mid'], range: 2.5, limit: 230 },
        ],
      ),
    );
  }
  // Broadleaf stands break up the evergreen canopy. Crown clumps and shaded
  // understory share geometry, while bark and foliage are instanced separately.
  const crowns = [],
    trunks = [],
    shrubs = [];
  for (let i = 0; i < 1950; i++) {
    const x = r() * 270 - 135,
      z = r() * 251 - 129,
      y = height(x, z);
    if (y < 0.4 || y > 43 || pathDistance(x, z) < 2.5 || sites.some((s) => Math.hypot(x - s.x, z - s.z) < 9))
      continue;
    const s = 0.4 + r() * 0.78;
    shrubs.push([x, y - 0.03, z, s, s * 0.85, s, r() * 6.28]);
    if (i % 9 === 0 && noise(x * 0.05, z * 0.03) > 0.46 && Math.hypot(x - 8, z - 100) > 26) {
      const h = 4 + r() * 4;
      trunks.push([x, y, z, h, h, h, r() * 6]);
      obstacles.add(x, z, 0.2);
      const tint = new T.Color().setRGB(0.8 + r() * 0.2, 0.86 + r() * 0.14, 0.62 + r() * 0.24);
      for (let n = 0; n < 10; n++) {
        const a = r() * 6.28,
          k = r(),
          s = h * (0.15 + r() * 0.1);
        crowns.push([
          x + Math.cos(a) * k * h * 0.21,
          y + h * (0.67 + r() * 0.33),
          z + Math.sin(a) * k * h * 0.21,
          s,
          s * 1.4,
          s * 0.91,
          a,
          tint,
        ]);
      }
    }
  }
  const alder = alderCrown();
  groupInstances(scene, alder.geometry, alder.material, crowns, false);
  detailUpdates.push(
    distanceInstances(scene, shrubs, [
      { model: nature.Fern, range: 0.38, limit: 24, shadow: false },
      { model: nature.FernMid, range: 0.96, limit: 90, shadow: false },
    ]),
  );
  groupInstances(
    scene,
    alderTrunk(),
    mat('#e5ddc5', { map: surfaceTexture('alder-bark'), flatShading: false }),
    trunks,
  );
  for (let i = 0; i < 13500; i++) {
    let x = r() * 216 - 108,
      z = r() * 205 - 99,
      y = height(x, z);
    if (y < 0.1 || pathDistance(x, z) < 1.3 || Math.hypot(x - 76, z + 42) < 8) continue;
    let s = 0.65 + r() * 1.25;
    blades.push([x, y - 0.046, z, s * 0.39, s * 0.32, s * 0.36, r() * 6]);
    if (i % 8 === 0 && y > 2) {
      for (let j = 0; j < 3; j++) {
        let q = x + r() * 0.7,
          w = z + r() * 0.7,
          h = height(q, w);
        petals.push([q, h - 0.026, w, 0.13 * s, 0.28 * s, 0.12 * s, r() * 6]);
      }
    }
  }
  detailUpdates.push(
    distanceInstances(scene, blades, [
      { model: nature.Grass, range: 0.24, limit: 120, shadow: false },
      { model: nature.GrassMid, range: 1.25, limit: 2400, shadow: false },
    ]),
  );
  detailUpdates.push(
    distanceInstances(scene, petals, [{ model: nature.Daisy, range: 0.56, limit: 160, shadow: false }]),
  );
  const sedges = [];
  for (let i = 0; i < 9500; i++) {
    const x = r() * 139 - 69,
      z = r() * 179 - 105,
      y = height(x, z);
    if (y < -0.48 || y > 0.48 || noise(x * 0.19, z * 0.19) < 0.45 || pathDistance(x, z) < 2) continue;
    const scale = 0.65 + r() * 0.72;
    sedges.push([x, y - 0.06, z, scale, scale, scale, r() * 6.28]);
  }
  groupInstances(scene, sedgeTuft(), foliage, sedges, false);
  for (let i = 0; i < 75; i++) {
    let x = -59 + (r() - 0.5) * 20,
      z = 48 + (r() - 0.5) * 14,
      y = height(x, z);
    const size = 0.8 + r() * 0.47;
    mushrooms.push([x, y - 0.02, z, size, size, size, r() * 6]);
  }
  const mushroom = new T.LatheGeometry(
    [
      [0.055, 0],
      [0.04, 0.07],
      [0.029, 0.16],
      [0.037, 0.196],
      [0.095, 0.185],
      [0.17, 0.193],
      [0.184, 0.207],
      [0.152, 0.253],
      [0.098, 0.278],
      [0.03, 0.286],
      [0, 0.281],
    ].map(([x, y]) => new T.Vector2(x, y)),
    36,
  );
  const tints = [],
    cap = new T.Color('#ba723b'),
    gill = new T.Color('#dbb68a');
  const position = mushroom.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i),
      angle = Math.atan2(x, z);
    const ridge = 0.95 + 0.05 * Math.sin(angle * 18);
    position.setXYZ(i, x + y * y * 0.18, y + Math.hypot(x, z) * 0.032 * Math.sin(5 * angle), z);
    const color = y > 0.2 ? cap : gill;
    tints.push(color.r * ridge, color.g * ridge, color.b * ridge);
  }
  mushroom.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  groupInstances(scene, mushroom, mat('white', { vertexColors: true, flatShading: false }), mushrooms, false);
  let lastX = Infinity,
    lastZ = Infinity,
    lastRadius = 0;
  return {
    canopyShade(x, z) {
      return (canopy[(Math.round(z) + origin) * shadeSize + Math.round(x) + origin] || 0) / 255;
    },
    update(t, pos, detailRadius) {
      wind.value = t;
      alder.material.emissiveIntensity = scene.environmentIntensity * 0.95;
      if (Math.hypot(pos.x - lastX, pos.z - lastZ) < 2 && detailRadius === lastRadius) return;
      lastX = pos.x;
      lastZ = pos.z;
      lastRadius = detailRadius;
      for (const update of detailUpdates) update(pos, detailRadius);
    },
  };
}
