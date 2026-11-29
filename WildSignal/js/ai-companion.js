import * as T from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { sites, nearest, ground } from './land.js';
import { REFLECTION_LAYER } from './geometry.js';
import { wispHousing } from './craft.js';
export class Companion {
  constructor(scene, obstacles, record) {
    this.group = new T.Group();
    scene.add(this.group);
    this.group.visible = false;
    this.obstacles = obstacles;
    this.record = record;
    this.history = [];
    this.mode = 'Field intelligence';
    this.api = false;
    this.loaded = false;
  }
  async prepare() {
    if (this.loaded) return;
    this.loaded = true;
    const model = await new GLTFLoader().loadAsync('assets/models/wisp.glb');
    this.group.add(model.scene);
    model.scene.traverse((part) => {
      if (!part.isMesh) return;
      if (part.material.metalness > .5) part.layers.set(REFLECTION_LAYER);
      else part.layers.enable(REFLECTION_LAYER);
    });
    model.scene.add(wispHousing());
    model.scene.scale.setScalar(0.64);
  }
  async connect() {
    try {
      const r = await fetch('index.html', { method: 'HEAD', cache: 'no-store' });
      this.api = r.headers.get('X-Wildsignal-Companion') === 'online';
    } catch {}
    this.mode = this.api ? 'AI uplink' : 'Local field intelligence';
  }
  update(dt, t, player) {
    let x = player.p.x + Math.cos(player.yaw) * 1.85 - Math.sin(player.yaw) * 3.4,
      z = player.p.z - Math.sin(player.yaw) * 1.85 - Math.cos(player.yaw) * 3.4;
    let y = Math.max(player.p.y + 1.72, ground(x, z) + 1.65);
    if (this.obstacles.hit(x, z, y, 0.28)) {
      x = player.p.x - 1.1 * Math.cos(player.yaw);
      z = player.p.z + 1.1 * Math.sin(player.yaw);
      y = Math.max(player.p.y + 2.15, ground(x, z) + 1.75);
    }
    const pos = this.group.position;
    const nx = T.MathUtils.damp(pos.x, x, 3, dt),
      nz = T.MathUtils.damp(pos.z, z, 3, dt);
    if (this.obstacles.hit(nx, nz, pos.y, 0.17)) y = Math.max(y, pos.y + 0.65);
    else {
      pos.x = nx;
      pos.z = nz;
    }
    pos.y = T.MathUtils.damp(pos.y, y + Math.sin(t * 1.8) * 0.15, 4, dt);
    if (pos.distanceTo(player.p) > 9) pos.set(x, y, z);
    this.group.rotation.y = t * 0.58;
  }
  local(q, pos) {
    let site = nearest(pos.x, pos.z),
      r = this.record,
      text = q.toLowerCase(),
      next = [...sites]
        .filter((s) => !r.discovered.has(s.id))
        .sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z))[0];
    if (/cave|grotto|waterfall/.test(text))
      return 'Veilfall Grotto is northwest of the lake. Follow the western forest trail to a lantern beside the cascade. The old surveyors left a star chart inside.';
    if (/puzzle|glyph|hint|statue|switch|order/.test(text))
      return r.items.has('seal')
        ? 'The archive seal is open. The gilded astrolabe rests on the far side of the arch.'
        : 'Three glyphs guard the archive. Read the stone sentinel beside the arch: a leaf drinks the water, then reaches for the sun.';
    if (/ruin|archive|ancient/.test(text))
      return sites[2].desc + ' Cross the timber bridge from the east bank. ' + sites[2].tip;
    if (/where.*next|suggest|recommend|route|explore next/.test(text))
      return next
        ? `Let’s survey ${next.name}. ${this.bearing(pos, next)}. ${next.tip} You can pin it in the field journal.`
        : 'We have mapped all five locations. Look in your journal’s finds section for any missing artifacts.';
    if (/discover|progress|remember|journal|found/.test(text))
      return `Your journal records ${r.discovered.size} of five locations and ${r.items.size} of six field finds. ${r.session.size ? 'On this expedition we’ve visited ' + [...r.session].map((id) => sites.find((s) => s.id === id).name).join(', ') + '.' : 'Our current expedition has only just begun.'}`;
    if (/near|interesting|hidden|collect|treasure/.test(text))
      return `Our nearest survey site is ${site.name}. ${site.tip} ${this.bearing(pos, site)}.`;
    if (/control|how.*play|interact/.test(text))
      return 'Use WASD to walk and the mouse to look. Aim at a glowing find or a door and press E. J opens your field journal; C brings me back.';
    for (const s of sites)
      if (text.includes(s.id) || text.includes(s.name.toLowerCase()))
        return `${s.desc} ${this.bearing(pos, s)}.`;
    if (/place|where|here|area|surrounding/.test(text))
      return `This is Halcyon Reach, near ${site.name}. ${site.desc} ${site.tip}`;
    if (/who|wisp|hello|hi\b/.test(text))
      return 'I’m Wisp, your survey companion. I remember our discoveries and can interpret the archive glyphs. Ask me about a location, a hidden find, or our next stop.';
    return `My field notes cover this valley’s trails, relics and ruins. Near ${site.name}, one detail stands out: ${site.tip} Would you like a route to our next discovery?`;
  }
  observe(content) {
    this.history.push({ role: 'assistant', content });
    if (this.history.length > 60) this.history.shift();
  }
  bearing(pos, site) {
    const x = site.x - pos.x,
      z = site.z - pos.z,
      d = Math.round(Math.hypot(x, z));
    return d < 8
      ? 'We are at the site'
      : `It’s ${d} m ${['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round((Math.atan2(x, -z) * 4) / Math.PI + 8) % 8]} of us`;
  }
  async ask(question, pos) {
    let answer;
    if (this.api) {
      try {
        const r = await fetch('api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            question,
            history: this.history.slice(-8),
            context: {
              location: nearest(pos.x, pos.z).name,
              position: [Math.round(pos.x), Math.round(pos.z)],
              discoveries: [...this.record.discovered],
              finds: [...this.record.items],
              fieldNotes: sites.map(({ name, desc, tip, x, z }) => ({
                name,
                desc,
                tip,
                x,
                z,
              })),
            },
          }),
          signal: AbortSignal.timeout(20000),
        });
        if (r.ok) {
          const v = await r.json();
          if (typeof v.answer === 'string') answer = v.answer;
        }
      } catch {}
      if (!answer) this.mode = 'Local field intelligence · uplink unavailable';
    }
    answer = answer || this.local(question, pos);
    this.history.push(
      {
        role: 'user',
        content: question,
      },
      {
        role: 'assistant',
        content: answer,
      },
    );
    if (this.history.length > 60) this.history.splice(0, 2);
    return answer;
  }
}
