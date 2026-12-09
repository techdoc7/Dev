import * as T from 'three';
import { DISCOVERIES } from '../../shared/world.js';
import { primitives, TAU, random } from '../core/geometry.js';

export function readLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('glassverse.' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function saveLocal(key, value) {
  try {
    localStorage.setItem('glassverse.' + key, JSON.stringify(value));
  } catch {
    /* Exploration still works without persistent browser storage. */
  }
}
function specimen(d, m) {
  const g = new T.Group();
  const part = (shape, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    const o = new T.Mesh(primitives[shape], mat);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.rotation.set(rx, ry, rz);
    g.add(o);
    return o;
  };
  if (d.shape === 'moth') {
    part('leaf', m.dark, 0, 0, 0, 0.066, 0.45, 0.06);
    for (const s of [-1, 1]) {
      part('leaf', m.iridescent, s * 0.29, 0.16, 0, 0.24, 0.41, 0.055, 0, s * 0.2, -s * 0.65);
      part('leaf', m.lens, s * 0.19, -0.18, 0, 0.17, 0.26, 0.045, 0, 0, s * 0.74);
    }
  } else if (d.shape === 'flower') {
    part('rod', m.crystal, 0, -0.32, 0, 0.04, 0.73, 0.04);
    for (let k = 0; k < 7; k++) {
      const a = (k * TAU) / 7;
      part(
        'leaf',
        m.iridescent,
        Math.cos(a) * 0.19,
        0.05,
        Math.sin(a) * 0.19,
        0.17,
        0.39,
        0.105,
        Math.sin(a) * 0.72,
        a,
        -Math.cos(a) * 0.72,
      );
    }
    part('pebble', m.amber, 0, 0.18, 0, 0.12, 0.12, 0.12);
  } else if (d.shape === 'ring' || d.shape === 'lyre') {
    part('ring', m.amber, 0, 0.03, 0, 0.5, 0.59, 0.53);
    part('ring', m.lens, 0, 0.01, 0, 0.38, 0.46, 0.4, 0.23, 0.35);
    if (d.shape === 'lyre') {
      for (let i = -2; i < 3; i++)
        part('rod', m.silver, i * 0.103, 0, 0, 0.009, 1 - Math.abs(i) * 0.09, 0.009);
    } else part('leaf', m.crystal, 0, 0, 0, 0.14, 0.26, 0.15);
  } else if (d.shape === 'mushroom') {
    part('rod', m.crystal, 0, -0.12, 0, 0.14, 0.65, 0.14);
    part('sphere', m.lens, 0, 0.2, 0, 0.5, 0.22, 0.5);
    part('sphere', m.violet, 0, 0.18, 0, 0.42, 0.16, 0.42);
  } else if (d.shape === 'book') {
    for (let k = 0; k < 6; k++)
      part(
        'box',
        k % 2 ? m.clear : m.iridescent,
        0,
        k * 0.045 - 0.18,
        0,
        0.78,
        0.032,
        0.51,
        0.23,
        k * 0.033,
      );
  } else if (d.shape === 'city') {
    const r = random(244);
    for (let k = 0; k < 15; k++) {
      const x = (r() - 0.5) * 0.8,
        z = (r() - 0.5) * 0.7;
      part('shard', k % 3 ? m.crystal : m.amber, x, -0.44, z, 0.078, 0.3 + r() * 0.62, 0.085);
    }
    part('disc', m.silver, 0, -0.45, 0, 0.57, 0.06, 0.57);
  } else if (d.shape === 'pearl') {
    part('sphere', m.lens, 0, 0, 0, 0.43, 0.43, 0.43);
    part('pebble', m.iridescent, 0, 0, 0, 0.29, 0.29, 0.29);
  } else {
    part('leaf', m.lens, 0, 0.02, 0, 0.3, 0.68, 0.28);
    part('leaf', m.iridescent, 0, 0, 0, 0.19, 0.52, 0.18, 0, 0.25);
    part('ring', m.amber, 0, -0.12, 0, 0.37, 0.37, 0.37, 1.19, 0.23);
  }
  return g;
}
export class Discoveries {
  constructor(world, onExamine) {
    this.world = world;
    this.onExamine = onExamine;
    this.ray = new T.Raycaster();
    this.center = new T.Vector2();
    this.near = [];
    this.hits = [];
    const saved = readLocal('discoveries', []);
    this.found = new Set(
      (Array.isArray(saved) ? saved : []).filter((id) => DISCOVERIES.some((d) => d.id === id)),
    );
    this.entries = [];
    for (const d of DISCOVERIES) {
      const obj = specimen(d, world.materials),
        root = new T.Group(),
        y = world.collision.floor(d.x, d.z);
      root.position.set(d.x, y, d.z);
      const pedestal = new T.Mesh(primitives.column, world.materials.textured);
      pedestal.position.y = 0.22;
      pedestal.scale.set(0.46, 0.44, 0.46);
      root.add(pedestal, obj);
      obj.position.y = 1.19;
      root.userData.id = d.id;
      world.scene.add(root);
      obj.traverse((o) => {
        if (o.isMesh) o.userData.artifact = d;
      });
      this.entries.push({ d, root, obj });
    }
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d'),
      grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 31);
    grad.addColorStop(0, 'rgba(209,255,217,.65)');
    grad.addColorStop(1, 'rgba(207,250,227,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    this.glow = new T.Sprite(
      new T.SpriteMaterial({
        map: new T.CanvasTexture(c),
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    this.glow.scale.setScalar(2.4);
    this.glow.visible = false;
    world.scene.add(this.glow);
    const p = new Float32Array(48 * 3);
    this.burst = new T.Points(
      new T.BufferGeometry(),
      new T.PointsMaterial({ color: '#e3ffd7', size: 0.065, transparent: true, depthWrite: false }),
    );
    this.burst.geometry.setAttribute('position', new T.BufferAttribute(p, 3));
    this.burst.visible = false;
    this.burstAge = 5;
    this.speeds = Float32Array.from(p, () => Math.random() * 2 - 1);
    world.scene.add(this.burst);
  }
  update(dt, t, allow) {
    const cam = this.world.camera,
      cp = cam.position;
    this.near.length = 0;
    for (const e of this.entries) {
      const dist = e.root.position.distanceToSquared(cp);
      e.root.visible = dist < 100 * 100;
      if (!e.root.visible) continue;
      e.obj.rotation.y = t * 0.32 + Number(e.d.number);
      e.obj.position.y = 1.19 + Math.sin(t * 1.25 + Number(e.d.number)) * 0.07;
      if (e.d.shape === 'flower') e.obj.rotation.z = Math.sin(t * 2.3) * 0.045 + (dist < 12 ? 0.19 : 0);
      if (dist < 49 && allow) {
        e.root.updateMatrixWorld(true);
        this.near.push(e.obj);
      }
    }
    this.target = null;
    if (this.near.length) {
      this.ray.setFromCamera(this.center, cam);
      this.ray.far = 5.8;
      this.hits.length = 0;
      this.ray.intersectObjects(this.near, true, this.hits);
      const hit = this.hits[0];
      if (hit) {
        let visible = true;
        const dir = this.ray.ray.direction;
        for (let d = 0.4; d < hit.distance - 0.15; d += 0.4) {
          if (
            this.world.collision.blocked(
              cp.x + dir.x * d,
              cp.y + dir.y * d,
              cp.z + dir.z * d,
              0.025,
              0.05,
            )
          ) {
            visible = false;
            break;
          }
        }
        if (visible) this.target = hit.object.userData.artifact;
      }
    }
    this.glow.visible = !!this.target;
    if (this.target) {
      const e = this.entries.find((e) => e.d === this.target);
      this.glow.position.copy(e.root.position);
      this.glow.position.y += 1.2;
    }
    if (this.burstAge < 1.4) {
      this.burstAge += dt;
      const attr = this.burst.geometry.attributes.position;
      for (let i = 0; i < attr.array.length; i += 3) {
        attr.array[i] = this.speeds[i] * this.burstAge * 1.6;
        attr.array[i + 1] = this.speeds[i + 1] * this.burstAge + this.burstAge * 0.8;
        attr.array[i + 2] = this.speeds[i + 2] * this.burstAge * 1.6;
      }
      attr.needsUpdate = true;
      this.burst.material.opacity = Math.max(0, 1 - this.burstAge / 1.4);
    } else this.burst.visible = false;
  }
  examine() {
    if (!this.target) return false;
    const d = this.target,
      fresh = !this.found.has(d.id);
    if (fresh) {
      this.found.add(d.id);
      saveLocal('discoveries', [...this.found]);
      this.burstAge = 0;
      this.burst.visible = true;
      this.burst.position.copy(this.glow.position);
    }
    this.onExamine(d, fresh);
    return true;
  }
}
