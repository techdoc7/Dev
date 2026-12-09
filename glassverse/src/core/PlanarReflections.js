import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { segments } from '../environments/geography.js';
import { clamp, smooth, primitives } from './geometry.js';

const reflectionLayer = 1;
const localFront = new T.Vector3(0, 0, 1);
const resolution = { low: 320, medium: 544, high: 896 };

/** Blend adjoining deck tangents so a bridge joint never snaps the reflected horizon. */
export function deckPlaneAt(x, z, point, normal) {
  let weightSum = 0,
    height = 0,
    slopeX = 0,
    slopeZ = 0,
    nearest = Infinity;
  for (const segment of segments) {
    const { a, b, dx, dz, len } = segment;
    const along = ((x - a[0]) * dx + (z - a[2]) * dz) / (len * len);
    const t = clamp(along, 0, 1);
    const distance2 = (x - a[0] - t * dx) ** 2 + (z - a[2] - t * dz) ** 2;
    const weight = 1 / (2.5 + distance2) ** 2;
    const rise = b[1] - a[1];
    weightSum += weight;
    height += (a[1] + rise * along) * weight;
    slopeX += ((rise * dx) / (len * len)) * weight;
    slopeZ += ((rise * dz) / (len * len)) * weight;
    nearest = Math.min(nearest, distance2);
  }
  point.set(x, height / weightSum, z);
  normal.set(-slopeX / weightSum, 1, -slopeZ / weightSum).normalize();
  return Math.sqrt(nearest);
}

export class PlanarReflections {
  constructor(world) {
    this.world = world;
    this.ocean = world.ocean;
    this.deck = new Reflector(new T.PlaneGeometry(1, 1), {
      textureWidth: 1,
      textureHeight: 1,
      multisample: 0,
      clipBias: 0.003,
    });
    this.drawOcean = this.ocean.onBeforeRender.bind(this.ocean);
    // Both captures must finish before the main colour pass samples either surface.
    this.ocean.onBeforeRender = () => {};
    this.normal = new T.Vector3();
    this.inverseDeck = new T.Matrix4();
    this.lastView = new T.Matrix4();
    this.lastProjection = new T.Matrix4();
    this.lastCapture = -Infinity;
    this.lastLight = -1;
    this.include(world.scene);
    const anisotropy = Math.min(4, world.render.gl.capabilities.getMaxAnisotropy());
    for (const probe of [this.ocean, this.deck]) {
      probe.camera.layers.set(reflectionLayer);
      const texture = probe.getRenderTarget().texture;
      texture.generateMipmaps = true;
      texture.minFilter = T.LinearMipmapLinearFilter;
      texture.magFilter = T.LinearFilter;
      texture.anisotropy = anisotropy;
    }
  }

  include(group) {
    const lens = this.world.materials.lens;
    group.traverse((object) => {
      // Tiny canopy leaves, particles and focal transmission need no second optical pass.
      if (object.userData.mainViewOnly || object.isPoints || object.isSprite || object.material === lens)
        return;
      if (object.isInstancedMesh && object.geometry === primitives.leaf && object.count > 1500) return;
      object.layers.enable(reflectionLayer);
    });
    this.lastCapture = -Infinity;
  }

  resize() {
    const { quality, render } = this.world;
    const canvas = render.gl.domElement;
    const scale = Math.min(1, resolution[quality] / Math.max(canvas.width, canvas.height));
    const width = Math.max(1, Math.round(canvas.width * scale));
    const height = Math.max(1, Math.round(canvas.height * scale));
    const target = this.deck.getRenderTarget();
    if (target.width === width && target.height === height) return;
    target.setSize(width, height);
    this.ocean.getRenderTarget().setSize(width, height);
    this.lastCapture = -Infinity;
  }

  update() {
    const { camera, scene, render, materials, time } = this.world;
    this.resize();
    const moving =
      !this.lastView.equals(camera.matrixWorld) || !this.lastProjection.equals(camera.projectionMatrix);
    const light = materials.shared.uNight.value + materials.shared.uWarm.value;
    if (!moving && time - this.lastCapture < 0.18 && Math.abs(light - this.lastLight) < 0.012) return;
    this.lastView.copy(camera.matrixWorld);
    this.lastProjection.copy(camera.projectionMatrix);
    this.lastCapture = time;
    this.lastLight = light;

    const distance = deckPlaneAt(camera.position.x, camera.position.z, this.deck.position, this.normal);
    this.deck.quaternion.setFromUnitVectors(localFront, this.normal);
    this.deck.updateMatrixWorld();
    const aboveDeck = camera.position.y > this.deck.position.y + 0.04;
    const deckStrength = aboveDeck ? 1 - smooth(90, 175, distance) : 0;
    const oceanUniforms = this.ocean.material.uniforms;
    const visible = this.ocean.visible;
    const deckVisible = materials.deck.visible;
    materials.deck.visible = false;
    try {
      if (camera.position.y > 0.04) {
        this.drawOcean(render.gl, scene, camera);
        oceanUniforms.uReflect.value = 1;
      } else oceanUniforms.uReflect.value = 0;
      this.ocean.visible = false;
      if (deckStrength > 0) {
        this.deck.onBeforeRender(render.gl, scene, camera);
        this.inverseDeck.copy(this.deck.matrixWorld).invert();
        materials.mirror.uMirror.value
          .copy(this.deck.material.uniforms.textureMatrix.value)
          .multiply(this.inverseDeck);
        materials.mirror.tMirror.value = this.deck.getRenderTarget().texture;
      }
      materials.mirror.uReflect.value = deckStrength;
    } finally {
      materials.deck.visible = deckVisible;
      this.ocean.visible = visible;
    }
  }

  dispose() {
    this.deck.geometry.dispose();
    this.deck.dispose();
  }
}
