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
  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();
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
