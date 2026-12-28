(() => {
  'use strict';

  const catalog = document.querySelector('#catalog');
  const projects = Array.from(catalog.querySelectorAll('.project'));
  const search = document.querySelector('#search');
  const count = document.querySelector('#count');
  const filters = document.querySelector('#filters');
  const layout = document.querySelector('#layout');
  const surprise = document.querySelector('#surprise');
  const categories = { games: 'Game', simulations: 'Simulation', tools: 'Tool', apps: 'App' };

  function icon(id) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    svg.setAttribute('aria-hidden', 'true');
    use.setAttribute('href', `#${id}`);
    svg.append(use);
    return svg;
  }

  // Keep the links and descriptions in the HTML usable without JavaScript.
  for (const project of projects) {
    const { category } = project.dataset;
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.append(icon(category), categories[category]);
    project.append(tag);
    project.querySelector('h3').append(icon('up-right'));
  }

  let activeCategory = 'all';
  function filterProjects() {
    const terms = search.value.trim().toLowerCase().split(/\s+/);
    let shown = 0;
    for (const project of projects) {
      const category = project.dataset.category;
      const text = `${project.textContent} ${category}`.toLowerCase();
      project.hidden = (activeCategory !== 'all' && activeCategory !== category) ||
        !terms.every(term => text.includes(term));
      if (!project.hidden) shown++;
    }
    count.textContent = shown;
    document.querySelector('#empty').hidden = shown !== 0;
    document.querySelector('#results').textContent = `${shown} ${shown === 1 ? 'project' : 'projects'} shown.`;
  }

  function selectCategory(category) {
    activeCategory = category;
    for (const option of filters.children) {
      option.setAttribute('aria-pressed', option.dataset.filter === category);
    }
    filterProjects();
  }

  filters.addEventListener('click', event => {
    const option = event.target.closest('button');
    if (option) selectCategory(option.dataset.filter);
  });
  search.addEventListener('input', filterProjects);
  document.querySelector('#reset').addEventListener('click', () => {
    search.value = '';
    selectCategory('all');
    search.focus();
  });

  function setLayout(value) {
    const list = value === 'list';
    catalog.classList.toggle('list', list);
    for (const option of layout.children) {
      option.setAttribute('aria-pressed', option.value === (list ? 'list' : 'grid'));
    }
  }
  try { setLayout(localStorage.getItem('devlab-layout')); } catch { /* Storage is optional. */ }
  layout.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    setLayout(button.value);
    try { localStorage.setItem('devlab-layout', button.value); } catch { /* Private browsing. */ }
  });

  // Surprise me only picks projects that can run directly on GitHub Pages.
  const playable = projects.filter(project => !project.dataset.requires);
  surprise.addEventListener('click', () => {
    playable[Math.floor(Math.random() * playable.length)].click();
  });

  const menu = document.querySelector('#menu');
  const nav = document.querySelector('#nav');
  function toggleMenu(open) {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', open);
    menu.querySelector('use').setAttribute('href', open ? '#close' : '#menu-icon');
    if (open) nav.querySelector('a').focus({ preventScroll: true });
  }
  menu.addEventListener('click', () => toggleMenu(!nav.classList.contains('open')));
  document.addEventListener('click', event => {
    if (nav.classList.contains('open') && !menu.contains(event.target)) toggleMenu(false);
  });
  document.addEventListener('focusin', event => {
    if (nav.classList.contains('open') && !nav.contains(event.target) && !menu.contains(event.target)) toggleMenu(false);
  });

  const header = document.querySelector('.site-header');
  const library = document.querySelector('.library');
  const about = document.querySelector('#about');
  let current;
  function updateNav() {
    const top = header.offsetHeight + 12;
    const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    const inLibrary = library.getBoundingClientRect().top <= top;
    const inAbout = about.getBoundingClientRect().top <= top ||
      (atBottom && (inLibrary || location.hash === '#about' || location.hash === '#now'));
    const section = inAbout ? '#about' : inLibrary ? '#projects' : '#home';
    if (section === current) return;
    current = section;
    nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
    nav.querySelector(`[href="${section}"]`).setAttribute('aria-current', 'location');
  }
  window.addEventListener('scroll', updateNav, { passive: true });
  window.addEventListener('resize', updateNav);

  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      toggleMenu(false);
      menu.focus();
    }
    if (event.target === search || event.target.isContentEditable) return;
    if (event.key === '/') {
      event.preventDefault();
      search.focus();
      search.select();
    }
    // Preserve the original 1–7 project shortcuts.
    const project = projects.find(item => item.dataset.key === event.key);
    if (project) project.click();
  });

  for (const element of [filters, count, menu, surprise, document.querySelector('.controls')]) {
    element.hidden = false;
  }
  filterProjects();
  updateNav();
  window.addEventListener('pageshow', filterProjects);
})();
