import { icon, drawIcons } from './icons.js';
import { sites } from './land.js';
import { artifacts } from './exploration.js';
const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  );
export class Interface {
  constructor(game) {
    this.game = game;
    this.record = game.record;
    this.panel = null;
    this.tab = 'locations';
    this.busy = false;
    drawIcons();
    let lines = '';
    for (let i = 0; i < 14; i++) {
      const pts = [];
      for (let j = 0; j < 96; j++) {
        const a = (j / 95) * Math.PI * 2,
          r = (i + 1) * 3.9;
        pts.push(
          `${(32 + Math.cos(a) * r + Math.sin(3 * a + 0.4) * r * 0.19).toFixed(1)},${(33 + Math.sin(a) * r * 0.75 + Math.cos(a * 2.0 + 1.3) * r * 0.21).toFixed(1)}`,
        );
      }
      lines += `<polygon points="${pts.join(' ')}" fill="none" stroke="#a6b48a" stroke-opacity="${i % 3 ? 0.42 : 0.7}" stroke-width=".65"/>`;
    }
    $('#contours').innerHTML = lines;
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-panel]');
      if (b) this.open(b.dataset.panel);
    });
    $('#close-panel').onclick = () => this.close();
    $('#panel-backdrop').onclick = (e) => {
      if (e.target === $('#panel-backdrop')) this.close();
    };
    $('#overview').onclick = () => {
      if (this.panel) this.close();
      game.view(0);
    };
    $('#play').onclick = () => game.play();
    $('#mute').onclick = () => this.toggleAudio();
    $('#pause').onclick = () => this.open('pause');
    $('#next-view').onclick = () => game.view(game.viewIndex + 1);
    $('#prev-view').onclick = () => game.view(game.viewIndex - 1);
    this.refresh();
  }
  refresh() {
    const r = this.record;
    $('#pct').innerHTML = `${r.percent}<span>%</span>`;
    $('#progress-arc').style.strokeDashoffset = 145 * (1 - r.percent / 100);
    $('#region-count').textContent = `${r.discovered.size} of 5 locations discovered`;
    $('#mute').innerHTML = icon(r.settings.muted ? 'volumeOff' : 'volume');
    $('#mute').setAttribute('aria-label', r.settings.muted ? 'Enable audio' : 'Mute audio');
    $('#play span').textContent = r.position ? 'Resume world' : 'Enter world';
  }
  toggleAudio() {
    this.record.settings.muted = !this.record.settings.muted;
    this.game.audio.start();
    this.game.audio.volume();
    this.record.save();
    this.refresh();
    if (this.panel === 'settings') this.settings();
  }
  tell(title, sub) {
    let n = $('#notice');
    n.innerHTML = `<b>${esc(title)}</b><small>${esc(sub)}</small>`;
    n.classList.add('show');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => n.classList.remove('show'), 3800);
  }
  open(name, detail) {
    this.lastFocus = document.activeElement?.closest('button') || this.lastFocus;
    this.panel = name;
    this.game.player.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    $('#panel-backdrop').hidden = false;
    this[name](detail);
    $('#close-panel').focus();
  }
  close() {
    if (!this.panel) return;
    this.panel = null;
    $('#panel-backdrop').hidden = true;
    if (this.game.playing) this.game.lock();
    else this.lastFocus?.focus();
  }
  content(html) {
    $('#panel-content').innerHTML = html;
  }
  guide() {
    this.content(
      `<h2 id="panel-title">Field guide</h2><p class="lede">Everything you need for your first expedition.</p><div class="panel-section-title">01 / Movement & instruments</div><div class="guide-grid">${[
        ['Walk', 'W A S D'],
        ['Look around', 'Mouse'],
        ['Sprint', 'Shift'],
        ['Jump', 'Space'],
        ['Interact', 'E'],
        ['Board / step ashore', 'E'],
        ['Row / reverse', 'W / S'],
        ['Steer skiff', 'A / D'],
        ['Field journal', 'J'],
        ['Speak to Wisp', 'C'],
        ['Field guide', 'H'],
        ['Pause', 'Esc'],
        ['Survey map', 'M'],
      ]
        .map(([a, b]) => `<div>${a}<kbd>${b}</kbd></div>`)
        .join(
          '',
        )}</div><div class="panel-note">Explore at your own pace. Look at an object and press <b>E</b> when its prompt appears. Pin a site in the field journal to see its bearing in the world.</div>`,
    );
  }
  settings() {
    const s = this.record.settings;
    this.content(
      `<h2 id="panel-title">Field settings</h2><p class="lede">Tune the expedition to your surroundings.</p><div class="panel-section-title">Audio & controls</div><div class="setting-row"><div><b>Environmental audio</b><small>Wind, water, wildlife and music</small></div><button class="small-btn" id="sound-setting">${s.muted ? 'Muted · enable' : 'On · mute'}</button></div>${[
        ['volume', 'Master volume', 'Overall sound level', 0, 1, 0.01, s.volume],
        ['sensitivity', 'Look sensitivity', 'Mouse movement multiplier', 0.3, 2, 0.05, s.sensitivity],
      ]
        .map(
          ([id, title, desc, min, max, step, v]) =>
            `<div class="setting-row"><div><b>${title}</b><small>${desc}</small></div><div class="range-wrap"><input id="${id}" aria-label="${title}" type="range" min="${min}" max="${max}" step="${step}" value="${v}"><output id="val-${id}">${id === 'volume' ? Math.round(v * 100) + '%' : v.toFixed(2) + '×'}</output></div></div>`,
        )
        .join(
          '',
        )}<div class="panel-section-title">Rendering</div><div class="setting-row"><div><b>Visual quality</b><small>Model detail, resolution, reflections and shadows</small></div><select id="quality" aria-label="Visual quality">${[
        ['auto', 'Adaptive'],
        ['high', 'High'],
        ['low', 'Performance'],
      ]
        .map(([id, n]) => `<option value="${id}" ${s.quality === id ? 'selected' : ''}>${n}</option>`)
        .join(
          '',
        )}</select></div><div class="panel-note">Settings and field progress are saved on this device.</div>`,
    );
    $('#sound-setting').onclick = () => this.toggleAudio();
    for (const k of ['volume', 'sensitivity'])
      $('#' + k).oninput = (e) => {
        s[k] = Number(e.target.value);
        $('#val-' + k).textContent = k === 'volume' ? Math.round(s[k] * 100) + '%' : s[k].toFixed(2) + '×';
        if (k === 'volume') {
          this.game.audio.start();
          this.game.audio.volume();
        }
        this.record.save();
      };
    $('#quality').onchange = (e) => {
      s.quality = e.target.value;
      this.game.setQuality();
      this.record.save();
    };
  }
  journal() {
    const r = this.record;
    this.content(
      `<div class="journal-head"><h2 id="panel-title">Field journal</h2><span class="journal-label">${r.percent}% surveyed</span></div><p class="lede">Your atlas of Halcyon Reach.</p><div class="tabs"><button id="loc-tab" class="${this.tab === 'locations' ? 'active' : ''}">Locations · ${r.discovered.size}/5</button><button id="finds-tab" class="${this.tab === 'finds' ? 'active' : ''}">Field finds · ${r.items.size}/6</button></div>${
        this.tab === 'locations'
          ? sites
              .map(
                (s) =>
                  `<div class="journal-row"><div class="site-icon">${icon(s.glyph)}</div><div><b>${s.name}</b><small>${s.biome} · ${r.discovered.has(s.id) ? 'Surveyed' : 'Unsurveyed'}</small>${r.discovered.has(s.id) ? `<p>${s.desc}</p>` : ''}</div><button class="small-btn pin" data-site="${s.id}" aria-label="${r.target === s.id ? 'Unpin' : 'Pin'} ${s.name}">${r.target === s.id ? 'Pinned' : 'Pin'}</button></div>`,
              )
              .join('')
          : Object.entries(artifacts)
              .map(
                ([id, n]) =>
                  `<div class="find"><span>${icon(r.items.has(id) ? 'check' : 'spark')}${n}</span><small>${r.items.has(id) ? 'RECORDED' : 'UNDISCOVERED'}</small></div>`,
              )
              .join('')
      }`,
    );
    $('#loc-tab').onclick = () => {
      this.tab = 'locations';
      this.journal();
    };
    $('#finds-tab').onclick = () => {
      this.tab = 'finds';
      this.journal();
    };
    document.querySelectorAll('.pin').forEach(
      (b) =>
        (b.onclick = () => {
          r.target = r.target === b.dataset.site ? null : b.dataset.site;
          r.save();
          this.journal();
        }),
    );
  }
  map() {
    this.content(
      `<h2 id="panel-title">Survey map</h2><p class="lede">Halcyon Reach · North is up</p><canvas id="full-map" width="680" height="560" style="width:100%;border-radius:4px;border:1px solid var(--line)" aria-label="Map of all five survey locations"></canvas><div class="panel-bottom"><button class="secondary" data-panel="journal">${icon('pin')} Pin a destination</button></div>`,
    );
    this.game.map.draw($('#full-map'), this.game.player, this.record, true);
  }
  pause() {
    this.content(
      `<h2 id="panel-title">Expedition paused</h2><p class="lede">Your place in the valley is saved.</p><div class="pause-actions"><button class="primary" id="resume-game">${icon('play')} Resume exploration ${icon('arrowRight')}</button><button class="secondary" data-panel="settings">Field settings</button><button class="secondary" data-panel="guide">Controls & field guide</button><button class="secondary" id="leave-game">Return to overview</button></div>`,
    );
    $('#resume-game').onclick = () => this.close();
    $('#leave-game').onclick = () => this.game.menu();
    this.game.save();
  }
  note(detail) {
    this.content(
      `<div class="panel-section-title">Transcribed field note</div><h2 id="panel-title">${esc(detail.title)}</h2><p class="note-body">${esc(detail.text)}</p><div class="panel-bottom"><button class="secondary" id="put-away">Close note</button></div>`,
    );
    $('#put-away').onclick = () => this.close();
  }
  chat() {
    const c = this.game.companion;
    let bubble = (role, text) =>
      `<div class="bubble ${role}"><label>${role === 'user' ? 'EXPLORER' : 'WISP'}</label>${esc(text)}</div>`;
    this.content(
      `<h2 id="panel-title">Wisp field link</h2><div class="chat-status"><i class="tiny-online"></i> ${esc(c.mode)} · Companion online</div><div class="messages" role="log" aria-live="polite">${bubble('assistant', 'Field link established. I’m Wisp, your guide to Halcyon Reach. Where shall we begin?')}${c.history.map((m) => bubble(m.role, m.content)).join('')}${this.busy ? bubble('assistant', 'Consulting the field notes…') : ''}</div><div class="chat-chips">${['What is this place?', 'Where should we explore next?', 'Give me a hint'].map((t) => `<button type="button" ${this.busy ? 'disabled' : ''}>${t}</button>`).join('')}</div><form class="chat-form"><input maxlength="600" aria-label="Message Wisp" placeholder="Ask Wisp about the valley…" ${this.busy ? 'disabled' : ''}><button type="submit" aria-label="Send message" ${this.busy ? 'disabled' : ''}>${icon('send')}</button></form>`,
    );
    const input = $('.chat-form input'),
      messages = $('.messages');
    messages.scrollTop = messages.scrollHeight;
    document.querySelectorAll('.chat-chips button').forEach((b) => (b.onclick = () => send(b.textContent)));
    $('.chat-form').onsubmit = (e) => {
      e.preventDefault();
      send(input.value);
    };
    const send = async (q) => {
      q = q.trim();
      if (!q || this.busy) return;
      this.busy = true;
      input.disabled = true;
      $('.chat-form button').disabled = true;
      messages.insertAdjacentHTML(
        'beforeend',
        bubble('user', q) + bubble('assistant', 'Consulting the field notes…'),
      );
      messages.scrollTop = messages.scrollHeight;
      await c.ask(q, this.game.player.p);
      this.busy = false;
      if (this.panel === 'chat') {
        this.chat();
        $('.chat-form input').focus();
      }
    };
  }
}
