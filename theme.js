(() => {
  const key = 'earth-explorer-theme';
  const system = matchMedia('(prefers-color-scheme: dark)');

  function storedTheme() {
    try {
      const stored = localStorage.getItem(key);
      return stored === 'dark' || stored === 'light' ? stored : null;
    } catch {
      return null;
    }
  }

  let choice = storedTheme();

  function applyTheme() {
    const mode = choice || (system.matches ? 'dark' : 'light');
    const changed = document.documentElement.dataset.theme !== mode;
    document.documentElement.dataset.theme = mode;
    const button = document.querySelector('[data-theme-toggle]');
    if (button) {
      button.setAttribute('aria-pressed', String(mode === 'dark'));
      button.title = mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    }
    if (changed) window.dispatchEvent(new Event('earth-theme-change'));
  }

  applyTheme();

  async function addMobileNavigation() {
    const header = document.querySelector('.atlas-bar, body[data-topic] > header .bar, .map-header');
    const controls = header?.querySelector('nav, .atlas-header-actions, .map-header-actions');
    if (!controls || typeof window.HTMLDialogElement?.prototype.showModal !== 'function') return;
    const {topics} = await import('./topics.js');
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'atlas-mobile-menu';
    menu.textContent = 'Menu';
    menu.setAttribute('aria-controls', 'atlas-mobile-drawer');
    menu.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-haspopup', 'dialog');

    const drawer = document.createElement('dialog');
    drawer.id = 'atlas-mobile-drawer';
    drawer.setAttribute('aria-labelledby', 'atlas-drawer-title');
    const heading = document.createElement('div');
    heading.className = 'atlas-drawer-heading';
    const title = document.createElement('h2');
    title.id = 'atlas-drawer-title';
    title.textContent = 'Earth Explorer';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.autofocus = true;
    heading.append(title, close);

    const links = document.createElement('nav');
    links.setAttribute('aria-label', 'Mobile navigation');
    const pages = [
      ['./', 'Dashboard'], ['globe.html', '3D Globe'], ['places.html', 'City directory'],
      ...Object.entries(topics).map(([slug, topic]) => [slug + '.html', topic.title]),
    ];
    for (const [href, label] of pages) {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = label;
      if (link.pathname === location.pathname ||
          (href === './' && location.pathname === new URL('index.html', link.href).pathname)) {
        link.setAttribute('aria-current', 'page');
      }
      links.append(link);
    }

    drawer.append(heading, links);
    document.body.append(drawer);
    controls.insertBefore(menu, controls.matches('nav') ? controls.lastElementChild : null);
    document.body.classList.add('atlas-mobile-ready');
    menu.addEventListener('click', () => {
      drawer.showModal();
      menu.setAttribute('aria-expanded', 'true');
    });
    close.addEventListener('click', () => drawer.close());
    drawer.addEventListener('click', event => {
      if (event.target === drawer) drawer.close();
    });
    drawer.addEventListener('close', () => menu.setAttribute('aria-expanded', 'false'));
    window.addEventListener('pageshow', event => {
      if (event.persisted && drawer.open) drawer.close();
    });
    matchMedia('(max-width: 800px)').addEventListener('change', event => {
      if (!event.matches && drawer.open) drawer.close();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();
    addMobileNavigation().catch(() => {});
    document.querySelector('[data-theme-toggle]')?.addEventListener('click', () => {
      choice = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, choice); } catch { /* Keep the current page preference. */ }
      applyTheme();
    });
  }, {once:true});
  system.addEventListener('change', () => { if (!choice) applyTheme(); });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      choice = storedTheme();
      applyTheme();
    }
  });
})();
