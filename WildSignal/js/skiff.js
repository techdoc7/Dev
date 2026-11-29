import * as T from 'three';
import { clamp, ground, height } from './land.js';

// Samples follow the hull rather than using a single circle at its centre.
const footprint = [
  [0, -2.6],
  [-0.66, -1.4],
  [0.66, -1.4],
  [-0.99, 0],
  [0, 0],
  [0.99, 0],
  [-0.66, 1.4],
  [0.66, 1.4],
  [0, 2.6],
];

export class SurveySkiff {
  constructor(hull, player, obstacles) {
    this.hull = hull;
    this.player = player;
    this.obstacles = obstacles;
    this.aboard = false;
    this.speed = 0;
    this.stroke = 0;
    this.effort = 0;
  }
  afloat(x, z, yaw) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    return footprint.every(([side, along]) => {
      const px = x + side * c + along * s,
        pz = z - side * s + along * c;
      const pier = Math.abs(px - 7) < 1.72 && pz > 52.65 && pz < 72;
      return !pier && height(px, pz) < -0.29 && !this.obstacles.hit(px, pz, -0.22, 0.13);
    });
  }
  restore(saved) {
    this.aboard = false;
    this.speed = this.effort = 0;
    const valid = saved && this.afloat(saved.x, saved.z, saved.heading);
    this.hull.position.set(valid ? saved.x : 11, 0.06, valid ? saved.z : 53);
    this.hull.rotation.set(0, valid ? saved.heading : 0.23, 0);
    if (saved?.aboard) this.board(!valid);
  }
  snapshot() {
    return {
      x: this.hull.position.x,
      z: this.hull.position.z,
      heading: this.hull.rotation.y,
      aboard: this.aboard,
    };
  }
  board(faceBow = true) {
    this.player.clear();
    this.player.vy = 0;
    this.aboard = true;
    if (faceBow) {
      this.player.yaw = this.hull.rotation.y;
      this.player.pitch = -0.12;
    }
    this.seat();
  }
  seat() {
    const p = this.player,
      h = this.hull;
    p.p.set(
      h.position.x + 0.93 * Math.sin(h.rotation.y),
      h.position.y - 0.31,
      h.position.z + 0.93 * Math.cos(h.rotation.y),
    );
    p.sync();
  }
  landing() {
    const { x, z } = this.hull.position;
    // The survey pier sits above deep water, so prefer its deck when alongside.
    const dx = clamp(x, 5.8, 8.2),
      dz = clamp(z, 53.3, 71.6);
    if (Math.hypot(dx - x, dz - z) <= 3.8) return [dx, dz, this.player.yaw];
    for (const radius of [1.65, 2.45, 3.3, 4.1]) {
      for (let i = 0; i < 24; i++) {
        const a = this.hull.rotation.y + (i * Math.PI) / 12;
        if (Math.abs(radius * Math.cos(a - this.hull.rotation.y)) < 1.25 && radius < 3) continue;
        const px = x + radius * Math.cos(a),
          pz = z - radius * Math.sin(a),
          y = height(px, pz);
        if (y >= -0.16 && y < 1.65 && ground(px, pz) < 2 && !this.obstacles.hit(px, pz, y + 0.08))
          return [px, pz, this.player.yaw];
      }
    }
    return null;
  }
  disembark() {
    const landing = this.landing();
    if (!landing) return false;
    this.aboard = false;
    this.speed = this.effort = 0;
    this.player.clear();
    this.player.reset(landing);
    return true;
  }
  drive(dt) {
    const h = this.hull,
      p = this.player,
      k = p.keys;
    const thrust = Number(k.has('KeyW') || k.has('ArrowUp')) - Number(k.has('KeyS') || k.has('ArrowDown'));
    const rudder = Number(k.has('KeyA') || k.has('ArrowLeft')) - Number(k.has('KeyD') || k.has('ArrowRight'));
    this.speed = T.MathUtils.damp(this.speed, thrust * (thrust < 0 ? 3 : 6.2), thrust ? 1.35 : 0.78, dt);
    this.effort = T.MathUtils.damp(this.effort, Math.max(Math.abs(thrust), Math.abs(rudder) * 0.65), 3, dt);
    this.stroke += dt * (thrust < 0 ? -1 : 1) * 3.2;
    const turn = rudder * dt * (0.86 + Math.abs(this.speed) * 0.035);
    const { x, z } = h.position;
    if (turn && this.afloat(x, z, h.rotation.y + turn)) {
      h.rotation.y += turn;
      p.yaw += turn;
    }
    if (Math.abs(this.speed) > 0.01) {
      const px = x - Math.sin(h.rotation.y) * this.speed * dt,
        pz = z - Math.cos(h.rotation.y) * this.speed * dt;
      if (this.afloat(px, pz, h.rotation.y)) h.position.set(px, h.position.y, pz);
      else this.speed = 0;
    }
    this.seat();
  }
}

// Deposit ripples in lake coordinates so the trail curves behind a turn and
// dies away where it was made, instead of rotating with the hull.
export function skiffWake(scene, sky) {
  const count = 40;
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1, 14, 3));
  const births = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage);
  for (let i = 0; i < count; i++) births.setW(i, -100);
  geometry.setAttribute('birth', births);
  geometry.instanceCount = count;
  const material = new T.ShaderMaterial({
    uniforms: { time: sky.time, day: sky.day },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 birth;uniform float time;varying vec2 v;varying float strength;
      void main(){
        v=uv;float age=max(0.,time-birth.w);strength=1.-smoothstep(.3,4.,age);
        float spread=min(age,4.);float side=uv.x*2.-1.;
        vec2 local=vec2(side*(.83+spread*.88), (1.-abs(side))*(.72+spread*1.35)+(uv.y-.5)*(.13+spread*.12));
        float s=sin(birth.z),c=cos(birth.z);vec2 p=birth.xy+mat2(c,-s,s,c)*local;
        float surface=.023+.035*sin(p.y*.51+time*.71)+.023*sin(p.x*.39-p.y*.19+time*.57);
        gl_Position=projectionMatrix*viewMatrix*vec4(p.x,surface,p.y,1.);
      }`,
    fragmentShader: `
      varying vec2 v;varying float strength;uniform float day;
      void main(){
        float flank=abs(v.x*2.-1.);float crest=1.-smoothstep(.08,.5,abs(v.y-.5));
        float alpha=crest*strength*smoothstep(.04,.42,flank)*(1.-smoothstep(.76,1.,flank));
        gl_FragColor=vec4(vec3(.58,.79,.76)*(.09+.91*day),alpha*.56);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const trail = new T.Mesh(geometry, material);
  trail.frustumCulled = false;
  trail.renderOrder = 2;
  scene.add(trail);
  let head = 0,
    last = -100;
  return (boat, speed) => {
    const t = sky.time.value;
    if (Math.abs(speed) > 0.42 && t - last > 0.9 / Math.abs(speed)) {
      const heading = boat.rotation.y + (speed < 0 ? Math.PI : 0);
      births.setXYZW(
        head,
        boat.position.x + 1.45 * Math.sin(heading),
        boat.position.z + 1.45 * Math.cos(heading),
        heading,
        t,
      );
      births.needsUpdate = true;
      head = (head + 1) % count;
      last = t;
    }
    trail.visible = t - last < 4;
  };
}
