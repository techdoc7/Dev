export class Soundscape {
  constructor(settings) {
    this.settings = settings;
    this.timer = 0;
    this.musicTimer = 0;
  }
  async start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 3, this.ctx.sampleRate);
      let a = buffer.getChannelData(0),
        v = 0;
      for (let i = 0; i < a.length; i++) {
        v = (v + 0.035 * (Math.random() * 2 - 1)) / 1.035;
        a[i] = v * 4.2;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      this.wind = this.ctx.createBiquadFilter();
      this.wind.type = 'lowpass';
      this.wind.frequency.value = 650;
      noise.connect(this.wind);
      this.wind.connect(this.master);
      noise.start();
      this.water = this.ctx.createGain();
      this.water.gain.value = 0;
      const high = this.ctx.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.value = 1100;
      noise.connect(high);
      high.connect(this.water);
      this.water.connect(this.master);
    }
    try {
      await this.ctx.resume();
    } catch {}
    this.volume();
  }
  volume() {
    if (this.ctx)
      this.master.gain.setTargetAtTime(
        this.settings.muted ? 0 : this.settings.volume * 0.5,
        this.ctx.currentTime,
        0.1,
      );
  }
  tone(hz, duration, vol, type = 'sine', end = hz, delay = 0) {
    if (!this.ctx || this.settings.muted) return;
    const t = this.ctx.currentTime + delay,
      o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(end, t + duration);
    g.gain.setValueAtTime(0.00001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.15, duration * 0.18));
    g.gain.exponentialRampToValueAtTime(0.00001, t + duration);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + duration + 0.02);
    o.onended = () => {
      g.disconnect();
      o.disconnect();
    };
  }
  chime() {
    this.tone(523, 0.5, 0.16);
    this.tone(784, 0.8, 0.085, 'sine', 784, 0.14);
  }
  footstep(wet) {
    this.tone(wet ? 215 : 105, 0.115, 0.22, 'triangle', wet ? 73 : 42);
  }
  update(dt, site, pos, hour) {
    if (!this.ctx || this.settings.muted) return;
    const t = this.ctx.currentTime,
      cave = site.id === 'falls' && Math.hypot(pos.x + 51, pos.z + 74) < 7;
    this.wind.frequency.setTargetAtTime(cave ? 190 : 550 + 170 * Math.sin(t * 0.12), t, 1);
    const fallsDistance = Math.hypot(pos.x + 39, pos.z + 68);
    const rush = 4.8 / (1 + (fallsDistance / 12) ** 2);
    this.water.gain.setTargetAtTime((site.id === 'lake' ? 1.1 : .11) + rush, t, .65);
    this.timer -= dt;
    this.musicTimer -= dt;
    if (this.timer < 0) {
      this.timer = 2 + Math.random() * 5;
      if (!cave && hour > 5 && hour < 19) {
        const f = 1700 + Math.random() * 950;
        this.tone(f, 0.16, 0.062, 'sine', f * 1.55);
        this.tone(f * 1.24, 0.14, 0.046, 'sine', f, 0.23);
      } else this.tone(65, 2, 0.08);
    }
    if (this.musicTimer < 0) {
      this.musicTimer = 7.5;
      let notes = [130.81, 164.81, 196, 246.94],
        f = notes[Math.floor(t / 8) % 4];
      this.tone(f, 6, 0.033);
      this.tone(f * 1.5, 5, 0.02, 'sine', f * 1.5, 1.2);
    }
  }
  dispose() {
    this.ctx?.close();
  }
}
