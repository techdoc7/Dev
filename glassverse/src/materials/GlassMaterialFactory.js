import * as T from 'three';
import {
  surfaceVert,
  facadeFrag,
  terrainFrag,
  promenadeFrag,
  quartzVert,
  quartzFrag,
} from './shaders.js';

export class GlassMaterialFactory {
  constructor(sky, quality) {
    this.shared = {
      uSky: { value: sky },
      uTime: { value: 0 },
      uNight: { value: 0 },
      uWarm: { value: 0 },
      uTurn: { value: -0.94 },
      uFog: { value: new T.Color('#a2b6bd') },
    };
    this.mirror = {
      tMirror: { value: sky },
      uMirror: { value: new T.Matrix4() },
      uReflect: { value: 0 },
    };
    this.items = [];
    this.transmissive = [];
    const make = (color, options = {}) => {
      const m = new T.MeshPhysicalMaterial({
        color,
        roughness: 0.12,
        metalness: 0.13,
        ior: 1.49,
        envMapIntensity: 1.1,
        clearcoat: 0.7,
        clearcoatRoughness: 0.1,
        ...options,
      });
      this.items.push(m);
      return m;
    };
    this.clear = make('#c0eee8', {
      transparent: true,
      opacity: 0.29,
      roughness: 0.03,
      depthWrite: false,
      side: T.DoubleSide,
    });
    this.frosted = make('#b0cfce', {
      roughness: 0.49,
      clearcoat: 0.22,
      metalness: 0.09,
      flatShading: true,
    });
    this.crystal = make('#80bdc0', { flatShading: true, metalness: 0.34, roughness: 0.07 });
    this.iridescent = make('#b0c9db', {
      iridescence: 0.68,
      iridescenceIOR: 1.32,
      iridescenceThicknessRange: [110, 290],
      metalness: 0.25,
      flatShading: true,
    });
    this.amber = make('#cfb784', { roughness: 0.17, metalness: 0.3 });
    this.violet = make('#a89cbe', { flatShading: true, metalness: 0.25 });
    this.silver = make('#c2d2ce', { metalness: 0.59, roughness: 0.21 });
    this.dark = make('#345655', { roughness: 0.27, metalness: 0.48 });
    this.leaf = make('#a6cebe', {
      transparent: true,
      opacity: 0.73,
      depthWrite: false,
      flatShading: true,
      roughness: 0.16,
    });
    this.textured = make('#81a5a4', { roughness: 0.27, metalness: 0.18 });
    this.textured.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor += .035*sin(vViewPosition.x*37.0+sin(vViewPosition.y*71.0));',
      );
    };
    this.lens = make('#d2f3e7', {
      thickness: 1.3,
      attenuationColor: new T.Color('#8fccc4'),
      attenuationDistance: 6,
      dispersion: 0.16,
      roughness: 0.05,
    });
    this.transmissive.push(this.lens);
    this.setQuality(quality);
    this.probe = { uCityProbe: { value: null }, uProbeReady: { value: 0 } };
    this.quartz = new T.ShaderMaterial({
      uniforms: { ...this.shared, ...this.probe },
      vertexShader: quartzVert,
      fragmentShader: quartzFrag,
      transparent: true,
    });
    this.items.push(this.quartz);
    this.facade = this.shader(facadeFrag, { uAlpha: { value: 1 }, ...this.probe });
    this.veil = this.shader(
      facadeFrag,
      { uAlpha: { value: 0.69 }, ...this.probe },
      { transparent: true, depthWrite: false },
    );
    this.terrain = this.shader(terrainFrag);
    this.deck = this.shader(promenadeFrag, this.mirror);
    this.edge = new T.MeshStandardMaterial({
      color: '#d4e4dc',
      metalness: 0.37,
      roughness: 0.21,
      emissive: '#91beb1',
      emissiveIntensity: 0.12,
    });
    this.items.push(this.edge);
    this.leaf.onBeforeCompile = (s) => {
      s.uniforms.uWind = this.shared.uTime;
      s.vertexShader = 'uniform float uWind;\n' + s.vertexShader;
      s.vertexShader = s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n#ifdef USE_INSTANCING\ntransformed.x += .045*sin(uWind*1.1+instanceMatrix[3].x*.4)*position.y;\n#endif',
      );
    };
  }
  shader(fragmentShader, uniforms = {}, props = {}) {
    const m = new T.ShaderMaterial({
      uniforms: { ...this.shared, ...uniforms },
      vertexShader: surfaceVert,
      fragmentShader,
      vertexColors: true,
      side: T.DoubleSide,
      ...props,
    });
    this.items.push(m);
    return m;
  }
  setQuality(profile) {
    for (const m of this.items) {
      if (!m.isMeshPhysicalMaterial) continue;
      m.userData.clearCoat ??= m.clearcoat;
      m.userData.iridescent ??= m.iridescence;
      m.clearcoat = profile === 'low' ? 0 : m.userData.clearCoat;
      m.iridescence = profile === 'low' ? 0 : m.userData.iridescent;
    }
    for (const m of this.transmissive) {
      const optical = profile === 'high';
      m.transmission = optical ? 0.93 : 0;
      m.transparent = !optical;
      m.opacity = optical ? 1 : 0.66;
      m.depthWrite = optical;
      m.needsUpdate = true;
    }
  }
  dispose() {
    this.items.forEach((m) => m.dispose());
  }
}
