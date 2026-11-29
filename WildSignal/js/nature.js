import * as T from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';
import { rng } from './land.js';

export async function loadNature() {
  const loader = new GLTFLoader();
  const libraries = await Promise.all(
    ['highland-nature', 'forest-fir'].map((name) => loader.loadAsync(`assets/models/${name}.glb`)),
  );
  const models = {};
  for (const model of libraries.flatMap((library) => library.scene.children)) {
    model.material.map.anisotropy = 4;
    models[model.name] = model;
  }
  return models;
}

export function swiftGeometry() {
  const body = new T.SphereGeometry(1, 16, 10).scale(0.13, 0.11, 0.37).toNonIndexed();
  const head = new T.SphereGeometry(0.105, 12, 8).translate(0, 0.045, 0.278).toNonIndexed();
  const parts = [body, head];
  for (const side of [-1, 1]) {
    const wing = new T.Shape();
    wing.moveTo(side * 0.06, 0.18);
    wing.quadraticCurveTo(side * 0.47, 0.23, side * 0.71, 0.02);
    wing.quadraticCurveTo(side * 0.97, -0.17, side * 1.07, -0.44);
    wing.lineTo(side * 0.79, -0.24);
    wing.lineTo(side * 0.88, -0.38);
    wing.lineTo(side * 0.65, -0.21);
    wing.lineTo(side * 0.71, -0.31);
    wing.quadraticCurveTo(side * 0.38, -0.16, side * 0.075, -0.11);
    wing.closePath();
    const feather = new T.ExtrudeGeometry(wing, {
      depth: 0.016,
      bevelEnabled: false,
      curveSegments: 6,
    }).rotateX(Math.PI * 0.5);
    parts.push(feather);
    const tail = new T.SphereGeometry(1, 10, 6)
      .scale(0.06, 0.023, 0.25)
      .rotateY(-side * 0.22)
      .translate(side * 0.054, 0, -0.31);
    parts.push(tail.toNonIndexed());
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

// Each plant or stone occupies exactly one level. A dense stand can use up
// its near budget without promoting all of its neighbours to the costly mesh.
export function distanceInstances(scene, records, levels) {
  const transform = new T.Object3D();
  const items = records.map(([x, y, z, sx, sy, sz, angle, color]) => {
    transform.position.set(x, y, z);
    transform.scale.set(sx, sy, sz);
    transform.rotation.y = angle;
    transform.updateMatrix();
    return { x, z, matrix: transform.matrix.clone(), color, distance: 0 };
  });
  const batches = levels.map(({ model, limit, shadow = true }) => {
    const batch = new T.InstancedMesh(model.geometry, model.material, Math.min(items.length, limit));
    batch.name = model.name;
    batch.castShadow = shadow;
    batch.receiveShadow = true;
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(batch);
    return batch;
  });
  return (position, radius) => {
    const limits = levels.map((level) =>
      level.range === Infinity ? items.length : Math.ceil((level.limit * radius) / 78),
    );
    for (const item of items) item.distance = (item.x - position.x) ** 2 + (item.z - position.z) ** 2;
    items.sort((a, b) => a.distance - b.distance);
    for (const batch of batches) batch.count = 0;
    let level = 0;
    for (const item of items) {
      while (
        level < levels.length &&
        (item.distance > (levels[level].range * radius) ** 2 || batches[level].count >= limits[level])
      )
        level++;
      if (level === levels.length) break;
      const batch = batches[level];
      batch.setMatrixAt(batch.count, item.matrix);
      if (item.color) batch.setColorAt(batch.count, item.color);
      batch.count++;
    }
    for (const batch of batches) {
      batch.visible = batch.count > 0;
      if (!batch.visible) continue;
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
      batch.computeBoundingSphere();
    }
  };
}

// Fold each alder spray along its midrib. The gaps between individual
// leaves remain visible against the sky, even from underneath the canopy.
export function alderCrown() {
  const random = rng(189),
    positions = [],
    uv = [],
    indices = [],
    colors = [];
  for (let i = 0; i < 34; i++) {
    const angle = i * 2.4 + random() * 0.42,
      dx = Math.cos(angle),
      dz = Math.sin(angle);
    const y = (i / 34) * 1.6 - 0.75,
      length = (0.66 + random() * 0.4) * Math.sqrt(1 - y * y);
    const width = 0.38 + random() * 0.15,
      start = positions.length / 3;
    for (let j = 0; j < 3; j++) {
      const t = j / 2,
        reach = length * (0.08 + 0.98 * t);
      for (const side of [-1, 0, 1]) {
        positions.push(
          dx * reach - dz * side * width,
          y + 0.34 * t - 0.2 * t * t - 0.19 * Math.abs(side),
          dz * reach + dx * side * width,
        );
        uv.push(t, (side + 1) / 2);
        const light = 0.65 + 0.35 * t;
        colors.push(light, light, light);
      }
      if (j < 2)
        for (let k = 0; k < 2; k++) {
          const a = start + j * 3 + k;
          indices.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
        }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const map = new T.TextureLoader().load('assets/textures/alder-spray.webp');
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshStandardMaterial({
    map,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.32,
    roughness: 0.86,
    emissiveMap: map,
    emissive: '#9caf82',
  });
  return { geometry, material };
}

export function alderTrunk() {
  const parts = [];
  function limb(points, baseRadius, tipRadius) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const tube = new T.TubeGeometry(path, 12, 1, 12, false);
    const vertices = tube.attributes.position,
      uv = tube.attributes.uv;
    const point = new T.Vector3();
    for (let j = 0; j <= 12; j++) {
      const t = j / 12,
        center = path.getPointAt(t),
        radius = T.MathUtils.lerp(baseRadius, tipRadius, t);
      for (let i = 0; i <= 12; i++) {
        const k = j * 13 + i;
        point.fromBufferAttribute(vertices, k).sub(center).multiplyScalar(radius).add(center);
        vertices.setXYZ(k, point.x, point.y, point.z);
        uv.setXY(k, i / 12, t * path.getLength() * 4);
      }
    }
    parts.push(tube);
  }
  limb(
    [
      [0, -0.025, 0],
      [0.008, 0.32, -0.008],
      [-0.007, 0.63, 0.017],
      [0.024, 0.96, 0.025],
    ],
    0.025,
    0.005,
  );
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4,
      y = 0.32 + i * 0.052,
      x = Math.cos(a) * 0.17,
      z = Math.sin(a) * 0.17;
    limb(
      [
        [0, y, 0],
        [x * 0.48, y + 0.069, z * 0.48],
        [x, y + 0.19, z],
        [x * 1.09, y + 0.285, z * 1.1],
      ],
      0.009,
      0.0017,
    );
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}
