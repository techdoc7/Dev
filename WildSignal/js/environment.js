import * as T from 'three';
import { noise, rng, smooth } from './land.js';
import { addReflectionGrid, gridIndices, mat, mesh, REFLECTION_LAYER } from './geometry.js';
import { surfaceTexture } from './relief.js';
import { swiftGeometry } from './nature.js';
import { createLake } from './water.js';

function skyDome(scene) {
  const clouds = new T.TextureLoader().load('assets/textures/alpine-sky.jpg', (texture) => {
    // A small lighting probe gives brass, wet stone and Wisp the colours of
    // this sky without filtering the full-resolution panorama for PBR lighting.
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    canvas.getContext('2d').drawImage(texture.image, 0, 0, 512, 256);
    const probe = new T.CanvasTexture(canvas);
    probe.colorSpace = T.SRGBColorSpace;
    probe.mapping = T.EquirectangularReflectionMapping;
    scene.environment = probe;
  });
  clouds.colorSpace = T.SRGBColorSpace;
  clouds.wrapS = T.RepeatWrapping;
  const uniforms = {
    clouds: { value: clouds },
    time: {
      value: 0,
    },
    day: {
      value: 1,
    },
    sunDir: {
      value: new T.Vector3(0.66, 0.5, -0.9).normalize(),
    },
  };
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `varying vec3 vDir;
      void main(){
        vDir = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `varying vec3 vDir;
      uniform float time, day;
      uniform sampler2D clouds;
      uniform vec3 sunDir;
      void main(){
        vec3 dir = normalize(vDir);
        float azimuth = atan(dir.z, dir.x) - atan(sunDir.z, sunDir.x);
        float elevation = asin(clamp(dir.y, 0., 1.));
        float sunHeight = asin(clamp(sunDir.y, .18, .94));
        // Align the panorama's bright cloud bank with the actual light source.
        float latitude = elevation < sunHeight ? .81 * elevation / sunHeight
          : .81 + .76 * (elevation - sunHeight) / (1.5708 - sunHeight);
        vec2 uv = vec2(.593 + azimuth / 6.2832, .5 + latitude / 3.1416);
        uv.x += .008 * sin(time * .012) * sin(latitude * 2.);
        vec3 cloud = texture2D(clouds, uv).rgb;
        float sun = max(dot(dir, sunDir), 0.);
        float dusk = 1. - smoothstep(.03,.57,sunDir.y);
        vec3 daylight = cloud * mix(vec3(1.16,1.24,1.20), vec3(1.65,.91,.64), dusk);
        daylight += vec3(1.,.69,.34) * (.25*pow(sun,12.) + 2.2*smoothstep(.99979,.99996,sun));
        vec3 night = vec3(.003,.009,.025) + cloud * vec3(.016,.023,.037);
        vec2 cell = floor(uv * vec2(3400.,1700.));
        float star = step(.9987, fract(sin(dot(cell,vec2(23.1,87.5))) * 43758.5453));
        night += vec3(.57,.72,.95)*star*smoothstep(.05,.35,dir.y);
        gl_FragColor = vec4(mix(night, daylight, day), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = mesh(scene, new T.SphereGeometry(780, 32, 16), material);
  dome.castShadow = false;
  dome.receiveShadow = false;
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  dome.layers.enable(REFLECTION_LAYER);
  return {
    dome,
    uniforms,
  };
}

function mountains(scene) {
  const random = rng(1221);
  const material = mat('white', {
    map: surfaceTexture('rock_face_03'),
    vertexColors: true,
    flatShading: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      'diffuseColor.rgb *= .65 + 2.85 * texture2D(map, vMapUv).rgb;',
    );
  };
  const soil = new T.Color('#536a59'),
    shale = new T.Color('#8e8880'),
    ice = new T.Color('#e3eaeb');
  const peaks = [
    [-235, -34, 62, 94],
    [224, 12, 66, 85],
    [-190, 82, 68, 95],
    [2, 270, 85, 115],
    [140, 211, 106, 121],
    [-133, 228, 94, 110],
  ];
  for (const [cx, cz, h, r] of peaks) {
    const n = 144,
      k = 72,
      seed = random() * 99,
      positions = [],
      colors = [],
      uv = [];
    for (let j = 0; j <= k; j++) {
      const v = j / k;
      for (let i = 0; i <= n; i++) {
        let a = (-i / n) * Math.PI * 2;
        const ridge =
          1 + 0.15 * Math.sin(a * 5 + seed) + 0.09 * Math.sin(a * 9 - v * 2) + 0.06 * Math.sin(a * 14 + v);
        const rad = r * (v + 0.0001) * ridge;
        let x = cx + Math.cos(a) * rad + Math.sin(v * 4 + seed) * v * 10,
          z = cz + Math.sin(a) * rad * 0.85;
        let y = h * (1 - Math.pow(v, 0.85)) - 6;
        const rough = noise(x * 0.07, z * 0.07) * 0.66 + noise(x * 0.2, z * 0.2) * 0.34;
        y += (rough - 0.5) * h * 0.17 * Math.min(v * 9, 1);
        y += Math.sin(a * 7 + v * 3 + seed) * h * 0.09 * Math.sin(v * Math.PI);
        positions.push(x, y, z);
        uv.push((x + 0.24 * z) * 0.065, (y - 0.48 * z) * 0.065);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(gridIndices(n + 1, k + 1));
    geometry.computeVertexNormals();
    const normals = geometry.attributes.normal,
      color = new T.Color();
    for (let i = 0; i < normals.count; i++) {
      const x = positions[i * 3],
        y = positions[i * 3 + 1],
        z = positions[i * 3 + 2];
      const elevation = y / h,
        pocket = noise(x * 0.063, z * 0.072),
        ny = normals.getY(i);
      color.copy(soil).lerp(shale, smooth(0.18, 0.54, elevation + pocket * 0.13 + (1 - ny) * 0.21));
      if (h > 86) color.lerp(ice, smooth(0.78, 0.92, elevation + ny * 0.13 + pocket * 0.11));
      color.multiplyScalar(0.84 + pocket * 0.25);
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    const peak = mesh(scene, geometry, material);
    peak.castShadow = false;
    addReflectionGrid(scene, peak, n + 1, k + 1, 4);
  }
}

export class Environment {
  constructor(scene) {
    this.scene = scene;
    this.sky = skyDome(scene);
    scene.fog = new T.FogExp2(0xabc5c0, 0.00295);
    this.sun = new T.DirectionalLight('#ffe5b5', 2.35);
    this.sun.position.set(-73, 108, 38);
    scene.add(this.sun, this.sun.target);
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, {
      left: -85,
      right: 85,
      top: 85,
      bottom: -85,
      near: 0.5,
      far: 310,
    });
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.09;
    this.hemi = new T.HemisphereLight(0xc6e3eb, 0x596246, 1.55);
    scene.add(this.hemi);
    mountains(scene);
    this.water = createLake(scene, this.sky);
    this.sun.layers.enable(REFLECTION_LAYER);
    this.hemi.layers.enable(REFLECTION_LAYER);
    this.elapsed = 0;
    this.hour = 8.15;
    this.birds = [];
    const rand = rng(47);
    const bm = mat('#4e504b', { flatShading: false });
    const bird = swiftGeometry();
    this.wingTime = { value: 0 };
    bm.onBeforeCompile = (shader) => {
      shader.uniforms.wingTime = this.wingTime;
      shader.vertexShader = 'uniform float wingTime;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float wing = smoothstep(.10,1.09,abs(position.x));
        transformed.y += wing * (.08 + .35*sin(wingTime*4.7+modelMatrix[3].x*.31));`,
      );
    };
    for (let i = 0; i < 15; i++) {
      let b = mesh(scene, bird, bm);
      b.castShadow = false;
      this.birds.push({
        b,
        p: rand() * 6,
        a: rand() * 49,
        y: 18 + rand() * 16,
      });
    }
  }
  update(dt, camera, playing) {
    this.elapsed += dt;
    const t = this.elapsed;
    this.wingTime.value = t;
    if (playing) this.hour = (this.hour + dt / 50) % 24;
    let day = smooth(-0.16, 0.42, Math.sin(((this.hour - 6) * Math.PI) / 12));
    this.sky.uniforms.time.value = t;
    this.sky.uniforms.day.value = day;
    this.sun.intensity = 0.17 + day * 2.18;
    this.hemi.intensity = 0.33 + day * 1.02;
    this.scene.environmentIntensity = 0.07 + 0.53 * day;
    this.scene.fog.color.set(0x233047).lerp(new T.Color(0xb3c7d2), day);
    this.scene.fog.density = 0.00165 + 0.00028 * (1 + Math.sin(t * 0.013));
    let phase = ((this.hour - 6) * Math.PI) / 12;
    this.sky.uniforms.sunDir.value
      .set(1.1 * Math.cos(phase), Math.max(-0.3, 0.87 * Math.sin(phase)), -0.34)
      .normalize();
    this.sun.position.copy(this.sky.uniforms.sunDir.value).multiplyScalar(160).add(this.sun.target.position);
    this.sun.color.set('#ffc88e').lerp(new T.Color('#ffeed0'), day * 0.75);
    for (let { b, p, a, y } of this.birds) {
      let f = t * 0.082 + p;
      b.position.set(Math.cos(f) * 33 + a - 25, y + Math.sin(t * 0.26 + p), -40 + Math.sin(f) * 16);
      b.rotation.y = -f;
      b.rotation.z = Math.sin(f) * 0.21;
    }
  }
  dispose() {
    this.water.dispose();
    this.sky.uniforms.clouds.value.dispose();
    this.scene.environment?.dispose();
    this.sun.shadow.dispose();
  }
}
