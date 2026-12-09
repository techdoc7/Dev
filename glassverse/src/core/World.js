import * as T from 'three';
import { Renderer, PROFILES } from './Renderer.js';
import { PlanarReflections } from './PlanarReflections.js';
import { Assets } from './Assets.js';
import { GlassMaterialFactory } from '../materials/GlassMaterialFactory.js';
import { skyVert, skyFrag } from '../materials/shaders.js';
import { buildCity } from '../environments/City.js';
import { buildBridges, buildTerrain } from '../environments/Landscape.js';
import {
  buildGardens,
  buildForest,
  buildMountains,
  buildPalace,
  buildCaves,
  buildReef,
  buildDistantGrove,
} from '../environments/Biomes.js';
import { buildOcean } from '../environments/Ocean.js';
import { insideGallery } from '../environments/geography.js';
import { buildOpticalDetails } from '../environments/OpticalDetails.js';
import { CollisionSystem } from '../player/CollisionSystem.js';
import { random, primitives } from './geometry.js';

const palettes = {
  day: { night: 0, warm: 0.13, fog: '#aebfc1', sun: '#ffead0', strength: 2.05 },
  sunset: { night: 0, warm: 1, fog: '#d4b6b1', sun: '#ffbf8a', strength: 1.95 },
  night: { night: 1, warm: 0, fog: '#253c56', sun: '#adbff6', strength: 0.29 },
};
export class World {
  constructor(canvas, settings) {
    this.settings = settings;
    this.quality = settings.quality;
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(60, 1, 0.095, 2450);
    this.render = new Renderer(canvas, this.scene, this.camera, settings.quality);
    this.assets = new Assets(this.render.gl);
    this.collision = new CollisionSystem();
    this.time = 0;
    this.lastRegionCheck = -1;
    this.tint = new T.Color();
    this.cells = [
      ['palace', 176, -237, buildPalace, 465],
      ['forest', -214, -157, buildForest, 166],
      ['mountains', -117, -390, buildMountains, 250],
      ['caves', -291, -350, buildCaves, 145],
      ['ocean', 5, 229, buildReef, 115],
    ];
  }
  async init(progress) {
    progress(12, 'Calibrating the light');
    const [hdr, relief, bakedProbe] = await Promise.all([
      this.assets.sky(this.scene),
      fetch('/assets/terrain/alpine-relief.bin')
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null),
      this.assets.cityProbe(),
    ]);
    this.relief = relief?.byteLength === 97042 ? new Uint16Array(relief) : null;
    this.materials = new GlassMaterialFactory(hdr, this.quality);
    const m = this.materials;
    this.scene.fog = new T.FogExp2('#aebfc1', 0.00145);
    this.scene.environmentRotation.y = -m.shared.uTurn.value;
    const sky = new T.Mesh(
      new T.SphereGeometry(1, 32, 18),
      new T.ShaderMaterial({
        uniforms: m.shared,
        vertexShader: skyVert,
        fragmentShader: skyFrag,
        side: T.BackSide,
        depthWrite: false,
        depthTest: true,
      }),
    );
    sky.name = 'Photographic firmament';
    sky.frustumCulled = false;
    sky.renderOrder = -100;
    this.scene.add(sky);
    this.sun = new T.DirectionalLight('#ffead0', 2);
    this.sun.position.set(-124, 151, 95);
    this.sun.castShadow = true;
    this.sun.shadow.camera.left = -95;
    this.sun.shadow.camera.right = 95;
    this.sun.shadow.camera.top = 96;
    this.sun.shadow.camera.bottom = -95;
    this.sun.shadow.camera.far = 420;
    this.sun.shadow.normalBias = 0.07;
    this.sun.shadow.bias = -0.0003;
    this.hemi = new T.HemisphereLight('#d2e4f3', '#71928d', 1.12);
    this.ambient = new T.AmbientLight('#ccdfdd', 0.22);
    this.scene.add(this.sun, this.sun.target, this.hemi, this.ambient);
    progress(38, 'Raising the crystal city');
    await new Promise(requestAnimationFrame);
    this.farForest = buildDistantGrove(this);
    this.scene.add(
      buildTerrain(this),
      buildCity(this),
      buildBridges(this),
      buildGardens(this),
      buildOpticalDetails(this),
      this.farForest,
    );
    this.ocean = buildOcean(this);
    this.scene.add(this.ocean);
    this.particles = this.makeDust();
    this.scene.add(this.particles);
    this.setQuality(this.quality);
    this.setLight(this.settings.preset, true);
    progress(77, 'Opening the meridian walkway');
    await new Promise(requestAnimationFrame);
    this.stream(0, 108);
    this.scene.updateMatrixWorld(true);
    this.reflections = new PlanarReflections(this);
    this.bakedProbe = bakedProbe;
    if (bakedProbe) this.applyProbe(bakedProbe);
    else this.captureProbe();
  }
  captureProbe() {
    // The static architectural probe can be regenerated locally if its baked asset is unavailable.
    const gl = this.render.gl;
    this.cityProbe = new T.WebGLCubeRenderTarget(128, {
      type: T.HalfFloatType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
    const eye = new T.CubeCamera(0.6, 1600, this.cityProbe);
    eye.position.set(-12, 19, -47);
    eye.updateMatrixWorld();
    const shadows = gl.shadowMap.enabled;
    gl.shadowMap.enabled = false;
    eye.update(gl, this.scene);
    gl.shadowMap.enabled = shadows;
    this.applyProbe(this.cityProbe.texture);
  }
  applyProbe(texture) {
    this.materials.probe.uCityProbe.value = texture;
    this.materials.probe.uProbeReady.value = 1;
    this.localEnvironment = this.assets.pmrem.fromCubemap(texture);
    this.probedMaterials = [
      this.materials.crystal,
      this.materials.clear,
      this.materials.silver,
      this.materials.lens,
      this.materials.iridescent,
    ];
    for (const m of this.probedMaterials) {
      m.envMap = this.localEnvironment.texture;
      m.envMapIntensity = 0.88;
      m.needsUpdate = true;
    }
  }
  makeDust() {
    const r = random(429),
      p = new Float32Array(640 * 3);
    for (let i = 0; i < p.length; i += 3) {
      p[i] = (r() - 0.5) * 95;
      p[i + 1] = r() * 43 - 8;
      p[i + 2] = (r() - 0.5) * 95;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(p, 3));
    const mat = new T.ShaderMaterial({
      uniforms: { time: this.materials.shared.uTime },
      vertexShader: `uniform float time;varying float shine;void main(){vec3 p=position;p.y+=sin(time*.19+p.z)*.43;p.x+=sin(time*.12+p.y)*.46;vec4 mv=modelViewMatrix*vec4(p,1.);shine=.25+.62*pow(.5+.5*sin(time*.7+p.x*4.),5.);gl_PointSize=clamp(30./-mv.z,1.,3.1);gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `varying float shine;void main(){vec2 p=gl_PointCoord-.5;gl_FragColor=vec4(.83,.94,.91,(1.-smoothstep(.03,.5,length(p)))*shine);}`,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const points = new T.Points(g, mat);
    points.frustumCulled = false;
    return points;
  }
  stream(x, z) {
    for (const c of this.cells) {
      const d = Math.hypot(x - c[1], z - c[2]);
      if (d < c[4] && !c[5]) {
        c[5] = c[3](this);
        c[5].name = c[0];
        this.scene.add(c[5]);
        this.reflections?.include(c[5]);
      }
      if (c[5]) c[5].visible = d < c[4] + 40;
      if (c[0] === 'forest') this.farForest.visible = !c[5]?.visible;
    }
  }
  setQuality(q) {
    this.quality = q;
    this.render.setQuality(q);
    this.materials.setQuality(q);
    this.particles.geometry.setDrawRange(0, PROFILES[q].particles);
    const n = PROFILES[q].shadow || 256;
    this.sun.shadow.mapSize.set(n, n);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.sun.castShadow = q !== 'low';
    this.render.gl.transmissionResolutionScale = q === 'high' ? 0.55 : 0.3;
  }
  draw(seconds) {
    this.reflections.update();
    this.render.draw(seconds);
  }
  setLight(preset, snap = false) {
    this.preset = preset;
    if (preset !== 'cycle') this.target = palettes[preset];
    else this.target = palettes.day;
    if (snap) this.lightUpdate(1);
  }
  lightUpdate(f) {
    const t = this.target,
      u = this.materials.shared;
    u.uNight.value += (t.night - u.uNight.value) * f;
    u.uWarm.value += (t.warm - u.uWarm.value) * f;
    u.uFog.value.lerp(this.tint.set(t.fog), f);
    this.scene.fog.color.copy(u.uFog.value);
    this.sun.color.lerp(this.tint.set(t.sun), f);
    this.sun.intensity += (t.strength - this.sun.intensity) * f;
    this.hemi.intensity = 0.94 - u.uNight.value * 0.78;
    this.scene.environmentIntensity = 0.81 - u.uNight.value * 0.69;
    if (this.probedMaterials)
      for (const m of this.probedMaterials) m.envMapIntensity = 0.88 - u.uNight.value * 0.73;
  }
  update(dt) {
    this.time += dt;
    const p = this.camera.position;
    this.materials.shared.uTime.value = this.time;
    this.particles.position.set(p.x, p.y - 1, p.z);
    if (this.preset === 'cycle')
      this.target = [palettes.day, palettes.sunset, palettes.night, palettes.sunset][
        Math.floor(this.time / 55) % 4
      ];
    this.lightUpdate(1 - Math.exp(-dt * (this.preset === 'cycle' ? 0.095 : 2.6)));
    if (this.time - this.lastRegionCheck > 0.4) {
      this.stream(p.x, p.z);
      this.lastRegionCheck = this.time;
      const lightY = 91 - this.materials.shared.uWarm.value * 35;
      if (
        Math.hypot(this.sun.target.position.x - p.x, this.sun.target.position.z - (p.z - 25)) > 3 ||
        Math.abs(this.sun.position.y - lightY) > 0.6
      ) {
        this.sun.target.position.set(p.x, 2, p.z - 25);
        this.sun.position.set(p.x + 133, lightY, p.z - 140);
        this.render.gl.shadowMap.needsUpdate = true;
      }
    }
    const below = p.y < 0 && !insideGallery(p.x, p.y, p.z);
    document.body.classList.toggle('submerged', below);
    this.scene.fog.density = below ? 0.033 : 0.00145;
    if (below) this.scene.fog.color.set('#3f8c93');
  }
  dispose() {
    const geometries = new Set(),
      materials = new Set();
    this.scene.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.material) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
      }
      if (o.isInstancedMesh) o.dispose();
    });
    geometries.forEach((g) => {
      if (!Object.values(primitives).includes(g)) g.dispose();
    });
    materials.forEach((m) => {
      m.map?.dispose();
      m.dispose();
    });
    this.sun.shadow.dispose();
    this.reflections?.dispose();
    this.bakedProbe?.dispose();
    this.cityProbe?.dispose();
    this.localEnvironment?.dispose();
    this.ocean.dispose();
    this.assets.dispose();
    this.render.dispose();
  }
}
