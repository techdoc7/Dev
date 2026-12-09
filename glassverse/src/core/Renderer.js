import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Fixed sampling positions keep the edge filter stable on integrated WebGL drivers.
const edgeFilter = {
  uniforms: { tDiffuse: { value: null }, resolution: { value: new T.Vector2() } },
  vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 resolution;varying vec2 vUv;
    void main(){
      vec3 center=texture2D(tDiffuse,vUv).rgb;
      vec3 weights=vec3(.299,.587,.114);vec2 pixel=resolution;
      float nw=dot(texture2D(tDiffuse,vUv-pixel).rgb,weights);
      float se=dot(texture2D(tDiffuse,vUv+pixel).rgb,weights);
      float ne=dot(texture2D(tDiffuse,vUv+vec2(pixel.x,-pixel.y)).rgb,weights);
      float sw=dot(texture2D(tDiffuse,vUv+vec2(-pixel.x,pixel.y)).rgb,weights);
      vec2 edge=vec2(sw+se-nw-ne,nw+sw-ne-se);
      float reduction=max(.03125*(nw+se+ne+sw),.008);
      edge=clamp(edge/(min(abs(edge.x),abs(edge.y))+reduction),-6.,6.)*pixel;
      vec3 inner=.5*(texture2D(tDiffuse,vUv-edge/6.).rgb+texture2D(tDiffuse,vUv+edge/6.).rgb);
      vec3 outer=.5*inner+.25*(texture2D(tDiffuse,vUv-edge*.5).rgb+texture2D(tDiffuse,vUv+edge*.5).rgb);
      float low=min(dot(center,weights),min(min(nw,se),min(ne,sw)));
      float high=max(dot(center,weights),max(max(nw,se),max(ne,sw)));
      float luma=dot(outer,weights);vec3 filtered=(luma<low||luma>high)?inner:outer;
      gl_FragColor=vec4(mix(center,filtered,smoothstep(.025,.095,high-low)),1.);
    }`,
};

export const PROFILES = {
  low: { dpr: 1, shadow: 0, particles: 110 },
  medium: { dpr: 1.45, shadow: 1024, particles: 320 },
  high: { dpr: 1.85, shadow: 2048, particles: 640 },
};
export class Renderer {
  constructor(canvas, scene, camera, quality) {
    this.gl = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.gl.toneMapping = T.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 0.94;
    this.gl.outputColorSpace = T.SRGBColorSpace;
    this.gl.shadowMap.type = T.PCFSoftShadowMap;
    this.gl.shadowMap.autoUpdate = false;
    this.camera = camera;
    this.scene = scene;
    this.composer = new EffectComposer(this.gl);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new T.Vector2(500, 280), 0.13, 0.45, 1.18);
    this.output = new OutputPass();
    this.aa = new ShaderPass(edgeFilter);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.output);
    this.composer.addPass(this.aa);
    this.setQuality(quality);
    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
  }
  setQuality(q) {
    this.quality = q;
    this.ratio = Math.min(devicePixelRatio || 1, PROFILES[q].dpr);
    this.ceiling = this.ratio;
    this.gl.shadowMap.enabled = q !== 'low';
    this.gl.shadowMap.needsUpdate = true;
    this.bloom.enabled = q === 'high';
    this.sum = 0;
    this.frames = 0;
    this.resize();
  }
  resize() {
    const w = window.innerWidth,
      h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.gl.setPixelRatio(this.ratio);
    this.gl.setSize(w, h, false);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(w, h);
    this.aa.uniforms.resolution.value.set(1 / (w * this.ratio), 1 / (h * this.ratio));
  }
  draw(seconds) {
    this.frames++;
    this.sum += Math.min(0.4, seconds);
    if (this.frames >= 75) {
      const avg = this.sum / this.frames;
      let r = this.ratio;
      if (avg > 0.04) r = Math.max(0.72, r - 0.12);
      else if (avg < 0.018) r = Math.min(this.ceiling, r + 0.08);
      if (Math.abs(r - this.ratio) > 0.01) {
        this.ratio = r;
        this.resize();
      }
      this.frames = this.sum = 0;
    }
    if (this.quality === 'high') this.composer.render();
    else this.gl.render(this.scene, this.camera);
  }
  dispose() {
    window.removeEventListener('resize', this.onResize);
    this.composer.passes.forEach((p) => p.dispose?.());
    this.composer.dispose();
    this.gl.dispose();
  }
}
