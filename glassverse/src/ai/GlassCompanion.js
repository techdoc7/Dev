import * as T from 'three';
import { primitives } from '../core/geometry.js';

export class GlassCompanion {
  constructor(world) {
    const m = world.materials;
    this.group = new T.Group();
    this.shell = new T.Mesh(primitives.leaf, m.clear);
    this.shell.scale.set(0.27, 0.56, 0.25);
    this.coreMat = new T.MeshPhysicalMaterial({
      color: '#ccecd0',
      emissive: '#90bac4',
      emissiveIntensity: 0.45,
      roughness: 0.07,
      metalness: 0.37,
      flatShading: true,
    });
    this.core = new T.Mesh(primitives.leaf, this.coreMat);
    this.core.scale.set(0.165, 0.43, 0.16);
    this.group.add(this.core, this.shell);
    this.group.scale.setScalar(0.69);
    const wire = new T.LineSegments(
      new T.EdgesGeometry(primitives.leaf),
      new T.LineBasicMaterial({ color: '#c6e6dc', transparent: true, opacity: 0.65 }),
    );
    wire.scale.copy(this.shell.scale);
    this.group.add(wire);
    this.orbit = new T.Group();
    for (let i = 0; i < 5; i++) {
      const o = new T.Mesh(primitives.pebble, m.iridescent);
      o.scale.setScalar(0.025 + i * 0.004);
      o.position.set(Math.cos(i * 1.256) * 0.42, Math.sin(i * 1.256) * 0.17, Math.sin(i * 1.256) * 0.34);
      this.orbit.add(o);
    }
    this.group.add(this.orbit);
    this.group.rotation.z = -0.13;
    this.target = new T.Vector3();
    this.camera = world.camera;
    this.initial = true;
    this.speaking = 0;
    world.scene.add(this.group);
  }
  react(region) {
    const t = {
      city: '#abdee0',
      forest: '#c5e6ab',
      palace: '#edcea1',
      mountains: '#c4d2f1',
      caves: '#c7aaef',
      ocean: '#90d1d5',
    };
    this.coreMat.color.set(t[region]);
  }
  update(dt, t, visible) {
    this.group.visible = visible;
    if (!visible) return;
    this.target
      .set(3.35, 1.02 + Math.sin(t * 1.4) * 0.105, -7.4)
      .applyQuaternion(this.camera.quaternion)
      .add(this.camera.position);
    if (this.initial) {
      this.group.position.copy(this.target);
      this.initial = false;
    }
    this.group.position.lerp(this.target, 1 - Math.exp(-dt * 3.6));
    this.group.rotation.y = t * 0.43;
    this.orbit.rotation.y = t * 0.83;
    this.orbit.rotation.z = Math.sin(t * 0.48) * 0.5;
    this.speaking = Math.max(0, this.speaking - dt);
    this.coreMat.emissiveIntensity = this.speaking ? 0.65 + Math.sin(t * 11) * 0.43 : 0.28;
  }
}
