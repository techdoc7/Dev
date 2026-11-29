import * as T from 'three';
import { addRelief } from './relief.js';
import { viewpoints, sites, nearest, height, clamp } from './land.js';
import { Obstacles } from './geometry.js';
import { Environment } from './environment.js';
import { terrain } from './terrain.js';
import { vegetation } from './vegetation.js';
import { loadNature } from './nature.js';
import { landmarks } from './landmarks.js';
import { Player } from './player.js';
import { SurveySkiff } from './skiff.js';
import { Soundscape } from './audio.js';
import { FieldRecord } from './exploration.js';
import { Companion } from './ai-companion.js';
import { SurveyMap } from './map.js';
import { Interface } from './ui.js';
const $ = (s) => document.querySelector(s);
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
class Expedition {
  async init() {
    this.playing = false;
    this.viewIndex = 0;
    this.record = new FieldRecord();
    this.audio = new Soundscape(this.record.settings);
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(54, innerWidth / innerHeight, 0.09, 1300);
    this.renderer = new T.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x99b8bd);
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.09;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    $('#viewport').append(this.renderer.domElement);
    this.obstacles = new Obstacles();
    this.player = new Player(this.camera, this.obstacles, this.record.settings);
    this.companion = new Companion(this.scene, this.obstacles, this.record);
    this.ui = new Interface(this);
    this.setQuality();
    await nextFrame();
    this.environment = new Environment(this.scene);
    this.resize();
    const [nature, setMountainDetail] = await Promise.all([loadNature(), addRelief(this.scene)]);
    this.setMountainDetail = setMountainDetail;
    setMountainDetail(this.record.settings.quality);
    this.forest = vegetation(this.scene, this.obstacles, nature);
    terrain(this.scene, this.forest.canopyShade);
    $('#load-message').textContent = 'Establishing field link…';
    await nextFrame();
    this.places = landmarks(this.scene, this.obstacles, nature, {
      has: (id) => this.record.items.has(id),
      sky: this.environment.sky.uniforms,
      board: () => {
        this.skiff.board();
        this.save();
        this.ui.tell('At the oars', 'W/S to row or reverse · A/D to steer · E to land at the pier or shore');
      },
      collect: (id, n) => this.collect(id, n),
      tell: (a, b) => this.ui.tell(a, b),
      note: (title, text) =>
        this.ui.open('note', {
          title,
          text,
        }),
      sound: () => this.audio.tone(145, 0.2, 0.12, 'triangle', 76),
    });
    this.skiff = new SurveySkiff(this.places.boat, this.player, this.obstacles);
    this.skiff.restore(this.record.skiff && { ...this.record.skiff, aboard: false });
    this.map = new SurveyMap();
    this.ray = new T.Raycaster();
    this.ray.far = 4.6;
    this.center = new T.Vector2();
    this.point = new T.Vector3();
    this.clock = 0;
    this.last = performance.now();
    this.nextHUD = 0;
    this.nextSave = 0;
    this.frames = 0;
    this.avg = 16;
    this.view(0);
    this.inputs();
    this.companion.connect();
    this.renderer.setAnimationLoop((now) => this.frame(now));
    await nextFrame();
    await nextFrame();
    $('#loading').style.opacity = 0;
    setTimeout(() => ($('#loading').hidden = true), 430);
  }
  setQuality() {
    const q = this.record.settings.quality;
    this.setMountainDetail?.(q);
    this.ratio =
      q === 'high' ? Math.min(devicePixelRatio, 1.7) : q === 'low' ? 0.68 : Math.min(devicePixelRatio, 1.25);
    this.renderer.setPixelRatio(this.ratio);
    this.resize();
    this.renderer.shadowMap.enabled = q !== 'low';
    this.renderer.shadowMap.needsUpdate = true;
    this.avg = 16;
  }
  view(i) {
    this.viewIndex = (i + viewpoints.length) % viewpoints.length;
    const v = viewpoints[this.viewIndex];
    this.camera.position.fromArray(v.pos);
    this.camera.lookAt(...v.look);
    this.camera.updateMatrixWorld();
    $('#view-name').textContent = v.name;
    $('#view-index').textContent = String(this.viewIndex + 1).padStart(2, '0');
    $('#landmark-label').textContent = v.marker;
    $('#coordinates').textContent = v.coords;
    this.shadowUpdate();
  }
  resize() {
    const viewport = $('#viewport');
    this.camera.aspect = viewport.clientWidth / viewport.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(viewport.clientWidth, viewport.clientHeight);
    this.environment?.water.resize(this.renderer.domElement.width, this.renderer.domElement.height,
      this.record.settings.quality);
  }
  shadowUpdate() {
    const c = this.camera.position,
      s = this.environment?.sun;
    if (s) {
      s.target.position.set(c.x * 0.55, 3, c.z * 0.5 - 24);
      this.renderer.shadowMap.needsUpdate = true;
    }
  }
  async play() {
    if (this.playing) return;
    this.playing = true;
    this.player.reset(this.record.position);
    this.skiff.restore(this.record.skiff);
    this.companion.group.position.copy(this.player.p).add(new T.Vector3(1.5, 2, -2));
    this.companion.group.visible = true;
    this.companion
      .prepare()
      .catch(() => this.ui.tell('Companion link', 'Wisp is available over the field radio.'));
    this.environment.hour = this.record.hour;
    document.body.dataset.mode = 'play';
    this.resize();
    $('#hud').hidden = false;
    this.audio.start();
    this.lock();
    this.shadowUpdate();
    this.ui.tell('Welcome to Halcyon Reach', 'WASD to move · J for your journal · C to speak to Wisp');
  }
  async lock() {
    if (!this.playing || this.ui.panel) return;
    try {
      await this.renderer.domElement.requestPointerLock();
    } catch {
      this.ui.tell(
        'Drag to look',
        'Mouse capture is unavailable. Hold the left mouse button and drag to look around.',
      );
    }
  }
  menu() {
    this.save();
    this.skiff.restore(this.record.skiff && { ...this.record.skiff, aboard: false });
    this.playing = false;
    this.ui.close();
    if (document.pointerLockElement) document.exitPointerLock();
    this.player.clear();
    this.companion.group.visible = false;
    document.body.dataset.mode = 'menu';
    this.resize();
    $('#hud').hidden = true;
    $('#notice').classList.remove('show');
    this.environment.hour = 8.15;
    this.view(0);
    this.ui.refresh();
  }
  save() {
    if (this.playing) {
      const p = this.player;
      this.record.position = [p.p.x, p.p.z, p.yaw];
      this.record.skiff = this.skiff.snapshot();
      this.record.hour = this.environment.hour;
    }
    this.record.save();
  }
  collect(id, name) {
    if (this.record.items.has(id)) return false;
    this.record.items.add(id);
    this.companion.observe(
      `I’ve catalogued the ${name.toLowerCase()}. That brings our field finds to ${this.record.items.size} of six.`,
    );
    this.audio.chime();
    this.save();
    this.ui.refresh();
    this.ui.tell(
      this.record.percent === 100 ? 'Expedition complete' : `Field find · ${name}`,
      this.record.percent === 100
        ? 'Every site surveyed and every artifact recovered.'
        : `Wisp recorded this in your journal · ${this.record.percent}% surveyed`,
    );
    return true;
  }
  inputs() {
    const canvas = this.renderer.domElement;
    addEventListener('resize', () => this.resize());
    addEventListener('blur', () => {
      this.player.clear();
      if (this.playing && !this.ui.panel) this.ui.open('pause');
    });
    document.addEventListener('visibilitychange', () => {
      this.last = performance.now();
      if (document.hidden) this.save();
    });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.playing && !this.ui.panel) this.ui.open('pause');
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.drag = e.button === 0;
    });
    addEventListener('pointerup', () => (this.drag = false));
    document.addEventListener('mousemove', (e) => {
      if (this.playing && !this.ui.panel && (document.pointerLockElement === canvas || this.drag))
        this.player.look(e.movementX, e.movementY);
    });
    addEventListener('keydown', (e) => {
      if (this.ui.panel) {
        if (e.key === 'Tab') {
          const els = [...$('#panel').querySelectorAll('button:not(:disabled),input:not(:disabled),select')];
          if (e.shiftKey && document.activeElement === els[0]) {
            e.preventDefault();
            els.at(-1).focus();
          } else if (!e.shiftKey && document.activeElement === els.at(-1)) {
            e.preventDefault();
            els[0].focus();
          }
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          this.ui.close();
        } else if (
          !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) &&
          !e.repeat &&
          {
            KeyJ: 'journal',
            KeyC: 'chat',
            KeyH: 'guide',
            KeyM: 'map',
          }[e.code] === this.ui.panel
        )
          this.ui.close();
        return;
      }
      if (!this.playing) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code))
        e.preventDefault();
      this.player.keys.add(e.code);
      if (e.repeat) return;
      const shortcut = {
        KeyJ: 'journal',
        KeyC: 'chat',
        KeyH: 'guide',
        KeyM: 'map',
        Escape: 'pause',
      }[e.code];
      if (shortcut) this.ui.open(shortcut);
      if (e.code === 'Space' && !this.skiff.aboard) this.player.jump();
      if (e.code === 'KeyE') {
        if (!this.skiff.aboard) this.interact()?.use();
        else if (this.skiff.disembark()) this.save();
        else this.ui.tell('Deep water', 'Row up to a low bank or alongside the survey pier to step ashore.');
      }
    });
    addEventListener('keyup', (e) => this.player.keys.delete(e.code));
    addEventListener('pagehide', (e) => {
      this.save();
      if (!e.persisted) this.dispose();
    });
  }
  interact() {
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(this.center, this.camera);
    const available = this.places.interactives.filter((v) => v.obj.visible);
    let nearestHit = null,
      dist = Infinity;
    for (const v of available) {
      this.ray.far = v.obj === this.skiff.hull ? 6.5 : 4.6;
      const hits = this.ray.intersectObject(v.obj, true);
      if (hits.length && hits[0].distance < dist) {
        dist = hits[0].distance;
        nearestHit = v;
      }
    }
    this.ray.far = 4.6;
    if (nearestHit) {
      this.ray.far = dist - 0.055;
      const blocked = this.ray.intersectObject(this.places.solid, true).length > 0;
      this.ray.far = 4.6;
      if (blocked) return null;
    }
    return nearestHit;
  }
  hud() {
    const p = this.player,
      rec = this.record,
      site = nearest(p.p.x, p.p.z);
    const d = Math.hypot(p.p.x - site.x, p.p.z - site.z);
    if (d < 12) {
      rec.session.add(site.id);
      if (!rec.discovered.has(site.id)) {
        rec.discovered.add(site.id);
        this.companion.observe(`We’ve reached ${site.name}. ${site.tip}`);
        if (rec.target === site.id) rec.target = null;
        this.audio.chime();
        this.save();
        this.ui.refresh();
        this.ui.tell('Location discovered · ' + site.name, site.biome + ' · Wisp updated your field journal');
      }
    }
    const a = ((Math.round((-p.yaw * 180) / Math.PI) % 360) + 360) % 360,
      dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
      comp = dirs[Math.round(a / 45) % 8];
    $('#compass').textContent = `·  ┊  ·   ${comp}  ${String(a).padStart(3, '0')}°   ·  ┊  ·`;
    $('#local-name').textContent = site.name;
    const hr = this.environment.hour;
    $('#local-time').textContent =
      `${String(Math.floor(hr)).padStart(2, '0')}:${String(Math.floor((hr % 1) * 60)).padStart(2, '0')}   ·   ALT ${Math.round(1284 + p.p.y)} M`;
    this.map.draw($('#minimap'), p, rec);
    const target = this.skiff.aboard ? null : this.interact(),
      hint = $('#interaction');
    hint.hidden = !target && !this.skiff.aboard;
    if (this.skiff.aboard) hint.innerHTML = this.skiff.landing() ? '<kbd>E</kbd> Step ashore' : '<kbd>W/S</kbd> Row · <kbd>A/D</kbd> Steer';
    else if (target) hint.innerHTML = '<kbd>E</kbd> ' + target.label();
    const pinned = sites.find((s) => s.id === rec.target),
      marker = $('#objective');
    marker.hidden = !pinned;
    if (pinned) {
      this.point.set(pinned.x, height(pinned.x, pinned.z) + 3, pinned.z).project(this.camera);
      const distance = Math.round(Math.hypot(p.p.x - pinned.x, p.p.z - pinned.z));
      marker.style.left = clamp((this.point.x * 0.5 + 0.5) * 100, 5, 90) + '%';
      marker.style.top = clamp((0.5 - this.point.y * 0.5) * 100, 15, 78) + '%';
      marker.querySelector('small').textContent = pinned.name + ' · ' + distance + ' m';
      if (this.point.z > 1) marker.style.top = '16%';
    }
  }
  frame(now) {
    if (document.hidden) {
      this.last = now;
      return;
    }
    const elapsed = now - this.last;
    this.last = now;
    const dt = Math.min(0.05, elapsed / 1000);
    this.avg = this.avg * 0.96 + Math.min(elapsed, 200) * 0.04;
    this.clock += dt;
    this.frames++;
    const running = this.playing && !this.ui.panel,
      t = this.clock;
    if (running) {
      if (this.skiff.aboard) this.skiff.drive(dt);
      else this.player.update(dt, this.audio);
      this.companion.update(dt, t, this.player);
      if (t > this.nextHUD) {
        this.nextHUD = t + 0.1;
        this.hud();
      }
      if (t > this.nextSave) {
        this.nextSave = t + 3;
        this.save();
        this.shadowUpdate();
      }
    }
    if (!this.playing) {
      const v = viewpoints[this.viewIndex];
      this.camera.position.set(
        v.pos[0] + Math.sin(t * 0.075) * 0.34,
        v.pos[1] + Math.sin(t * 0.09) * 0.1,
        v.pos[2],
      );
      this.camera.lookAt(...v.look);
    }
    this.environment.update(this.ui.panel ? 0 : dt, this.camera, running);
    const quality = this.record.settings.quality;
    const detailRadius = quality === 'low' ? 32 : quality === 'high' ? 78 : 56;
    this.forest.update(t, this.camera.position, detailRadius);
    this.places.update(t, dt, this.camera.position, this.skiff);
    this.camera.updateMatrixWorld();
    if (!this.playing) {
      const v = viewpoints[this.viewIndex];
      this.point.fromArray(v.mark).project(this.camera);
      const tag = $('#landmark-tag');
      tag.style.left = clamp(50 + this.point.x * 50, 58, 82) + '%';
      let viewH = $('#menu').clientHeight;
      tag.style.top = clamp((0.5 - this.point.y * 0.5) * 100 - 3300 / viewH, 28, 74) + '%';
    }
    if (!this.ui.panel)
      this.audio.update(dt, nearest(this.player.p.x, this.player.p.z), this.player.p, this.environment.hour);
    const q = this.record.settings.quality;
    if (this.frames % 90 === 0 && q === 'auto') {
      let ratio = clamp(
        this.ratio + (this.avg > 28 ? -0.12 : this.avg < 17 ? 0.08 : 0),
        0.65,
        Math.min(devicePixelRatio, 1.25),
      );
      if (Math.abs(ratio - this.ratio) > 0.01) {
        this.ratio = ratio;
        this.renderer.setPixelRatio(ratio);
        this.environment.water.resize(this.renderer.domElement.width, this.renderer.domElement.height, q);
      }
    }
    this.environment.water.reflect(this.renderer, this.camera);
    this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.renderer.setAnimationLoop(null);
    const geometries = new Set(),
      materials = new Set(),
      textures = new Set();
    this.scene.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.material)
        for (let m of [].concat(o.material)) {
          materials.add(m);
          for (let v of Object.values(m)) if (v?.isTexture) textures.add(v);
        }
      if (o.isInstancedMesh) o.dispose();
    });
    for (let o of [...textures, ...materials, ...geometries]) o.dispose();
    this.environment.dispose();
    this.renderer.dispose();
    this.audio.dispose();
  }
}
const game = new Expedition();
game.init().catch((error) => {
  console.error(error);
  $('#loading').innerHTML =
    '<img src="assets/mark.svg" alt=""><div class="eyebrow">RENDERER UNAVAILABLE</div><p class="failure">This world needs WebGL 2. Enable hardware acceleration in your desktop browser, then reload the expedition.</p><button class="secondary" onclick="location.reload()">Retry connection</button>';
});
