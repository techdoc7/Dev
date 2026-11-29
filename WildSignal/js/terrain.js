import * as T from 'three';
import { surfaceTexture } from './relief.js';
import { valleyHeight as height, noise, rng, pathDistance, smooth } from './land.js';
import { addReflectionGrid, gridIndices, mat, mesh } from './geometry.js';

export function terrain(scene, canopyShade) {
  const rand = rng(981),
    p = [],
    c = [],
    uv = [],
    stoneWeights = [],
    n = 199,
    step = 1.85;
  const meadow = new T.Color('#507044'),
    dry = new T.Color('#94a365'),
    earth = new T.Color('#a38b67'),
    rock = new T.Color('#858878'),
    bed = new T.Color('#648a7f');
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      let x = (i - n / 2) * step + (rand() - 0.5) * 0.67,
        z = (j - n / 2) * step + (rand() - 0.5) * 0.67,
        y = height(x, z);
      p.push(x, y, z);
      uv.push(x * .39, z * .39);
      const slope = Math.hypot(height(x + 1, z) - y, height(x, z + 1) - y);
      const trail = 1 - smooth(1.25, 2.9, pathDistance(x, z));
      const shade = canopyShade(x, z);
      let color = meadow.clone().lerp(dry, noise(x * 0.072, z * 0.072) * 0.74);
      color.lerp(rock, smooth(0.36, 1.15, slope));
      color.lerp(bed, 1 - smooth(-1, 1.1, y));
      color.lerp(earth, trail);
      color.multiplyScalar((.9 + .23 * noise(x * .2, z * .2)) * (1 - .56 * shade));
      c.push(color.r, color.g, color.b);
      stoneWeights.push(Math.max(trail * .8, smooth(.37, 1.2, slope), 1 - smooth(.2, 1.4, y)));
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('stoneWeight', new T.Float32BufferAttribute(stoneWeights, 1));
  geometry.setIndex(gridIndices(n + 1, n + 1));
  geometry.computeVertexNormals();
  const normalMap = surfaceTexture('forest-floor-normal');
  normalMap.colorSpace = T.NoColorSpace;
  const material = mat('white', { vertexColors: true, flatShading: false,
    map: surfaceTexture('forest_floor'), normalMap, normalScale: new T.Vector2(.55, .55) });
  const scree = surfaceTexture('aerial_rocks_02');
  material.addEventListener('dispose', () => scree.dispose());
  material.onBeforeCompile = (s) => {
    s.uniforms.scree = { value: scree };
    s.vertexShader = 'attribute float stoneWeight; varying float exposed;\n' + s.vertexShader;
    s.vertexShader = s.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nexposed=stoneWeight;',
    );
    s.fragmentShader = 'uniform sampler2D scree; varying float exposed;\n' + s.fragmentShader;
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `vec3 leafLitter = texture2D(map, vMapUv).rgb;
       vec3 grit = texture2D(scree, vMapUv * .77 + .37).rgb;
       diffuseColor.rgb *= mix(.46 + 4.7 * leafLitter, .51 + 2.45 * grit, exposed);`,
    );
  };
  const land = mesh(scene, geometry, material);
  land.castShadow = false;
  addReflectionGrid(scene, land, n + 1, n + 1, 3);
  return land;
}
