const paths = {
  play: '<path d="m6 4 14 8-14 8z" fill="currentColor" stroke="none"/>',
  arrowRight: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  arrowUpRight: '<path d="M6 18 18 6M7 6h11v11"/>',
  chevronRight: '<path d="m9 5 7 7-7 7"/>',
  chevronLeft: '<path d="m15 5-7 7 7 7"/>',
  keyboard:
    '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5.5 9h1m2 0h1m2 0h1m2 0h1m2 0h1M6 12h1m2 0h1m2 0h1m2 0h1m2 0h1M8 15h8"/>',
  volumeOff: '<path d="m11 4-6 5H2v6h3l6 5zM16 9l6 6m0-6-6 6"/>',
  volume: '<path d="m11 4-6 5H2v6h3l6 5zM15 8c3 2 3 6 0 8m3-11c5 4 5 10 0 14"/>',
  flag: '<path d="M5 21V4q4-3 8 0t7 0v10q-4 3-8 0t-7 0"/>',
  pin: '<path d="M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 1 1 14 0Z"/><circle cx="12" cy="9" r="2"/>',
  crosshair: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="3"/>',
  waves: '<path d="M2 8q3-4 7 0t7 0 6 0M2 14q3-4 7 0t7 0 6 0M2 20q3-4 7 0t7 0 6 0"/>',
  tree: '<path d="m12 2 6 8h-3l6 8H3l6-8H6zM12 18v4"/>',
  arch: '<path d="M3 22V10a9 9 0 0 1 18 0v12h-5V10a4 4 0 0 0-8 0v12zM3 12h5m8 0h5M8 3l3 4m6-4-3 4"/>',
  house: '<path d="m2 11 10-9 10 9M5 9v12h14V9M10 21v-7h4v7"/>',
  mountain: '<path d="m2 20 8-15 5 9 3-5 5 11zM6 13l4-2 3 1"/>',
  book: '<path d="M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2zM12 6v15"/>',
  spark: '<path d="m12 2 3 7 6 3-6 3-3 7-3-7-6-3 6-3z"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  send: '<path d="m3 4 18 8-18 8 3-8zM6 12h15"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 7-2 7-7 3 3-7z"/>',
};
export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.spark}</svg>`;
}
export function drawIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) {
    const wrap = document.createElement('span');
    wrap.innerHTML = icon(el.dataset.icon);
    let svg = wrap.firstChild;
    for (const c of el.classList) svg.classList.add(c);
    el.replaceWith(svg);
  }
}
