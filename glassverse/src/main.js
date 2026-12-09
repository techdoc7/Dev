import * as T from 'three';
import gsap from 'gsap';
import { World } from './core/World.js';
import { PlayerController } from './player/PlayerController.js';
import { CinematicCamera } from './core/CinematicCamera.js';
import { GlassCompanion } from './ai/GlassCompanion.js';
import { Discoveries, readLocal, saveLocal } from './systems/Discoveries.js';
import { AudioSystem } from './systems/Audio.js';
import { Navigation } from './systems/Navigation.js';
import { Panels } from './ui/Panels.js';
import { icon, avatar, fillIcons } from './ui/icons.js';
import {
  LANDMARKS,
  DISCOVERIES,
  MODES,
  PRESETS,
  regionAt,
  regionById,
  bearing,
} from '../shared/world.js';

const $ = (s) => document.querySelector(s),
  skyNames = { day: 'Daylight', sunset: 'Golden hour', night: 'Moonlight', cycle: 'Day cycle' };
const defaults = {
  quality: matchMedia('(pointer:coarse)').matches ? 'low' : 'medium',
  preset: 'day',
  sensitivity: 1,
  speed: 4.6,
  cinemaSpeed: 1,
  master: 0.72,
  music: 0.66,
  effects: 0.77,
  muted: true,
  voice: false,
  hudVisible: true,
};
const limits = {
  sensitivity: [0.3, 2.5],
  speed: [2, 8],
  cinemaSpeed: [0.4, 2],
  master: [0, 1],
  music: [0, 1],
  effects: [0, 1],
};
function validSetting(k, v) {
  if (k === 'quality') return ['low', 'medium', 'high'].includes(v);
  if (k === 'preset') return PRESETS.includes(v);
  if (['muted', 'voice', 'hudVisible'].includes(k)) return typeof v === 'boolean';
  return limits[k] && Number.isFinite(v) && v >= limits[k][0] && v <= limits[k][1];
}
function progress(n, label) {
  $('#load-number').textContent = n + '%';
  $('#load-message').textContent = label;
  $('.load-track b').style.width = n + '%';
}
fillIcons();
document.querySelectorAll('[data-avatar]').forEach((el) => (el.innerHTML = avatar));
class Explorer {
  constructor() {
    this.settings = { ...defaults };
    const stored = readLocal('settings', {});
    for (const k of Object.keys(defaults))
      if (validSetting(k, stored?.[k])) this.settings[k] = stored[k];
    this.landmarks = LANDMARKS;
    this.region = 'city';
    this.project = new T.Vector3();
    this.direction = new T.Vector3();
    this.ticks = [];
    this.lastHUD = -1;
  }
  async start() {
    this.world = new World($('#world'), this.settings);
    await this.world.init(progress);
    this.player = new PlayerController(
      this.world.camera,
      this.world.collision,
      $('#world'),
      this.settings,
    );
    this.audio = new AudioSystem(this.settings);
    this.discoveries = new Discoveries(this.world, (d, fresh) => {
      if (fresh) this.audio.chime();
      this.ui.open('discovery', d);
      this.updateCounts();
    });
    this.companion = new GlassCompanion(this.world);
    this.navigation = new Navigation((l) => {
      this.ui.toast(`Arrived · ${l.name}`);
      this.audio.chime();
      $('#guide-line').textContent = regionById(l.region).note;
    });
    this.cameraMode = new CinematicCamera(this.world.camera, this.player, (mode) => {
      const cinema = mode === 'cinematic';
      document.body.classList.toggle('cinematic', cinema);
      $('#camera-mode').innerHTML =
        `${icon(cinema ? 'film' : 'focus', 16)}<span>${cinema ? 'Cinematic' : 'First person'}</span><kbd>C</kbd>`;
    });
    this.ui = new Panels(this);
    this.bind();
    this.updateCounts();
    this.updateSound();
    $('#sky-name').textContent = skyNames[this.settings.preset];
    this.buildCompass();
    this.lastFrame = performance.now();
    this.ready = true;
    this.world.scene.updateMatrixWorld(true);
    this.world.camera.updateMatrixWorld(true);
    this.companion.update(1, 0, true);
    this.hud();
    this.world.draw(0.016);
    progress(100, 'World connected');
    document.body.classList.remove('booting');
    $('#world-connection').textContent = 'WORLD LIVE';
    this.applyHudVisibility();
    gsap.to('#loading', {
      opacity: 0,
      duration: 0.65,
      delay: 0.13,
      onComplete: () => {
        $('#loading').hidden = true;
      },
    });
    gsap.fromTo(
      '.region-hud,.guide-card',
      { y: 12 },
      { y: 0, duration: 1.1, delay: 0.3, ease: 'power2.out' },
    );
    this.loop = (t) => {
      if (!this.ready || document.hidden) return;
      const raw = Math.max(0.001, (t - this.lastFrame) / 1000),
        dt = Math.min(raw, 0.075);
      this.lastFrame = t;
      if (!this.ui.current) this.player.update(dt);
      this.cameraMode.update(dt, this.settings.cinemaSpeed);
      this.world.camera.updateMatrixWorld();
      this.world.update(dt);
      this.navigation.update(this.player.position);
      this.discoveries.update(dt, this.world.time, !this.ui.current && this.player.active);
      this.companion.update(dt, this.world.time, this.cameraMode.mode === 'first-person');
      this.audio.update(
        this.world.time,
        this.player.active ? this.player.moving : 0,
        this.player.grounded,
        this.world.camera.position.y < 0,
      );
      if (this.world.time - this.lastHUD > 0.075) {
        this.hud();
        this.lastHUD = this.world.time;
      }
      this.world.draw(raw);
      this.frame = requestAnimationFrame(this.loop);
    };
    this.frame = requestAnimationFrame(this.loop);
  }
  buildCompass() {
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    for (let deg = 0; deg < 360; deg += 5) {
      const t = document.createElement('span');
      t.className = 'compass-tick' + (deg % 15 === 0 ? ' major' : '') + (deg === 0 ? ' north' : '');
      if (deg % 15 === 0) {
        const b = document.createElement('b');
        b.textContent = deg % 45 === 0 ? directions[deg / 45] : String(deg);
        t.append(b);
      }
      $('#bearings').append(t);
      this.ticks.push([deg, t]);
    }
  }
  updateCounts() {
    const n = String(this.discoveries.found.size).padStart(2, '0');
    $('#journal-count').textContent = n;
    $('#discovery-meter').textContent = n + ' / 24';
  }
  updateSound() {
    const b = $('#sound'),
      label = this.settings.muted ? 'Enable sound' : 'Mute sound';
    b.innerHTML = icon(this.settings.muted ? 'mute' : 'sound', 16);
    b.title = label;
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-pressed', String(!this.settings.muted));
  }
  changeSetting(k, v) {
    if (!validSetting(k, v)) return;
    this.settings[k] = v;
    saveLocal('settings', this.settings);
    if (k === 'hudVisible') this.applyHudVisibility();
    if (k === 'quality') this.world.setQuality(v);
    if (k === 'preset') {
      this.world.setLight(v);
      $('#sky-name').textContent = skyNames[v];
    }
    if (k === 'muted') {
      if (!v) this.audio.unlock();
      else window.speechSynthesis?.cancel();
      this.updateSound();
    }
    if (k === 'voice' && !v) window.speechSynthesis?.cancel();
    this.audio.apply();
  }
  applyHudVisibility() {
    const hidden = !this.settings.hudVisible;
    if (hidden && this.ui.current) this.ui.close();
    document.body.classList.toggle('hud-hidden', hidden);
    document.querySelectorAll('.topbar,.hud:not(.touch-hud)').forEach((el) => (el.inert = hidden));
    const reveal = $('#reveal-hud');
    reveal.hidden = !hidden;
    clearTimeout(this.hudHintTimer);
    if (hidden) {
      this.player.canvas.focus({ preventScroll: true });
      reveal.classList.add('hinted');
      this.hudHintTimer = setTimeout(() => reveal.classList.remove('hinted'), 2700);
    } else reveal.classList.remove('hinted');
  }
  navigate(id) {
    if (!this.navigation.set(id, this.player.position)) return;
    const l = this.navigation.target;
    $('#guide-line').textContent =
      `I’ve marked ${l.name}. Follow the route ${bearing(this.player.position, l)} from here.`;
    this.ui.toast(`Waypoint set · ${l.name}`);
    this.audio.click();
  }
  context() {
    const p = this.player.position;
    return {
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      z: Math.round(p.z * 10) / 10,
      mode: this.cameraMode.mode,
      preset: this.settings.preset,
      discoveries: [...this.discoveries.found],
    };
  }
  toolAction({ name, arguments: a } = {}) {
    if (!a || typeof a !== 'object') return;
    if (name === 'navigate_to_landmark' && LANDMARKS.some((l) => l.id === a.landmark_id))
      this.navigate(a.landmark_id);
    if (name === 'set_camera_mode' && MODES.includes(a.mode)) {
      this.ui.close();
      this.cameraMode.set(a.mode);
    }
    if (name === 'set_environment_preset' && PRESETS.includes(a.preset))
      this.changeSetting('preset', a.preset);
    if (name === 'show_discovery' && this.discoveries.found.has(a.discovery_id))
      this.ui.open(
        'discovery',
        DISCOVERIES.find((d) => d.id === a.discovery_id),
      );
  }
  bind() {
    $('#hide-hud').onclick = () => this.changeSetting('hudVisible', false);
    $('#reveal-hud').onclick = () => {
      this.changeSetting('hudVisible', true);
      this.player.canvas.focus({ preventScroll: true });
    };
    document.querySelectorAll('[data-panel]').forEach(
      (b) =>
        (b.onclick = () => {
          this.audio.click();
          if (b.dataset.panel === this.ui.current) this.ui.close();
          else this.ui.open(b.dataset.panel);
        }),
    );
    const toggleCam = () => {
      this.ui.close();
      this.cameraMode.set(this.cameraMode.mode === 'first-person' ? 'cinematic' : 'first-person');
    };
    $('#camera-mode').onclick = toggleCam;
    $('#engage').onclick = () => {
      this.player.canvas.focus();
      this.player.engage();
    };
    $('#world').onclick = (e) => {
      if (this.ui.current || !this.player.active) return;
      if (!this.discoveries.examine() && e.pointerType !== 'touch') this.player.engage();
    };
    $('#interact').onclick = () => this.discoveries.examine();
    $('#sound').onclick = () => this.changeSetting('muted', !this.settings.muted);
    const fullscreen = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else if (document.documentElement.requestFullscreen)
          await document.documentElement.requestFullscreen();
        else this.ui.toast('Fullscreen is unavailable in this browser.');
      } catch {
        this.ui.toast('Fullscreen was declined by the browser.');
      }
    };
    $('#fullscreen').onclick = fullscreen;
    $('#landmark-tag').onclick = () =>
      this.navigate((this.navigation.target || LANDMARKS.find((l) => l.region === this.region)).id);
    $('#waypoint-bar button').onclick = () => {
      this.navigation.clear();
      this.ui.toast('Waypoint cleared');
    };
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input,textarea,select'))
        return;
      const views = { KeyM: 'atlas', KeyJ: 'journal', KeyG: 'chat' };
      if (e.code === 'KeyH' && (!this.ui.current || this.ui.current === 'settings')) {
        e.preventDefault();
        this.changeSetting('hudVisible', !this.settings.hudVisible);
        return;
      }
      if (views[e.code]) {
        e.preventDefault();
        if (this.ui.current === views[e.code]) this.ui.close();
        else this.ui.open(views[e.code]);
        return;
      }
      if (this.ui.current) return;
      if (e.code === 'KeyC') toggleCam();
      if (e.code === 'KeyE') this.discoveries.examine();
      if (e.code === 'KeyF') fullscreen();
    });
    document.addEventListener(
      'pointerdown',
      () => {
        if (!this.settings.muted) this.audio.unlock();
      },
      { once: true },
    );
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(this.frame);
      this.player.clear();
      this.cameraMode.pause(document.hidden);
      this.audio.pause(document.hidden);
      if (!document.hidden && this.ready) {
        this.lastFrame = performance.now();
        this.frame = requestAnimationFrame(this.loop);
      }
    });
    const joy = $('#joystick'),
      knob = joy.querySelector('b');
    let id = null;
    const move = (e) => {
      if (id !== e.pointerId) return;
      const rect = joy.getBoundingClientRect(),
        dx = e.clientX - rect.left - rect.width / 2,
        dy = e.clientY - rect.top - rect.height / 2,
        scale = Math.max(27, Math.hypot(dx, dy));
      this.player.touch.set(dx / scale, -dy / scale);
      knob.style.transform = `translate(${(dx / scale) * 22}px,${(dy / scale) * 22}px)`;
    };
    joy.onpointerdown = (e) => {
      id = e.pointerId;
      joy.setPointerCapture(id);
      move(e);
    };
    joy.onpointermove = move;
    joy.onlostpointercapture = () => {
      id = null;
      this.player.touch.set(0, 0);
      knob.style.transform = '';
    };
    $('#touch-jump').onpointerdown = () => this.player.jump();
    $('#touch-use').onclick = () => {
      if (!this.discoveries.examine()) this.ui.toast('Look closely at a specimen to examine it.');
    };
    $('#world').addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.ready = false;
      cancelAnimationFrame(this.frame);
      this.player.release();
      failure('The graphics context was interrupted. Reload to restore the world.');
    });
    window.addEventListener('pagehide', (e) => {
      if (!e.persisted) this.dispose();
    });
  }
  hud() {
    const cam = this.world.camera,
      p = this.player.position,
      id = regionAt(p.x, p.z),
      nav = this.navigation;
    if (id !== this.region) {
      this.region = id;
      const r = regionById(id);
      $('#region-number').textContent = r.number;
      $('#region-name').textContent = r.name;
      $('#region-description').textContent = r.description;
      $('#guide-line').textContent = r.note;
      this.companion.react(id);
      this.audio.setRegion(id);
      gsap.fromTo(
        '.region-hud',
        { opacity: 0.25 },
        { opacity: 1, duration: 0.8, clearProps: 'opacity' },
      );
    }
    $('#coordinates').textContent = `X ${Math.round(p.x)}  ·  Z ${Math.round(p.z)}`;
    cam.getWorldDirection(this.direction);
    const heading = ((Math.atan2(this.direction.x, -this.direction.z) * 180) / Math.PI + 360) % 360;
    for (const [deg, n] of this.ticks) {
      const offset = ((deg - heading + 540) % 360) - 180;
      n.hidden = Math.abs(offset) > 46;
      if (!n.hidden) n.style.left = 50 + offset * 1.12 + '%';
    }
    const l = nav.target || LANDMARKS.find((l) => l.region === this.region),
      distance = Math.round(Math.hypot(l.x - p.x, l.z - p.z));
    this.project.fromArray(l.target).project(cam);
    const marker = $('#landmark-wrap');
    marker.hidden =
      this.project.z < 0 ||
      this.project.z > 1 ||
      Math.abs(this.project.x) > 0.87 ||
      this.project.y > 0.64 ||
      this.project.y < -0.45 ||
      this.cameraMode.mode === 'cinematic';
    if (!marker.hidden) {
      marker.style.left = 50 + this.project.x * 50 + '%';
      marker.style.top = 50 - this.project.y * 50 + '%';
      $('#tag-name').textContent = l.name;
      $('#tag-meta').textContent = `${nav.target ? 'WAYPOINT' : 'LANDMARK'}  /  ${distance} M`;
    }
    const bar = $('#waypoint-bar');
    bar.hidden = !nav.target;
    if (nav.target) {
      const n = nav.next;
      bar.querySelector('span').textContent =
        `${bearing(p, n).toUpperCase()}  ·  ${nav.target.name}  /  ${distance} m`;
    }
    const target = this.discoveries.target;
    $('.reticle').classList.toggle('aimed', !!target);
    $('#interact').hidden = !target;
    $('#engage').hidden = !!target;
    if (target)
      $('#interact span').textContent =
        (this.discoveries.found.has(target.id) ? 'Revisit ' : 'Examine ') + target.name;
  }
  dispose() {
    this.ready = false;
    clearTimeout(this.hudHintTimer);
    cancelAnimationFrame(this.frame);
    this.player?.dispose();
    this.cameraMode?.dispose();
    this.audio?.dispose();
    this.world?.dispose();
    this.ui?.chat.unmount();
    window.speechSynthesis?.cancel();
  }
}
function failure(message) {
  const l = $('#loading');
  gsap.killTweensOf(l);
  document.body.classList.remove('booting');
  document.body.classList.add('graphics-paused');
  $('#world-connection').textContent = 'PAUSED';
  l.hidden = false;
  l.style.opacity = 1;
  l.innerHTML = `<div class="load-inner"><span class="eyebrow">GLASSVERSE / GRAPHICS LINK</span><h2>World paused</h2><p></p><button class="accent-button">Reconnect</button></div>`;
  l.querySelector('p').textContent = message;
  l.querySelector('button').onclick = () => location.reload();
}
const experience = new Explorer();
experience.start().catch((e) => {
  console.error('GLASSVERSE initialization:', e);
  failure(
    'The world needs a WebGL 2 context. Enable hardware acceleration in your browser and reconnect.',
  );
});
