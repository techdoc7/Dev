import * as T from 'three';
import { height } from './land.js';
import { REFLECTION_LAYER } from './geometry.js';
import { surfaceTexture } from './relief.js';

// Keep a margin of dry cells around the shore: the full terrain mesh makes
// the final cut, including where a wave washes over the riverbank.
function lakeGeometry() {
  const positions = [], depths = [], indices = [];
  const columns = 91, rows = 81;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const x = -135 + i * 3, z = -154 + j * 3.5;
      positions.push(x, 0, z);
      depths.push(-height(x, z));
    }
  }
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < columns - 1; i++) {
      const a = j * columns + i, b = a + columns;
      if (Math.max(depths[a], depths[b], depths[a + 1], depths[b + 1]) > -1.8)
        indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('bedDepth', new T.Float32BufferAttribute(depths, 1));
  geometry.setIndex(indices);
  return geometry;
}

export function createLake(scene, sky) {
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType });
  const uniforms = {
    ...sky.uniforms,
    reflectedView: { value: new T.Matrix4() },
    reflection: { value: target.texture },
    gravel: { value: surfaceTexture('aerial_rocks_02') },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float time;
      uniform mat4 reflectedView;
      attribute float bedDepth;
      varying vec4 projected;
      varying vec3 world;
      varying float depth;
      void main() {
        world = position;
        depth = bedDepth;
        projected = reflectedView * vec4(world, 1.0);
        world.y += (.035 * sin(world.z * .51 + time * .71)
                 + .023 * sin(world.x * .39 - world.z * .19 + time * .57));
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: `
      uniform float time, day;
      uniform mat4 reflectedView;
      uniform vec3 sunDir;
      uniform sampler2D reflection, gravel;
      varying vec4 projected;
      varying vec3 world;
      varying float depth;

      // Filter subpixel wave bands before they turn into flashing highlights.
      vec2 wave(vec2 p, vec2 direction, float frequency, float speed, float slope) {
        float phase = dot(p, direction) * frequency + time * speed;
        return direction * cos(phase) * slope * (1.0 - smoothstep(.75, 2.8, fwidth(phase)));
      }
      void main() {
        vec2 p = world.xz;
        vec2 swell = wave(p, vec2(.37,.93), .53, .86, .030)
                   + wave(p, vec2(-.75,.66), .87, -.72, .019);
        vec2 drift = p + vec2(sin(p.y * .18 + time * .28), cos(p.x * .12)) * .62;
        vec2 ripple = wave(drift, vec2(.24,.97), 3.7, 1.72, .042)
                    + wave(drift, vec2(-.49,.87), 7.6, 2.25, .023)
                    + wave(drift, vec2(.78,.63), 12.8, -2.9, .012);
        vec3 normal = normalize(vec3(-swell.x-ripple.x, 1., -swell.y-ripple.y));
        vec3 eye = normalize(cameraPosition - world);
        float facing = clamp(dot(normal, eye), 0., 1.);
        vec2 uv = projected.xy / projected.w * .5 + .5;
        vec2 edge = min(uv, 1. - uv);
        vec4 flatRay = reflectedView * vec4(reflect(-eye, vec3(0.,1.,0.)), 0.);
        vec4 waveRay = reflectedView * vec4(reflect(-eye, normal), 0.);
        vec2 offset = waveRay.xy / max(.1, waveRay.w) - flatRay.xy / max(.1, flatRay.w);
        uv += clamp(offset, -.14, .14) * .18 * smoothstep(0., .035, min(edge.x, edge.y));
        vec3 reflected = texture2D(reflection, clamp(uv, .001, .999)).rgb;
        float shallows = exp(-max(depth, 0.) * .63);
        vec2 bedUV = (p + normal.xz * .85) * .39;
        vec3 stones = texture2D(gravel, bedUV).rgb;
        float caustic = pow(clamp(1.-abs(sin(drift.x*2.4+time*.65) + sin(drift.y*2.9-time*.54))*.7,0.,1.),8.);
        vec3 bed = vec3(.13,.25,.19) * (.58 + 3.1 * stones) + vec3(.036,.064,.039)*caustic;
        vec3 water = mix(vec3(.012,.135,.146), bed, shallows) * (.12 + .88*day);
        float fresnel = .14 + .82 * pow(1.-facing, 3.1);
        float sun = max(0., dot(normal, normalize(sunDir + eye)));
        vec3 color = mix(water, reflected, fresnel)
                   + vec3(1.,.82,.53) * (pow(sun,180.)*.55 + pow(sun,750.)*1.7) * day;
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const surface = new T.Mesh(lakeGeometry(), material);
  scene.add(surface);
  const mirror = new T.PerspectiveCamera();
  mirror.layers.set(REFLECTION_LAYER);
  const aim = new T.Vector3(), plane = new T.Plane(), clip = new T.Vector4(), corner = new T.Vector4();
  const waterNormal = new T.Vector3(0, 1, 0);
  const frustum = new T.Frustum(), viewProjection = new T.Matrix4();
  const bounds = new T.Box3();
  for (const index of surface.geometry.index.array)
    bounds.expandByPoint(aim.fromBufferAttribute(surface.geometry.attributes.position, index));
  bounds.expandByScalar(.1);

  function reflect(renderer, camera) {
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection);
    if (!frustum.intersectsBox(bounds)) return;
    mirror.position.copy(camera.position).reflect(waterNormal);
    camera.getWorldDirection(aim).reflect(waterNormal).add(mirror.position);
    mirror.up.set(0, 1, 0).transformDirection(camera.matrixWorld).reflect(waterNormal);
    mirror.lookAt(aim);
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    uniforms.reflectedView.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);

    // Use the waterline as the mirror's near plane. Otherwise the submerged
    // lakebed can occlude the island, pier and trees from below the surface.
    plane.set(waterNormal, .07).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const projection = mirror.projectionMatrix.elements;
    corner.set((Math.sign(clip.x) + projection[8]) / projection[0],
      (Math.sign(clip.y) + projection[9]) / projection[5], -1, (1 + projection[10]) / projection[14]);
    const denominator = clip.dot(corner);
    if (denominator > .0001) {
      clip.multiplyScalar(2 / denominator);
      projection[2] = clip.x;
      projection[6] = clip.y;
      projection[10] = clip.z + 1;
      projection[14] = clip.w;
    }
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    const previous = renderer.getRenderTarget();
    const pendingShadows = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.shadowMap.needsUpdate = pendingShadows;
    }
  }

  return {
    reflect,
    resize(width, height, quality) {
      const cap = quality === 'low' ? 320 : quality === 'high' ? 900 : 600;
      const scale = Math.min(.65, cap / Math.max(1, width, height));
      target.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    },
    dispose() {
      target.dispose();
      uniforms.gravel.value.dispose();
    },
  };
}
