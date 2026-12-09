const palettes = {
  city: [146.83, 220, 329.63, 0.14],
  forest: [174.61, 261.63, 392, 0.12],
  ocean: [98, 146.83, 220, 0.27],
  mountains: [123.47, 185, 277.18, 0.23],
  palace: [196, 293.66, 440, 0.085],
  caves: [87.31, 130.81, 207.65, 0.18],
};
export class AudioSystem {
  constructor(settings) {
    this.s = settings;
    this.region = 'city';
    this.nextChime = 0;
    this.nextStep = 0;
  }
  async unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      this.music = c.createGain();
      this.fx = c.createGain();
      this.music.connect(this.master);
      this.fx.connect(this.master);
      this.master.connect(c.destination);
      const noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate),
        data = noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        last = (last + (Math.random() * 2 - 1) * 0.035) / 1.025;
        data[i] = last * 2.9;
      }
      this.wind = c.createBufferSource();
      this.wind.buffer = noise;
      this.wind.loop = true;
      this.filter = c.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 620;
      this.windGain = c.createGain();
      this.wind.connect(this.filter).connect(this.windGain).connect(this.fx);
      this.wind.start();
      const impulse = c.createBuffer(2, c.sampleRate * 2.8, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const a = impulse.getChannelData(ch);
        for (let i = 0; i < a.length; i++)
          a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 3.4);
      }
      this.reverb = c.createConvolver();
      this.reverb.buffer = impulse;
      this.wet = c.createGain();
      this.reverb.connect(this.wet).connect(this.music);
      this.drones = [0, 1, 2].map((i) => {
        const o = c.createOscillator(),
          g = c.createGain();
        o.type = 'sine';
        g.gain.value = 0.019 / (i + 1);
        o.connect(g).connect(this.music);
        o.start();
        return o;
      });
      this.apply();
      this.setRegion(this.region);
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {});
  }
  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.s.muted ? 0 : this.s.master, t, 0.14);
    this.music.gain.setTargetAtTime(this.s.music, t, 0.13);
    this.fx.gain.setTargetAtTime(this.s.effects, t, 0.13);
  }
  setRegion(id) {
    this.region = id;
    if (!this.ctx) return;
    const p = palettes[id],
      t = this.ctx.currentTime;
    this.drones.forEach((o, i) => o.frequency.setTargetAtTime(p[i] / 2, t, 1.1));
    this.windGain.gain.setTargetAtTime(p[3], t, 1.6);
    this.wet.gain.setTargetAtTime(id === 'palace' || id === 'caves' ? 0.44 : 0.16, t, 0.7);
  }
  note(freq, duration = 0.55, strength = 0.07, bus = this.fx, type = 'sine') {
    if (!this.ctx || this.s.muted) return;
    const t = this.ctx.currentTime,
      o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(strength, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g);
    g.connect(bus);
    g.connect(this.reverb);
    o.start(t);
    o.stop(t + duration + 0.02);
    o.onended = () => {
      o.disconnect();
      g.disconnect();
    };
  }
  chime() {
    this.note(659.25, 1.1, 0.07);
    this.note(987.77, 1.6, 0.04);
    this.note(1318.51, 1.8, 0.019);
  }
  click() {
    this.note(660, 0.11, 0.024);
  }
  update(t, moving, grounded, underwater) {
    if (!this.ctx || this.s.muted) return;
    if (t > this.nextChime) {
      this.nextChime = t + 5 + Math.random() * 8;
      this.note(palettes[this.region][Math.floor(Math.random() * 3)] * 2, 2.5, 0.017, this.music);
    }
    if (t > this.nextStep && moving > 1 && grounded) {
      this.nextStep = t + 2.4 / moving;
      this.note(85 + Math.random() * 24, 0.12, 0.042);
      this.note(1100 + Math.random() * 330, 0.09, 0.006);
    }
    const target = underwater ? 155 : 650 + Math.sin(t * 0.44) * (this.region === 'ocean' ? 290 : 90);
    this.filter.frequency.setTargetAtTime(target, this.ctx.currentTime, 0.3);
  }
  pause(paused) {
    if (this.ctx) {
      if (paused) this.ctx.suspend().catch(() => {});
      else this.ctx.resume().catch(() => {});
    }
  }
  dispose() {
    this.ctx?.close();
  }
}
