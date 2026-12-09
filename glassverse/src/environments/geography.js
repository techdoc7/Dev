import { smooth, clamp } from '../core/geometry.js';

export function bedHeight(x, z) {
  const coast = Math.max(
    smooth(148, 232, -z),
    smooth(108, 157, -x) * (1 - smooth(42, 150, z)),
    smooth(115, 178, x) * (1 - smooth(5, 122, z)),
  );
  const ripple = Math.sin(x * 0.029 + z * 0.014) * 1.7 + Math.cos(z * 0.042 - x * 0.013) * 1.1;
  const hill =
    smooth(257, 409, -z) *
    (22 + 13 * Math.sin(x * 0.03 + z * 0.018) + 9 * Math.cos(x * 0.051 - z * 0.024));
  let h = -6.5 + coast * (12 + ripple + hill) + (1 - coast) * ripple * 0.5;
  // A natural cut through the west ridge leaves the cave galleries below the summit.
  const vault = (1 - smooth(13, 44, Math.abs(x + 291))) * (1 - smooth(32, 68, Math.abs(z + 352)));
  h = h * (1 - vault) + 6.2 * vault;
  const court = (1 - smooth(28, 61, Math.abs(x - 176))) * (1 - smooth(28, 57, Math.abs(z + 237)));
  return h * (1 - court) + 6.4 * court;
}
export const ROUTES = [
  {
    id: 'meridian',
    width: 11.4,
    rail: true,
    points: [
      [0, 3.1, 260],
      [4, 4.5, 229],
      [1, 5.5, 148],
      [0, 6.3, 84],
      [0, 6.1, 10],
      [0, 5.7, -55],
      [0, 6, -117],
    ],
  },
  {
    id: 'forest-walk',
    width: 7,
    rail: true,
    points: [
      [0, 5.7, -55],
      [-46, 5.8, -61],
      [-91, 6.1, -82],
      [-126, 6.8, -102],
      [-166, 6.3, -125],
      [-214, 6, -157],
    ],
  },
  {
    id: 'palace-walk',
    width: 8.5,
    rail: true,
    points: [
      [0, 5.7, -55],
      [43, 5.7, -68],
      [89, 6, -91],
      [126, 6.5, -130],
      [157, 6.7, -160],
      [176, 6.6, -193],
    ],
  },
  {
    id: 'north-walk',
    width: 6,
    rail: false,
    points: [
      [-214, 6, -157],
      [-198, 7, -202],
      [-178, 7.5, -249],
      [-158, 12, -288],
      [-149, 21, -326],
      [-127, 31, -357],
      [-117, 40, -390],
    ],
  },
  {
    id: 'ridge-trail',
    width: 4.5,
    rail: false,
    points: [
      [-158, 12, -288],
      [-203, 15, -291],
      [-246, 12, -296],
      [-281, 7, -308],
      [-291, 6.3, -328],
      [-291, 6.3, -375],
    ],
  },
  {
    id: 'shore-walk',
    width: 4.8,
    rail: false,
    points: [
      [3, 3.5, 242],
      [15, 2, 250],
      [23, -0.5, 261],
      [30, -5, 270],
    ],
  },
  {
    id: 'tidal-gallery',
    width: 4.2,
    rail: false,
    points: [
      [-46, 5.8, -61],
      [-46, 5.6, -52],
      [-41, 2.4, -36],
      [-36, -1, -23],
      [-32, -3.4, -9],
      [-32, -3.4, 11],
      [-36, -1.4, 28],
      [-43, 1.8, 37],
    ],
  },
];
export const segments = ROUTES.flatMap((route) =>
  route.points.slice(1).map((b, i) => {
    const a = route.points[i],
      dx = b[0] - a[0],
      dz = b[2] - a[2],
      len = Math.hypot(dx, dz);
    return { route, a, b, dx, dz, len, nx: -dz / len, nz: dx / len };
  }),
);
export function pathClearance(x, z) {
  let nearest = Infinity;
  for (const s of segments) {
    const t = clamp(((x - s.a[0]) * s.dx + (z - s.a[2]) * s.dz) / s.len ** 2, 0, 1);
    nearest = Math.min(
      nearest,
      Math.hypot(x - s.a[0] - t * s.dx, z - s.a[2] - t * s.dz) - s.route.width * 0.5,
    );
  }
  return nearest;
}
export const gallerySegments = segments.filter((s) => s.route.id === 'tidal-gallery');
export function insideGallery(x, y, z) {
  if (x < -49 || x > -29 || z < -63 || z > 40) return false;
  for (const s of gallerySegments) {
    const t = clamp(((x - s.a[0]) * s.dx + (z - s.a[2]) * s.dz) / s.len ** 2, 0, 1),
      floor = s.a[1] + (s.b[1] - s.a[1]) * t;
    if (
      y >= floor - 0.35 &&
      y < floor + 3.3 &&
      Math.hypot(x - s.a[0] - t * s.dx, z - s.a[2] - t * s.dz) < 2.16
    )
      return true;
  }
  return false;
}
export function groundHeight(x, z, maxSurface = Infinity) {
  let h = bedHeight(x, z);
  for (const s of segments) {
    const t = ((x - s.a[0]) * s.dx + (z - s.a[2]) * s.dz) / (s.len * s.len);
    if (t < 0 || t > 1) continue;
    const surface = s.a[1] + t * (s.b[1] - s.a[1]);
    if (
      surface <= maxSurface &&
      (s.a[0] + t * s.dx - x) ** 2 + (s.a[2] + t * s.dz - z) ** 2 < (s.route.width * 0.5 + 0.12) ** 2
    )
      h = Math.max(h, surface);
  }
  if (maxSurface >= 6 && Math.hypot(x, z + 103) < 26) h = Math.max(h, 6);
  if (maxSurface >= 4.5 && Math.hypot(x - 4, z - 229) < 11) h = Math.max(h, 4.5);
  if (maxSurface >= 10.4 && Math.abs(x - 176) < 22 && z < -211 && z > -265) h = Math.max(h, 10.4);
  if (Math.abs(x - 176) < 14 && z <= -192 && z >= -212)
    h = Math.max(h, 6.6 + Math.floor((-192 - z) / 1.2) * 0.235);
  return h;
}
