import * as T from 'three';
import { SPAWN } from '../../shared/world.js';
import { clamp } from '../core/geometry.js';
import { insideGallery } from '../environments/geography.js';

export class PlayerController {
  constructor(camera, collision, canvas, settings) {
    Object.assign(this, { camera, collision, canvas, settings });
    this.position = new T.Vector3(SPAWN.x, collision.floor(SPAWN.x, SPAWN.z), SPAWN.z);
    this.yaw = 0;
    this.pitch = 0.077;
    this.targetYaw = 0;
    this.targetPitch = 0.077;
    this.velocity = new T.Vector3();
    this.keys = new Set();
    this.touch = new T.Vector2();
    this.grounded = true;
    this.active = true;
    this.focused = false;
    this.walkPhase = 0;
    this.eye = 1.78;
    this.controller = new AbortController();
    const on = (obj, event, fn, opts = {}) =>
      obj.addEventListener(event, fn, { ...opts, signal: this.controller.signal });
    on(document, 'pointerlockchange', () => {
      this.focused = document.pointerLockElement === canvas;
      this.keys.clear();
      document.body.classList.toggle('engaged', this.focused);
    });
    on(document, 'pointerlockerror', () => {
      this.dragMode = true;
      document.body.classList.add('drag-mode');
    });
    on(window, 'keydown', (e) => {
      if (
        !this.active ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.target.matches('input,textarea,select,button')
      )
        return;
      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ShiftLeft',
          'ShiftRight',
          'Space',
          'KeyX',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
        ].includes(e.code)
      ) {
        e.preventDefault();
        this.keys.add(e.code);
        if (e.code === 'Space' && !e.repeat) this.jump();
      }
    });
    on(window, 'keyup', (e) => this.keys.delete(e.code));
    on(window, 'blur', () => this.clear());
    on(document, 'mousemove', (e) => {
      if (this.focused && this.active) this.look(e.movementX, e.movementY);
    });
    let touchId = null,
      lx = 0,
      ly = 0;
    on(canvas, 'pointerdown', (e) => {
      if (!this.active) return;
      if (e.pointerType === 'touch' || this.dragMode) {
        touchId = e.pointerId;
        lx = e.clientX;
        ly = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      }
    });
    on(canvas, 'pointermove', (e) => {
      if (e.pointerId === touchId && this.active) {
        this.look(e.clientX - lx, e.clientY - ly, e.pointerType === 'touch' ? 1.65 : 1);
        lx = e.clientX;
        ly = e.clientY;
      }
    });
    on(canvas, 'lostpointercapture', () => (touchId = null));
    this.syncCamera(0);
  }
  async engage() {
    if (!this.active || matchMedia('(pointer: coarse)').matches) return;
    try {
      if (!this.canvas.requestPointerLock) throw Error();
      await this.canvas.requestPointerLock();
    } catch {
      this.dragMode = true;
      document.body.classList.add('drag-mode');
    }
  }
  release() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.clear();
  }
  clear() {
    this.keys.clear();
    this.touch.set(0, 0);
    this.velocity.x = this.velocity.z = 0;
  }
  look(dx, dy, m = 1) {
    const s = this.settings.sensitivity * 0.002 * m;
    this.targetYaw -= dx * s;
    this.targetPitch = clamp(this.targetPitch - dy * s, -1.44, 1.44);
  }
  jump() {
    if (this.grounded) {
      this.velocity.y = 6.15;
      this.grounded = false;
    } else if (this.position.y < 0) this.velocity.y = 3.7;
  }
  syncCamera(bob) {
    this.camera.position.copy(this.position);
    this.camera.position.y += this.eye + bob;
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
  update(dt) {
    if (!this.active) return;
    const blend = 1 - Math.exp(-dt * 17);
    this.yaw += (this.targetYaw - this.yaw) * blend;
    this.pitch += (this.targetPitch - this.pitch) * blend;
    const key = (a, b) => Number(this.keys.has(a) || this.keys.has(b));
    let forward = key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown') + this.touch.y,
      side = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') + this.touch.x;
    const len = Math.max(1, Math.hypot(forward, side));
    forward /= len;
    side /= len;
    const wet =
        this.position.y < -0.25 && !insideGallery(this.position.x, this.position.y, this.position.z),
      speed =
        this.settings.speed *
        (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.95 : 1) *
        (wet ? 0.66 : 1);
    const dx = (-Math.sin(this.yaw) * forward + Math.cos(this.yaw) * side) * speed,
      dz = (-Math.cos(this.yaw) * forward - Math.sin(this.yaw) * side) * speed;
    this.velocity.x += (dx - this.velocity.x) * blend;
    this.velocity.z += (dz - this.velocity.z) * blend;
    const previousX = this.position.x,
      previousZ = this.position.z;
    this.collision.move(this.position, this.velocity.x * dt, this.velocity.z * dt);
    if (wet) {
      const dive = this.keys.has('KeyX')
        ? -2.8
        : this.keys.has('Space')
          ? 3.8
          : forward * Math.sin(this.pitch) * speed;
      this.velocity.y += (dive - this.velocity.y) * (1 - Math.exp(-dt * 3));
    } else this.velocity.y = Math.max(-23, this.velocity.y - 18 * dt);
    this.position.y += this.velocity.y * dt;
    const floor = this.collision.floor(this.position.x, this.position.z, this.position.y + 2.1);
    if (this.position.y <= floor + 0.055) {
      this.position.y = floor;
      this.velocity.y = 0;
      this.grounded = true;
    } else this.grounded = false;
    this.moving =
      Math.hypot(this.position.x - previousX, this.position.z - previousZ) / Math.max(dt, 0.001);
    this.walkPhase += this.moving * dt * 1.82;
    this.syncCamera(this.grounded ? Math.sin(this.walkPhase) * Math.min(0.028, this.moving * 0.004) : 0);
  }
  dispose() {
    this.release();
    this.controller.abort();
  }
}
