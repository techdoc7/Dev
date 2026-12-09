import gsap from 'gsap';
import { icon } from './icons.js';
import { atlas } from './Atlas.js';
import { Chat } from './Chat.js';
import { REGIONS, DISCOVERIES, regionById } from '../../shared/world.js';
import '../styles/panels.css';

const names = {
  atlas: ['NAVIGATION SYSTEM', 'World Atlas'],
  journal: ['DISCOVERY ARCHIVE', 'Field Journal'],
  settings: ['WORLD CONFIGURATION', 'Settings'],
  chat: ['COMPANION CHANNEL', 'Companion Link'],
  discovery: ['DISCOVERY ARCHIVE', 'Field Note'],
};
const shapes = {
  prism: 'prism',
  flower: 'leaf',
  ring: 'cycle',
  city: 'layers',
  lyre: 'audio',
  pearl: 'sun',
  moth: 'explore',
  mushroom: 'moon',
  book: 'book',
};
export class Panels {
  constructor(app) {
    this.app = app;
    this.layer = document.querySelector('#panel-layer');
    this.el = document.querySelector('#panel');
    this.chat = new Chat(app);
    document.querySelector('#panel-scrim').onclick = () => this.close();
    document.addEventListener('keydown', (e) => {
      if (!this.current) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      }
      if (e.key === 'Tab') {
        const nodes = [
          ...this.el.querySelectorAll('button:not(:disabled),select,input,[tabindex="0"]'),
        ].filter((n) => n.offsetParent !== null || n instanceof SVGElement);
        const first = nodes[0],
          last = nodes.at(-1);
        if (!first) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  }
  open(name, data) {
    if (name === 'explore') {
      this.close();
      return;
    }
    if (!names[name]) return;
    if (!this.current) this.returnFocus = document.activeElement;
    this.chat.unmount();
    this.current = name;
    this.app.player.release();
    this.app.player.active = false;
    document.body.classList.add('panel-open');
    this.layer.hidden = false;
    this.el.className = 'view-' + name;
    this.el.innerHTML = `<header class="panel-heading"><div><span class="eyebrow"><i></i>${names[name][0]}</span><h2 id="panel-title">${names[name][1]}</h2></div><button class="close-panel" aria-label="Close panel">${icon('x', 18)}</button></header><div class="panel-body"></div>`;
    this.body = this.el.querySelector('.panel-body');
    this.el.querySelector('.close-panel').onclick = () => this.close();
    this.navState(name);
    if (name === 'atlas') atlas(this);
    if (name === 'journal') this.journal();
    if (name === 'settings') this.settings();
    if (name === 'chat') this.chat.mount(this.body);
    if (name === 'discovery') this.note(data);
    gsap.fromTo(this.el, { opacity: 0.4, y: 8 }, { opacity: 1, y: 0, duration: 0.23, overwrite: true });
    this.el.focus({ preventScroll: true });
  }
  navState(name) {
    document.querySelectorAll('.nav-item').forEach((b) => {
      const selected = b.dataset.panel === name;
      b.classList.toggle('selected', selected);
      if (selected) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
  }
  close() {
    if (!this.current) return;
    this.chat.unmount();
    this.current = null;
    this.layer.hidden = true;
    document.body.classList.remove('panel-open');
    this.navState('explore');
    this.app.player.active =
      this.app.cameraMode.mode === 'first-person' && !this.app.cameraMode.transitioning;
    this.app.player.clear();
    if (this.returnFocus?.isConnected && this.returnFocus !== document.body)
      this.returnFocus.focus({ preventScroll: true });
    else this.app.player.canvas.focus({ preventScroll: true });
  }
  toast(text) {
    const n = document.querySelector('#toast');
    n.textContent = text;
    n.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => (n.hidden = true), 3400);
  }
  journal() {
    const found = this.app.discoveries.found;
    this.body.innerHTML = `<div class="journal-summary"><div class="journal-total">${String(found.size).padStart(2, '0')}<small> / 24</small></div><div><b>Specimens recorded</b><p>Field notes from across the six regions.</p></div><select aria-label="Filter journal by region"><option value="all">All regions</option>${REGIONS.map((r) => `<option value="${r.id}">${r.name}</option>`).join('')}</select></div><div class="journal-grid"></div>`;
    const grid = this.body.querySelector('.journal-grid');
    const draw = (filter) => {
      grid.innerHTML = DISCOVERIES.filter((d) => filter === 'all' || filter === d.region)
        .map(
          (d) =>
            `<button class="specimen ${found.has(d.id) ? 'recorded' : ''}" data-id="${d.id}"><span class="spec-id">GV – ${d.number}<i>${icon(found.has(d.id) ? 'check' : 'lock', 10)}</i></span><span class="spec-art">${icon(shapes[d.shape], 30)}</span><strong>${d.name}</strong><small>${regionById(d.region).name}</small></button>`,
        )
        .join('');
      grid.querySelectorAll('[data-id]').forEach(
        (b) =>
          (b.onclick = () =>
            this.open(
              'discovery',
              DISCOVERIES.find((d) => d.id === b.dataset.id),
            )),
      );
    };
    draw('all');
    this.body.querySelector('select').onchange = (e) => draw(e.target.value);
  }
  note(d) {
    if (!d) return;
    const found = this.app.discoveries.found.has(d.id),
      r = regionById(d.region);
    this.body.innerHTML = `<div class="field-note"><div class="specimen-emblem">${icon(shapes[d.shape], 52)}</div><span class="eyebrow">GV — ${d.number} &nbsp; / &nbsp; ${found ? 'RECORDED SPECIMEN' : 'UNRECORDED SPECIMEN'}</span><h3>${d.name}</h3><p>${found ? d.lore : `A specimen has been sighted in ${r.name}. Approach it in the world and examine it to unlock its field note.`}</p><div class="note-meta">${icon('pin', 14)}${r.name} <span>X ${d.x} · Z ${d.z}</span></div><div class="note-actions"><button class="subtle-button" id="back-journal">${icon('book', 14)}Journal</button><button class="accent-button" id="note-action">${icon(found ? 'chat' : 'map', 15)}${found ? 'Ask GLASS' : 'Open atlas'}</button></div></div>`;
    this.body.querySelector('#back-journal').onclick = () => this.open('journal');
    this.body.querySelector('#note-action').onclick = () => {
      if (found) {
        this.open('chat');
        this.chat.send(`Tell me about ${d.name}.`);
      } else {
        this.open('atlas');
        this.body
          .querySelector(`[data-map-id="${this.app.landmarks.find((l) => l.region === d.region).id}"]`)
          .dispatchEvent(new Event('click'));
      }
    };
  }
  settings() {
    const s = this.app.settings;
    this.body.innerHTML = `<div class="settings-tabs">${[
      ['display', 'layers', 'Display'],
      ['movement', 'keyboard', 'Movement'],
      ['audio', 'audio', 'Audio'],
    ]
      .map(([k, i, n]) => `<button data-tab="${k}">${icon(i, 15)}${n}</button>`)
      .join('')}</div><div class="settings-content"></div>`;
    const content = this.body.querySelector('.settings-content');
    const options = (key, items) =>
      `<div class="choice-row">${items.map(([v, n, i]) => `<button data-key="${key}" data-value="${v}" aria-pressed="${s[key] === v}" class="${s[key] === v ? 'chosen' : ''}">${i ? icon(i, 15) : ''}${n}</button>`).join('')}</div>`;
    const range = (k, name, min, max, step, percent = false) =>
      `<label class="slider-row"><span>${name}<output>${percent ? Math.round(s[k] * 100) + '%' : s[k].toFixed(1)}</output></span><input aria-label="${name}" type="range" data-range="${k}" data-percent="${percent}" min="${min}" max="${max}" step="${step}" value="${s[k]}"/></label>`;
    const draw = (tab) => {
      this.body
        .querySelectorAll('[data-tab]')
        .forEach((b) => b.classList.toggle('chosen', b.dataset.tab === tab));
      if (tab === 'display')
        content.innerHTML = `<h3>Rendering quality</h3><p>Adjust optical detail, reflections, and shadows.</p>${options(
          'quality',
          [
            ['low', 'Low'],
            ['medium', 'Medium'],
            ['high', 'High'],
          ],
        )}<hr/><h3>Environment</h3><p>Choose the light, or let the sky cycle naturally.</p>${options(
          'preset',
          [
            ['day', 'Day', 'sun'],
            ['sunset', 'Sunset', 'sunset'],
            ['night', 'Night', 'moon'],
            ['cycle', 'Cycle', 'cycle'],
          ],
        )}`;
      if (tab === 'display')
        content.insertAdjacentHTML(
          'beforeend',
          `<hr/><div class="toggle-setting hud-setting"><span>${icon('eye', 15)} Show HUD <kbd>H</kbd></span><button aria-label="Show HUD" role="switch" aria-checked="${s.hudVisible}" class="switch ${s.hudVisible ? 'on' : ''}" data-toggle="hudVisible"></button></div><p>Press H or tap the upper-right corner to bring the interface back.</p>`,
        );
      if (tab === 'movement')
        content.innerHTML = `${range('sensitivity', 'Look sensitivity', 0.3, 2.5, 0.1)}${range('speed', 'Walking speed · m/s', 2, 8, 0.2)}${range('cinemaSpeed', 'Cinematic speed', 0.4, 2, 0.1)}<div class="key-index"><span><kbd>Shift</kbd>Sprint</span><span><kbd>Space</kbd>Jump / swim up</span><span><kbd>X</kbd>Dive</span><span><kbd>Esc</kbd>Release mouse</span></div>`;
      if (tab === 'audio')
        content.innerHTML = `<div class="toggle-setting"><span>World audio</span><button aria-label="Toggle world audio" class="switch ${!s.muted ? 'on' : ''}" data-toggle="muted" aria-pressed="${!s.muted}"></button></div>${range('master', 'Master volume', 0, 1, 0.01, true)}${range('music', 'Ambient music', 0, 1, 0.01, true)}${range('effects', 'Sound effects', 0, 1, 0.01, true)}<div class="toggle-setting"><span>Read GLASS replies aloud</span><button aria-label="Toggle companion voice" class="switch ${s.voice ? 'on' : ''}" data-toggle="voice" aria-pressed="${s.voice}" ${'speechSynthesis' in window ? '' : 'disabled'}></button></div>`;
      content.querySelectorAll('[data-key]').forEach(
        (b) =>
          (b.onclick = () => {
            this.app.changeSetting(b.dataset.key, b.dataset.value);
            draw(tab);
          }),
      );
      content.querySelectorAll('[data-toggle]').forEach(
        (b) =>
          (b.onclick = () => {
            this.app.changeSetting(b.dataset.toggle, !s[b.dataset.toggle]);
            draw(tab);
          }),
      );
      content.querySelectorAll('[data-range]').forEach(
        (i) =>
          (i.oninput = () => {
            this.app.changeSetting(i.dataset.range, Number(i.value));
            i.parentElement.querySelector('output').textContent =
              i.dataset.percent === 'true'
                ? Math.round(i.value * 100) + '%'
                : Number(i.value).toFixed(1);
          }),
      );
    };
    this.body.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => draw(b.dataset.tab)));
    draw('display');
  }
}
