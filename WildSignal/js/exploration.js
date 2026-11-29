import { sites, clamp } from './land.js';
export const artifacts = {
  lens: 'Survey lens',
  seed: 'Amber seed',
  seal: 'Archive seal',
  astrolabe: 'Gilded astrolabe',
  log: 'Keeper’s log',
  chart: 'Star chart',
};
export class FieldRecord {
  constructor() {
    let data = {};
    try {
      data = JSON.parse(localStorage.getItem('wildsignal.field.v1')) || {};
    } catch {}
    const list = (v, valid) => new Set(Array.isArray(v) ? v.filter((x) => valid.includes(x)) : []);
    this.discovered = list(
      data.discovered,
      sites.map((s) => s.id),
    );
    this.items = list(data.items, Object.keys(artifacts));
    this.position =
      Array.isArray(data.position) && data.position.length === 3 && data.position.every(Number.isFinite)
        ? data.position
        : null;
    this.target = sites.find((s) => s.id === data.target)?.id || null;
    const boat = data.skiff;
    this.skiff = boat && [boat.x, boat.z, boat.heading].every(Number.isFinite) &&
      Math.abs(boat.x) < 145 && Math.abs(boat.z) < 145 ? { ...boat, aboard: boat.aboard === true } : null;
    this.hour = Number.isFinite(data.hour) ? clamp(data.hour, 0, 24) : 8.15;
    this.settings = {
      volume: 0.55,
      sensitivity: 1,
      quality: 'auto',
      muted: true,
      ...data.settings,
    };
    this.settings.volume = clamp(Number(this.settings.volume) || 0, 0, 1);
    this.settings.sensitivity = clamp(Number(this.settings.sensitivity) || 1, 0.3, 2);
    this.session = new Set();
  }
  get percent() {
    return Math.round(
      (100 * (this.items.size + this.discovered.size)) / (sites.length + Object.keys(artifacts).length),
    );
  }
  save() {
    try {
      localStorage.setItem(
        'wildsignal.field.v1',
        JSON.stringify({
          discovered: [...this.discovered],
          items: [...this.items],
          position: this.position,
          skiff: this.skiff,
          target: this.target,
          hour: this.hour,
          settings: this.settings,
        }),
      );
    } catch {
      /* The session remains playable with browser storage disabled. */
    }
  }
}
