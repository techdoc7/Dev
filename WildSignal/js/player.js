import * as T from 'three';
import { ground, clamp } from './land.js';
export class Player {
  constructor(camera, obstacles, settings) {
    this.camera = camera;
    this.obstacles = obstacles;
    this.settings = settings;
    this.p = new T.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.keys = new Set();
    this.vel = new T.Vector3();
    this.vy = 0;
    this.grounded = true;
    this.phase = 0;
    this.step = 0;
    this.reset();
  }
  reset(saved) {
    const [x, z, a] = saved || [7, 76, 0];
    this.p.set(clamp(x, -145, 145), 0, clamp(z, -144, 145));
    this.p.y = ground(this.p.x, this.p.z);
    this.yaw = a;
    this.pitch = -0.045;
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.grounded = true;
    this.sync();
  }
  look(dx, dy) {
    this.yaw -= dx * 0.0018 * this.settings.sensitivity;
    this.pitch = clamp(this.pitch - dy * 0.0018 * this.settings.sensitivity, -1.43, 1.43);
  }
  jump() {
    if (this.grounded) {
      this.vy = 6.2;
      this.grounded = false;
    }
  }
  clear() {
    this.keys.clear();
    this.vel.set(0, 0, 0);
  }
  sync() {
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.camera.position.copy(this.p);
    this.camera.position.y += 1.78 + Math.sin(this.phase) * Math.min(0.036, this.vel.length() * 0.005);
  }
  update(dt, audio) {
    const k = this.keys,
      forward = Number(k.has('KeyW') || k.has('ArrowUp')) - Number(k.has('KeyS') || k.has('ArrowDown')),
      right = Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft')),
      len = Math.hypot(right, forward) || 1,
      speed = (k.has('ShiftLeft') || k.has('ShiftRight') ? 9 : 5.2) * (this.p.y < 0 ? 0.6 : 1);
    const dx = ((right * Math.cos(this.yaw) - forward * Math.sin(this.yaw)) / len) * speed,
      dz = ((-right * Math.sin(this.yaw) - forward * Math.cos(this.yaw)) / len) * speed;
    this.vel.x = T.MathUtils.damp(this.vel.x, dx, 10, dt);
    this.vel.z = T.MathUtils.damp(this.vel.z, dz, 10, dt);
    for (const axis of ['x', 'z']) {
      let x = this.p.x,
        z = this.p.z;
      if (axis === 'x') x = clamp(x + this.vel.x * dt, -145, 145);
      else z = clamp(z + this.vel.z * dt, -144, 145);
      const floor = ground(x, z);
      if (!this.obstacles.hit(x, z, this.p.y + 0.08) && floor - this.p.y < 0.8) {
        this.p.x = x;
        this.p.z = z;
      }
    }
    const floor = ground(this.p.x, this.p.z);
    if (this.p.y > floor + 0.08) this.grounded = false;
    this.vy -= 17 * dt;
    this.p.y += this.vy * dt;
    if (this.p.y <= floor) {
      this.p.y = floor;
      this.vy = 0;
      this.grounded = true;
    }
    const distance = this.vel.length() * dt;
    this.phase += distance * 2.25;
    this.step += this.grounded ? distance : 0;
    if (this.step > 2.2) {
      audio.footstep(this.p.y < 0.2);
      this.step = 0;
    }
    this.sync();
  }
}
