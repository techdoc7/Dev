import * as T from 'three';
import gsap from 'gsap';

const shots = [
  {
    name: 'Meridian skyline',
    at: [0, 49, -114],
    path: [
      [89, 39, 81],
      [51, 48, 49],
      [-14, 51, 34],
      [-77, 44, 34],
    ],
  },
  {
    name: 'Through the glasswood',
    at: [-211, 12, -160],
    path: [
      [-150, 22, -101],
      [-174, 18, -117],
      [-205, 20, -113],
      [-238, 25, -124],
    ],
  },
  {
    name: 'The tidal shelf',
    at: [4, 3, 222],
    path: [
      [75, 20, 250],
      [54, 13, 267],
      [20, 14, 279],
      [-26, 21, 270],
    ],
  },
  {
    name: 'Above the watershed',
    at: [-135, 52, -444],
    path: [
      [-54, 57, -308],
      [-92, 69, -315],
      [-152, 80, -307],
      [-190, 72, -338],
    ],
  },
  {
    name: 'The luminous court',
    at: [176, 24, -237],
    path: [
      [227, 33, -164],
      [201, 29, -170],
      [166, 25, -166],
      [131, 34, -184],
    ],
  },
];
export class CinematicCamera {
  constructor(camera, player, onMode) {
    this.camera = camera;
    this.player = player;
    this.onMode = onMode;
    this.mode = 'first-person';
    this.index = 0;
    this.cursor = { t: 0 };
    this.look = new T.Vector3();
    this.point = new T.Vector3();
    this.helper = new T.PerspectiveCamera();
    this.curves = shots.map((s) => new T.CatmullRomCurve3(s.path.map((p) => new T.Vector3(...p))));
  }
  set(mode) {
    if (mode === this.mode) return;
    this.tween?.kill();
    this.mode = mode;
    this.onMode(mode);
    this.player.release();
    this.player.active = false;
    if (mode === 'cinematic') {
      this.startShot(0);
      return;
    }
    const end = this.player.position.clone();
    end.y += this.player.eye;
    this.helper.rotation.set(this.player.pitch, this.player.yaw, 0, 'YXZ');
    this.transition(end, this.helper.quaternion, 1.3, () => {
      this.player.active = !document.body.classList.contains('panel-open');
      this.player.syncCamera(0);
    });
  }
  transition(pos, quat, duration, done) {
    const p = this.camera.position.clone(),
      q = this.camera.quaternion.clone(),
      t = { v: 0 },
      target = quat.clone();
    this.transitioning = true;
    this.tween = gsap.to(t, {
      v: 1,
      duration,
      ease: 'power2.inOut',
      onUpdate: () => {
        this.camera.position.lerpVectors(p, pos, t.v);
        this.camera.quaternion.slerpQuaternions(q, target, t.v);
      },
      onComplete: () => {
        this.transitioning = false;
        done?.();
      },
    });
  }
  startShot(i) {
    this.index = i % shots.length;
    const s = shots[this.index];
    this.cursor.t = 0;
    const p = this.curves[this.index].getPoint(0);
    this.helper.position.copy(p);
    this.helper.lookAt(...s.at);
    this.transition(p, this.helper.quaternion, 2.7);
  }
  update(dt, speed) {
    if (this.mode !== 'cinematic' || this.transitioning) return;
    this.cursor.t += (dt * speed) / 22;
    if (this.cursor.t >= 1) {
      this.startShot(this.index + 1);
      return;
    }
    this.curves[this.index].getPointAt(this.cursor.t, this.point);
    this.camera.position.copy(this.point);
    this.look.fromArray(shots[this.index].at);
    this.camera.lookAt(this.look);
  }
  pause(paused) {
    if (this.tween) this.tween.paused(paused);
  }
  dispose() {
    this.tween?.kill();
  }
}
