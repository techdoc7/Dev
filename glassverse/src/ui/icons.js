const paths = {
  eye: '<path d="M2 12s3.9-6.6 10-6.6S22 12 22 12s-3.9 6.6-10 6.6S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
  explore: '<path d="m20 4-5.2 14.2-3.3-5.7L5 10z"/><path d="m11.5 12.5 5.1-5.1"/>',
  map: '<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15M15 6v15"/>',
  book: '<path d="M3 4.5c3-.8 6.2-.6 9 1.5 2.8-2.1 6-2.3 9-1.5V19c-3-.8-6.4-.4-9 1.6-2.6-2-6-2.4-9-1.6zM12 6v14"/>',
  settings:
    '<path d="M3 7h5m5 0h8M3 17h10m5 0h3"/><circle cx="10.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  sound: '<path d="m4 9 4 0 5-4v14l-5-4H4zM16 8c2.2 2 2.2 6 0 8m3-11c4.1 4 4.1 10 0 14"/>',
  mute: '<path d="m3 9 4 0 5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"/>',
  coords:
    '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.6"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  mouse: '<rect x="6.1" y="2.5" width="11.8" height="19" rx="5.9"/><path d="M12 3v6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  'up-right': '<path d="M6 18 18 6M7 6h11v11"/>',
  chat: '<path d="M5 3.8h14a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H10l-5.4 3.6V17H5a2 2 0 0 1-2-2V5.8a2 2 0 0 1 2-2z"/><path d="M7 9.8h2m2 0h2m2 0h2"/>',
  prism: '<path d="m12 2 8 8-8 12-8-12zM4 10h16M12 2l-2.5 8L12 22l2.5-12z"/>',
  focus: '<path d="M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4"/><circle cx="12" cy="12" r="3.2"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  route:
    '<circle cx="5" cy="18" r="2.3"/><circle cx="19" cy="5" r="2.3"/><path d="M5 15.7V11a3 3 0 0 1 3-3h5a3 3 0 0 1 0 6h-1"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  up: '<path d="m5 13 7-7 7 7m-7-7v14"/>',
  hand: '<path d="M8 12V6a1.6 1.6 0 0 1 3.2 0v4-6a1.6 1.6 0 0 1 3.2 0v6-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6.5 7-2.4 0-4.5-1.1-5.7-3.1l-4.5-6a1.6 1.6 0 0 1 2.5-1.9z"/>',
  mic: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21m-4 0h8"/>',
  send: '<path d="m3 10 18-7-6.6 18-3.3-8zM11 13l8-8"/>',
  moon: '<path d="M19.8 14.6A8.5 8.5 0 0 1 9.4 4.2a8.5 8.5 0 1 0 10.4 10.4z"/>',
  sunset: '<path d="M3 18h18M6.5 15a5.5 5.5 0 0 1 11 0M12 3v3M4 8l2 2m12 0 2-2M2 15h2m16 0h2"/>',
  cycle: '<path d="M4 11a8 8 0 0 1 13-5l3 2M20 3v5h-5M20 13a8 8 0 0 1-13 5l-3-2m0 5v-5h5"/>',
  film: '<rect x="2.5" y="5" width="14" height="14" rx="2"/><path d="m16.5 10 5-3v10l-5-3z"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  lock: '<rect x="5.5" y="10" width="13" height="11" rx="2"/><path d="M8.5 10V6a3.5 3.5 0 0 1 7 0v4"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2.2"/>',
  leaf: '<path d="M4 18C0 6 10 4 21 3c-.7 11-3.3 20-16 16L17 7"/>',
  layers: '<path d="m2 8 10-5 10 5-10 5zM3 12l9 5 9-5m-18 4 9 5 9-5"/>',
  keyboard:
    '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1m-11 3h9"/>',
  audio: '<path d="M3 10v4m4-8v12m5-16v20m5-16v12m4-8v4"/>',
};
export const icon = (id, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[id] || ''}</svg>`;
export function fillIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
}
export const avatar = `<svg viewBox="0 0 64 76" aria-hidden="true" fill="none"><ellipse cx="31" cy="69" rx="11" ry="2" fill="#c7dccb" opacity=".16"/><g stroke="#dcece1" stroke-width=".65" stroke-linejoin="round"><path d="M35 5 14 29l12 35 22-34z" fill="#89aa9e"/><path d="m35 5-8 26-13-2z" fill="#e4f4e4"/><path d="m35 5 13 25-21 1z" fill="#b0c4b8"/><path d="m35 5 3 24 10 1z" fill="#5b7c76"/><path d="m27 31-1 33-12-35z" fill="#597d74"/><path d="m27 31 21-1-22 34z" fill="#9dbbac"/><path d="m38 29-12 35 5-32z" fill="#dceedd"/><path d="m21 25 5 33 1-27z" fill="#f5fff4" opacity=".7"/></g><g stroke="#c5dbb5" opacity=".6" stroke-width=".6"><ellipse cx="31" cy="37" rx="28" ry="8" transform="rotate(-24 31 37)" stroke-dasharray="28 5 12 38"/><path d="m52 11 1.2 2.8L56 15l-2.8 1.2L52 19l-1-2.8L48 15l3-1.2z"/></g><circle cx="6" cy="47" r="1.3" fill="#e1efbd"/></svg>`;
