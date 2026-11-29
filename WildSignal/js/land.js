// Shared survey data. Coordinates are metres; north is negative Z.
export const sites = [
  {
    id: 'lake',
    name: 'Lumen Lake',
    biome: 'Alpine lakeside',
    x: 7,
    z: 66,
    glyph: 'waves',
    desc: 'Glacial water gathers beneath the old survey pier. A ferry once carried the valley’s stargazers across this lake.',
    tip: 'Look beneath the lantern at the end of the pier.',
  },
  {
    id: 'forest',
    name: 'Whisperwood',
    biome: 'Old-growth forest',
    x: -60,
    z: 48,
    glyph: 'tree',
    desc: 'Amber mushrooms trace a forgotten trail between the firs. The oldest trees still carry the surveyors’ brass markers.',
    tip: 'Follow the amber mushrooms to the hollow grove.',
  },
  {
    id: 'ruins',
    name: 'The Sunken Archive',
    biome: 'Ancient ruins',
    x: 32,
    z: 5,
    glyph: 'arch',
    desc: 'A broken observatory stands on a rocky island. Three glyphs once opened its sealed archive.',
    tip: 'The statue remembers the order: leaf, wave, then sun.',
  },
  {
    id: 'village',
    name: 'Alderwick',
    biome: 'Abandoned village',
    x: 76,
    z: -42,
    glyph: 'house',
    desc: 'Weathered cottages overlook the eastern shore. Their keepers left a logbook when the beacon went dark.',
    tip: 'The keeper’s cottage has a copper-coloured door.',
  },
  {
    id: 'falls',
    name: 'Veilfall Grotto',
    biome: 'Mountain waterfall',
    x: -50,
    z: -68,
    glyph: 'mountain',
    desc: 'Snowmelt spills from a dark escarpment. Just beside the falls, a lantern marks a sheltered cavern.',
    tip: 'Step inside the rock arch beside the cascade.',
  },
];
export const paths = [
  [
    [7, 85],
    [7, 66],
    [22, 52],
    [46, 38],
    [59, 16],
    [67, -13],
    [76, -42],
  ],
  [
    [7, 85],
    [-17, 64],
    [-39, 54],
    [-60, 48],
    [-72, 20],
    [-69, -25],
    [-60, -54],
    [-50, -68],
  ],
  [
    [59, 16],
    [46, 12],
    [32, 5],
  ],
];
export const viewpoints = [
  {
    name: 'Lumen Overlook',
    pos: [8, 34, 100],
    look: [2, 23, -74],
    marker: 'Lumen Lake',
    mark: [12, 1, -8],
    coords: '46° 18′ N · 11° 52′ E',
  },
  {
    name: 'Whisperwood',
    pos: [-35, 14, 69],
    look: [-65, 11, 37],
    marker: 'Old-growth grove',
    mark: [-60, 10, 48],
    coords: '46° 19′ N · 11° 49′ E',
  },
  {
    name: 'The Sunken Archive',
    pos: [57, 18, 44],
    look: [29, 9, 3],
    marker: 'The observatory',
    mark: [31, 13, 3],
    coords: '46° 21′ N · 11° 53′ E',
  },
  {
    name: 'Alderwick',
    pos: [70, 23, -7],
    look: [77, 10, -49],
    marker: 'Keeper’s cottage',
    mark: [76, 9, -42],
    coords: '46° 23′ N · 11° 56′ E',
  },
  {
    name: 'Veilfall Grotto',
    pos: [-26, 13, -32],
    look: [-48, 14, -72],
    marker: 'Veilfall cascade',
    mark: [-49, 14, -75],
    coords: '46° 24′ N · 11° 48′ E',
  },
];
export function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function hash(x, z) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z),
    a = smooth(0, 1, x - i),
    b = smooth(0, 1, z - j);
  return (
    (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) +
    (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b
  );
}
export function pathDistance(x, z) {
  let d = 1e6;
  for (const path of paths)
    for (let i = 1; i < path.length; i++) {
      let [a, b] = path[i - 1],
        [c, e] = path[i],
        u = c - a,
        v = e - b,
        t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v), 0, 1);
      d = Math.min(d, (x - a - u * t) ** 2 + (z - b - v * t) ** 2);
    }
  return Math.sqrt(d);
}
let sampleMountain = () => -Infinity;
export function registerRelief(sample) {
  sampleMountain = sample;
}
const foundations = [
  [76, -42],
  [86, -55],
  [67, -56],
  [91, -35],
];
function baseHeight(x, z) {
  const dx = x - 5 * Math.sin(z * 0.041),
    dz = z + 17;
  const coast = (Math.sqrt((dx / 53) ** 2 + (dz / 84) ** 2) - 1) * 47;
  const bank = coast + 3.4 * Math.sin(z * 0.11 + x * 0.055) + 2.4 * Math.sin(x * 0.16 - z * 0.08);
  let y = clamp(bank * 0.44, -8, 9) + (noise(x * 0.055, z * 0.055) - 0.45) * 2.4;
  y +=
    smooth(4, 35, bank) *
    (3.3 * Math.sin(x * 0.067 + z * 0.03) + 3 * Math.cos(z * 0.084) + 2 * noise(x * 0.15, z * 0.15));
  y += 18 * Math.exp(-((x - 7) ** 2 / 1200 + (z - 103) ** 2 / 340));
  const island =
    9.8 - Math.sqrt(((x - 32) * 0.8) ** 2 + ((z - 5) * 1.16) ** 2) * 0.48 + noise(x * 0.2, z * 0.2) * 1.2;
  y = Math.max(y, island);
  const ridge = smooth(-63, -157, z) * (18 + 22 * noise(x * 0.019, z * 0.022) + 9 * Math.sin(x * 0.046));
  y += ridge;
  const riverX = -39 + (z + 72) * 0.59 + Math.sin((z + 72) * 0.13) * 1.5;
  const river = smooth(-86, -73, z) * (1 - smooth(-42, -31, z)) * (1 - smooth(2, 6, Math.abs(x - riverX)));
  y += (Math.min(y, -1.4) - y) * river;
  return y;
}
export function valleyHeight(x, z) {
  let y = baseHeight(x, z);
  if (x > 57 && x < 100 && z < -27 && z > -65)
    for (const [cx, cz] of foundations) {
      const d = Math.max(Math.abs(cx - x) - 3.6, Math.abs(cz - z) - 3.4);
      if (d < 2.4) y += (baseHeight(cx, cz) - y) * (1 - smooth(0, 2.4, d));
    }
  return y;
}
export function height(x, z) {
  const valley = valleyHeight(x, z);
  return z < -80 ? Math.max(valley, sampleMountain(x, z)) : valley;
}
export function ground(x, z) {
  let y = height(x, z);
  const t = ((x - 36) * 23 + (z - 8) * 8) / 593;
  if (t >= 0 && t <= 1 && Math.abs((z - 8) * 23 - (x - 36) * 8) / Math.sqrt(593) < 1.55)
    y = Math.max(y, 8.8 + (height(59, 16) - 8.8) * t);
  if (Math.abs(x - 7) < 1.7 && z >= 53 && z < 72) y = Math.max(y, 2.75);
  return Math.max(y, -0.55);
}
export function nearest(x, z) {
  return sites.reduce(
    (s, p) => (Math.hypot(x - p.x, z - p.z) < Math.hypot(x - s.x, z - s.z) ? p : s),
    sites[0],
  );
}
