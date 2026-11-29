import * as T from 'three';
import { smooth, noise, clamp, registerRelief } from './land.js';
import { addReflectionGrid, gridIndices } from './geometry.js';

export function surfaceTexture(name) {
  const tex = new T.TextureLoader().load(`assets/textures/${name}.jpg`);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// A sampled digital elevation model preserves the asymmetric cirques, couloirs
// and drainage ridges of a real alpine range. The mesh is lit in real time.
export async function addRelief(scene) {
  const img = new Image();
  img.src = 'assets/textures/halcyon-relief.png';
  await img.decode();
  const w = img.width,
    h = img.height,
    canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const image = ctx.getImageData(0, 0, w, h).data;
  const elevation = new Float32Array(w * h),
    p = new Float32Array(w * h * 3),
    c = new Float32Array(p.length),
    uv = new Float32Array(w * h * 2);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i,
        v = (image[k * 4] * 256 + image[k * 4 + 1]) / 8,
        x = -640 + (1280 * i) / (w - 1),
        z = -640 + (560 * j) / (h - 1);
      const high = (v - 1990) * 0.073,
        foot = smooth(-82, -170, z);
      elevation[k] = high * foot - 4;
      p[k * 3] = x;
      p[k * 3 + 1] = elevation[k];
      p[k * 3 + 2] = z;
      uv[k * 2] = i / (w - 1);
      uv[k * 2 + 1] = 1 - j / (h - 1);
    }
  const geometry = new T.BufferGeometry();
  registerRelief((x, z) => {
    const gx = clamp(((x + 640) / 1280) * (w - 1), 0, w - 1.001),
      gz = clamp(((z + 640) / 560) * (h - 1), 0, h - 1.001);
    const i = Math.floor(gx),
      j = Math.floor(gz),
      a = gx - i,
      b = gz - j,
      k = j * w + i;
    return (
      (elevation[k] * (1 - a) + elevation[k + 1] * a) * (1 - b) +
      (elevation[k + w] * (1 - a) + elevation[k + w + 1] * a) * b
    );
  });
  geometry.setAttribute('position', new T.BufferAttribute(p, 3));
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geometry.setIndex(gridIndices(w, h));
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal.array,
    rock = new T.Color('#858480'),
    slate = new T.Color('#626e76'),
    snow = new T.Color('#e9eef0'),
    spruce = new T.Color('#45625c'),
    v = new T.Color(),
    snowValues = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i,
        x = p[k * 3],
        y = elevation[k],
        z = p[k * 3 + 2],
        ny = normals[k * 3 + 1],
        nx = normals[k * 3];
      let pockets = noise(x * 0.13, z * 0.13) * 0.6 + noise(x * 0.036, z * 0.036) * 0.4;
      const snowline = y + ny * 51 - nx * 7 + pockets * 16,
        cover = smooth(109, 123, snowline) * smooth(0.28, 0.7, ny);
      let horizon = 0;
      for (let s of [2, 6, 13, 27, 49]) {
        const ix = clamp(i + s, 0, w - 1),
          iz = clamp(j + s, 0, h - 1);
        horizon = Math.max(horizon, (elevation[iz * w + ix] - y) / (s * 3.04));
      }
      const occlusion = 1 - 0.42 * smooth(0.36, 1.2, horizon);
      v.copy(rock)
        .lerp(slate, pockets * 0.8)
        .lerp(spruce, 1 - smooth(29, 67, y + ny * 7))
        .lerp(snow, cover)
        .multiplyScalar(occlusion * (0.89 + 0.18 * pockets));
      c.set([v.r, v.g, v.b], k * 3);
      snowValues[k] = cover;
    }
  geometry.setAttribute('color', new T.BufferAttribute(c, 3));
  geometry.setAttribute('snowCover', new T.BufferAttribute(snowValues, 1));
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    map: surfaceTexture('alpine-aerial'),
    roughness: 1,
  });
  const rockDetail = surfaceTexture('rock_face_03');
  material.addEventListener('dispose', () => rockDetail.dispose());
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rockDetail = { value: rockDetail };
    shader.vertexShader = 'attribute float snowCover; varying float coverage; varying vec2 rockUV;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ncoverage=snowCover; rockUV = vec2(position.x + position.z*.24, position.y - position.z*.48)*.052;',
    );
    shader.fragmentShader = 'varying float coverage; varying vec2 rockUV; uniform sampler2D rockDetail;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `vec3 albedo = texture2D(map, vMapUv).rgb;
       vec3 strata = pow(max(albedo, vec3(.002)), vec3(.56))*2.5;
       float split = dot(texture2D(rockDetail, rockUV).rgb, vec3(.3,.55,.15));
       strata *= clamp(.66 + 2.7 * split, .66, 1.35);
       float snow = smoothstep(.30,.76,coverage + .34 * (split - .14));
       diffuseColor.rgb *= mix(strata, vec3(.93) + strata*.19, snow);`,
    );
  };
  const mountain = new T.Mesh(geometry, material);
  const full = geometry.index.array, reduced = gridIndices(w, h, 2);
  const indices = new Uint32Array(full.length + reduced.length);
  indices.set(full);
  indices.set(reduced, full.length);
  geometry.setIndex(new T.BufferAttribute(indices, 1));
  mountain.receiveShadow = true;
  scene.add(mountain);
  addReflectionGrid(scene, mountain, w, h, 5);
  return quality => {
    if (quality === 'high') geometry.setDrawRange(0, full.length);
    else geometry.setDrawRange(full.length, reduced.length);
  };
}
