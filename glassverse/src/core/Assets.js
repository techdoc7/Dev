import * as T from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export class Assets {
  constructor(renderer) {
    this.renderer = renderer;
    this.pmrem = new T.PMREMGenerator(renderer);
    this.models = new GLTFLoader();
    this.cache = new Map();
  }
  async sky(scene) {
    let texture;
    try {
      texture = await new RGBELoader().loadAsync('/assets/hdris/sky.hdr');
    } catch {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const g = c.getContext('2d');
      const shade = g.createLinearGradient(0, 0, 0, 256);
      [
        [0, '#618d9d'],
        [0.47, '#d7dee0'],
        [0.53, '#819c9d'],
        [1, '#315256'],
      ].forEach(([p, v]) => shade.addColorStop(p, v));
      g.fillStyle = shade;
      g.fillRect(0, 0, 512, 256);
      g.fillStyle = '#fff2ce';
      g.fillRect(186, 84, 13, 12);
      texture = new T.CanvasTexture(c);
      texture.colorSpace = T.SRGBColorSpace;
    }
    texture.mapping = T.EquirectangularReflectionMapping;
    this.texture = texture;
    this.probe = this.pmrem.fromEquirectangular(texture);
    scene.environment = this.probe.texture;
    return texture;
  }
  async model(url, fallback) {
    if (!this.cache.has(url))
      this.cache.set(
        url,
        this.models
          .loadAsync(url)
          .then((g) => g.scene)
          .catch(() => fallback()),
      );
    return (await this.cache.get(url)).clone(true);
  }
  async cityProbe() {
    try {
      const response = await fetch('/assets/hdris/city-probe.f16.gz');
      if (!response.ok) return null;
      let buffer = await response.arrayBuffer();
      const header = new Uint8Array(buffer, 0, 2);
      if (header[0] === 0x1f && header[1] === 0x8b) {
        if (!('DecompressionStream' in globalThis)) return null;
        buffer = await new Response(
          new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer();
      }
      const pixels = 128 * 128 * 4;
      if (buffer.byteLength !== pixels * 6 * 2) return null;
      const faces = Array.from(
        { length: 6 },
        (_, face) =>
          new T.DataTexture(
            new Uint16Array(buffer, face * pixels * 2, pixels),
            128,
            128,
            T.RGBAFormat,
            T.HalfFloatType,
          ),
      );
      const cube = new T.CubeTexture(faces);
      cube.type = T.HalfFloatType;
      cube.generateMipmaps = true;
      cube.minFilter = T.LinearMipmapLinearFilter;
      cube.needsUpdate = true;
      return cube;
    } catch {
      return null;
    }
  }
  dispose() {
    this.probe?.dispose();
    this.texture?.dispose();
    this.pmrem.dispose();
    this.cache.clear();
  }
}
