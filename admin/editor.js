import {parseLiteral, locateDataset, toValue, serialize, serializeCompact, addToArray, removeFromArray, jsQuote} from './data-literal.js';
import {articleData, sanitizeArticleHtml} from '../articles.js';

const $ = selector => document.querySelector(selector);
const repo = 'Devvishal12/Earth-Explorer';
const repository = '/repos/' + repo;
const branch = 'main';
const status = $('#status');
const editor = $('#editor');
const source = $('#source');
const upload = $('#upload');
const adminTopic = document.body.dataset.adminTopic || '';
const adminPage = document.body.dataset.adminPage || '';
let credential = '';
let active;
let granted = '';
let scopes = '';
let mediaFiles = [];
const imagePath = /\.(?:png|jpe?g|webp|gif|svg|avif)$/i;

async function github(path, options = {}) {
  const response = await fetch('https://api.github.com' + path, {
    method: options.method || 'GET',
    headers: {
      Authorization: 'Bearer ' + credential,
      Accept: options.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      ...(options.payload && {'Content-Type':'application/json'}),
    },
    credentials:'omit',
    cache:'no-store',
    body: options.payload && JSON.stringify(options.payload),
  });
  granted = response.headers.get('x-accepted-github-permissions') || granted;
  scopes = response.headers.get('x-oauth-scopes') || scopes;
  if (!response.ok) {
    const purpose = path === '/user' ? 'account verification'
      : path === repository ? 'repository access'
      : path.includes('/git/trees/') ? 'reading repository files'
      : options.method === 'PUT' ? 'publishing to main'
      : options.method === 'DELETE' ? 'deleting from main' : 'opening the file';
    const body = await response.json().catch(() => ({}));
    const providerMessage = typeof body?.message === 'string' ? body.message : '';
    const reason = credential ? providerMessage.split(credential).join('[redacted]').slice(0,240) : '';
    const hint = response.status === 403 && /rate limit|abuse/i.test(providerMessage)
      ? 'Wait for GitHub’s rate limit before retrying.'
      : response.status === 403
        ? 'Check the token’s resource owner, Earth-Explorer repository selection and Contents: read and write.'
        : response.status === 401 ? 'Use a valid, unexpired token.'
        : response.status === 409 ? 'The file changed on GitHub after you opened it. Reopen the file, then publish again.' : '';
    const permissions = granted ? 'GitHub granted permissions: ' + granted + '.' : '';
    const error = new Error([`GitHub ${response.status} while ${purpose}.`,reason,hint,permissions].filter(Boolean).join(' '));
    error.status = response.status;
    throw error;
  }
  return options.raw ? response.text() : response.json();
}

async function run(callback) {
  if (document.querySelector('[aria-busy="true"]')) return;
  document.querySelector('main').setAttribute('aria-busy','true');
  status.textContent = 'Working…';
  try { await callback(); }
  catch (error) { status.textContent = error.message; }
  finally { document.querySelector('main').removeAttribute('aria-busy'); }
}

function contents(path) {
  const parts = path.trim().split('/');
  if (parts.some(part => !part || part === '.' || part === '..')) throw new Error('Enter a valid repository path.');
  return repository + '/contents/' + parts.map(encodeURIComponent).join('/');
}

function base64(bytes) {
  let data = '';
  for (let start = 0; start < bytes.length; start += 8192) {
    data += String.fromCharCode(...bytes.subarray(start,start + 8192));
  }
  return btoa(data);
}

async function diagnose(error) {
  const probes = [];
  const probe = async (label, path) => {
    try {
      await github(path);
      probes.push(label + ' allowed');
    } catch (probeError) {
      probes.push(label + ' blocked (' + probeError.status + ')');
    }
  };
  await probe('Contents read', repository + '/contents?ref=' + branch);
  await probe('Git ref read', repository + '/git/ref/heads/' + branch);
  await probe('Tree read', repository + '/git/trees/' + branch);
  const scopeNote = scopes ? ' Token scopes: ' + scopes + '.' : '';
  return [
    error.message,
    'Probes — ' + probes.join(', ') + '.',
    scopeNote,
    'For a fine-grained token set resource owner Devvishal12, select only Earth-Explorer, and set Repository permissions → Contents: Read and write.',
  ].filter(Boolean).join(' ');
}

$('#login').addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    credential = $('#token').value.trim();
    $('#token').value = '';
    try {
      const account = await github('/user');
      if (account.login.toLowerCase() !== repo.split('/')[0].toLowerCase()) {
        throw new Error('Connect with the Earth-Explorer repository owner account.');
      }
      const project = await github(repository);
      if (project.permissions?.push === false) throw new Error('GitHub reports no write access to Earth-Explorer.');
      let tree;
      let limited = false;
      try {
        tree = await github(repository + '/git/trees/' + branch + '?recursive=1');
      } catch (error) {
        if (error.status !== 403) throw error;
        try {
          tree = await github(repository + '/git/trees/' + branch);
          limited = true;
        } catch (fallbackError) {
          if (fallbackError.status !== 403) throw fallbackError;
          throw new Error(await diagnose(error));
        }
      }
      const blobs = tree.tree.filter(item => item.type === 'blob');
      $('#files').replaceChildren(...blobs.map(item => {
        const option = document.createElement('option');
        option.value = item.path;
        return option;
      }));
      mediaFiles = blobs.map(item => item.path).filter(path => imagePath.test(path));
      renderMedia();
      $('#login').hidden = true;
      $('#workspace').hidden = false;
      status.textContent = 'Connected as ' + account.login + '.'
        + (limited ? ' Recursive file listing was refused, so only top-level files are listed.' : ' Choose what to edit.');
      if (adminTopic) await openFile('topics.js');
      else if (adminPage === 'theme') await openFile('earth.css');
    } catch (error) {
      credential = '';
      throw error;
    }
  });
});

$('#disconnect').addEventListener('click', () => location.reload());

function renderMedia() {
  const grid = $('#media-grid');
  const panel = $('#media');
  if (!grid) return;
  if (adminPage === 'theme') { panel.hidden = true; return; }
  grid.replaceChildren(...mediaFiles.map(path => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'media-item';
    const image = document.createElement('img');
    image.loading = 'lazy';
    image.alt = path;
    const name = document.createElement('span');
    name.textContent = path;
    button.append(image, name);
    button.addEventListener('click', () => {
      const entries = $('#entries');
      const input = entries.dataset.mode === 'stories' ? entries.querySelector('input[data-index="3"]')
        : entries.dataset.mode === 'articles' ? entries.querySelector('input[name="article-image"]') : null;
      if (input) {
        input.value = path;
        input.dispatchEvent(new Event('input', {bubbles:true}));
        status.textContent = 'Image path filled: ' + path;
      } else {
        $('#path').value = path;
        status.textContent = 'File path filled: ' + path + '. Open it to edit or replace it.';
      }
    });
    image.dataset.path = path;
    mediaObserver.observe(image);
    return button;
  }));
  panel.hidden = !mediaFiles.length;
}

const mediaObserver = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const image = entry.target;
        mediaObserver.unobserve(image);
        loadMediaImage(image, image.dataset.path);
      }
    }, {rootMargin:'200px'})
  : {observe(image) { loadMediaImage(image, image.dataset.path); }, unobserve() {}};

async function loadMediaImage(image, path) {
  try {
    const response = await fetch('https://api.github.com' + contents(path) + '?ref=' + branch, {
      headers: {
        Authorization: 'Bearer ' + credential,
        Accept: 'application/vnd.github.raw+json',
      },
      credentials:'omit',
      cache:'no-store',
    });
    if (!response.ok) throw new Error('unavailable');
    image.src = URL.createObjectURL(await response.blob());
  } catch {
    image.alt = path + ' (preview unavailable)';
  }
}

$('#media-toggle')?.addEventListener('click', () => {
  const panel = $('#media');
  panel.hidden = !panel.hidden;
  if (!panel.hidden) panel.scrollIntoView({behavior:'smooth',block:'start'});
});

const themeLightPattern = /:root\s*\{[^}]*\}/;
const themeDarkPattern = /:root\[data-theme="dark"\]\s*\{[^}]*\}/;
const themeFields = [
  ['paper', 'Background'],
  ['ink', 'Text'],
  ['surface', 'Cards and fields'],
  ['accent', 'Accent and links'],
  ['site-header', 'Header background'],
  ['site-card-border', 'Card border'],
  ['site-button', 'Button color'],
  ['site-button-text', 'Button text'],
  ['site-button-hover', 'Button hover'],
  ['site-shadow-color', 'Shadow color'],
];
const themeDefaults = {
  light: {'paper': '#f7f9fc', 'ink': '#111b2c', 'surface': '#ffffff', 'accent': '#294fba', 'site-header': '#ffffff', 'site-card-border': '#dbe3ee', 'site-button': '#ffd3e8', 'site-button-text': '#211820', 'site-button-hover': '#ffc4df', 'site-shadow-color': '#182019', 'site-shadow-size': '3px'},
  dark: {'paper': '#000000', 'ink': '#f5f5f5', 'surface': '#0d0d0d', 'accent': '#c2d4f5', 'site-header': '#0d0d0d', 'site-card-border': '#303030', 'site-button': '#000000', 'site-button-text': '#ffffff', 'site-button-hover': '#1c1c1c', 'site-shadow-color': '#ffffff', 'site-shadow-size': '3px'},
};
const dashboardColors = [
  ['hero-base','Hero background','#f7f9fc','#030912'],
  ['hero-glow','Hero glow','#c7d2fe','#143355'],
  ['hero-title','Hero title','#111b2c','#ffffff'],
  ['hero-accent','Hero highlight','#4338ca','#b0decf'],
  ['hero-copy','Hero supporting text','#5b626e','#c8d6e4'],
  ['sky-stars','Stars','#556275','#e2f6ff'],
  ['globe-tint','Globe surface tint','#ffffff','#ffffff'],
  ['globe-rim','Globe atmosphere','#39a6ff','#39a6ff'],
  ['globe-sun','Globe sunlight','#fff3dc','#fff3dc'],
  ['epoch-panel','Time Machine panel','#ffffff','#081525'],
  ['epoch-title','Time Machine title','#111b2c','#ffffff'],
  ['epoch-copy','Time Machine text','#5b626e','#cfdeeb'],
  ['epoch-link','Time Machine accent','#4338ca','#abe3cd'],
  ['epoch-sea','Map oceans','#e3ebfb','#102b40'],
  ['epoch-land','Map continents','#6586ac','#84c7b6'],
  ['epoch-grid','Map grid','#c1cde6','#325069'],
  ['epoch-plates','Plate boundaries','#a43c14','#ffbc78'],
  ['epoch-empire','Mauryan territory','#ffc678','#ffc678'],
  ['epoch-pin','Map markers','#ff8739','#ff8739'],
  ['epoch-lava','Early Earth glow','#ffad52','#ffad52']
];
for(const [name,label,light,dark] of dashboardColors){
  themeFields.push([name,label]);
  themeDefaults.light[name]=light;
  themeDefaults.dark[name]=dark;
}
const themeDesignDefaults = {
  'site-radius': '12px',
  'site-button-radius': '7px',
  'site-button-border': '1px',
  'site-hover-lift': '1px',
  'site-shadow-blur': '0px',
  'site-shadow-x': '1',
  'site-shadow-y': '1',
  'site-font-body': 'Geist,system-ui,sans-serif',
  'site-font-heading': '"Playfair Display",Georgia,serif',
  'site-pattern-kind': 'auto',
  'site-pattern-dark': 'auto',
  'site-pattern-night-image': 'none',
  'site-pattern-night-size': 'auto',
  'site-pattern-opacity': '16',
  'site-pattern-night-opacity': '21',
  'site-pattern-speed': '1',
  'site-pattern-image': 'none',
  'site-pattern-size': 'auto',
};
const themeFonts = [
  ['Geist (sans serif)', 'Geist,system-ui,sans-serif'],
  ['Playfair Display (serif)', '"Playfair Display",Georgia,serif'],
  ['Georgia (serif)', 'Georgia,"Times New Roman",serif'],
  ['Trebuchet MS', '"Trebuchet MS",Verdana,sans-serif'],
  ['Verdana', 'Verdana,Geneva,sans-serif'],
  ['Courier New (monospace)', '"Courier New",monospace'],
];
const themePatterns = {
  'None': {'site-pattern-image': 'none', 'site-pattern-size': 'auto'},
  'Dots': {'site-pattern-image': 'radial-gradient(circle, color-mix(in srgb, var(--ink) 14%, transparent) 1.2px, transparent 1.5px)', 'site-pattern-size': '18px 18px'},
  'Grid': {'site-pattern-image': 'linear-gradient(color-mix(in srgb, var(--ink) 9%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--ink) 9%, transparent) 1px, transparent 1px)', 'site-pattern-size': '32px 32px'},
  'Diagonal lines': {'site-pattern-image': 'repeating-linear-gradient(45deg, color-mix(in srgb, var(--ink) 6%, transparent) 0 1px, transparent 1px 14px)', 'site-pattern-size': 'auto'},
  'Soft gradient': {'site-pattern-image': 'linear-gradient(135deg, color-mix(in srgb, var(--accent) 12%, transparent), transparent 55%, color-mix(in srgb, var(--site-button) 18%, transparent))', 'site-pattern-size': 'auto'},
};
const themeShadows = [
  ['Down right', '1', '1'],
  ['Down left', '-1', '1'],
  ['Up right', '1', '-1'],
  ['Up left', '-1', '-1'],
  ['Right', '1', '0'],
  ['Down', '0', '1'],
];
const themeCustomPattern = /\/\* Site custom CSS start \*\/\n?([\s\S]*?)\n?\/\* Site custom CSS end \*\//;
function getThemeCustomCss() {
  const match = themeCustomPattern.exec(source.value);
  return match ? match[1] : '';
}
function setThemeCustomCss(text) {
  const block = '/* Site custom CSS start */\n' + text + '\n/* Site custom CSS end */';
  if (themeCustomPattern.test(source.value)) {
    source.value = source.value.replace(themeCustomPattern, () => block);
  } else if (text.trim()) {
    source.value = source.value.replace(/\s*$/, '') + '\n' + block + '\n';
  }
}
function colorPair(accent, pastel, bright, deep, hover) {
  return {
    light: {accent, 'site-button': pastel, 'site-button-hover': bright, 'site-button-text': '#111827', 'site-shadow-color': deep, 'site-shadow-size': '3px'},
    dark: {accent: pastel, 'site-button': deep, 'site-button-hover': hover, 'site-button-text': '#ffffff', 'site-shadow-color': bright, 'site-shadow-size': '3px'},
  };
}

const themePresets = {
  'Default': {
    light: {'accent': '#294fba', 'site-button': '#ffd3e8', 'site-button-hover': '#ffc4df', 'site-button-text': '#211820', 'site-shadow-color': '#182019', 'site-shadow-size': '3px'},
    dark: {'accent': '#c2d4f5', 'site-button': '#000000', 'site-button-hover': '#1c1c1c', 'site-button-text': '#ffffff', 'site-shadow-color': '#ffffff', 'site-shadow-size': '3px'},
  },
  'Ocean': {
    light: {'accent': '#0e7490', 'site-button': '#bae6fd', 'site-button-hover': '#7dd3fc', 'site-button-text': '#082f49', 'site-shadow-color': '#0c4a6e', 'site-shadow-size': '3px'},
    dark: {'accent': '#7dd3fc', 'site-button': '#083344', 'site-button-hover': '#155e75', 'site-button-text': '#ecfeff', 'site-shadow-color': '#38bdf8', 'site-shadow-size': '3px'},
  },
  'Royal Purple': {
    light: {'accent': '#6d28d9', 'site-button': '#e9d5ff', 'site-button-hover': '#d8b4fe', 'site-button-text': '#2e1065', 'site-shadow-color': '#3b0764', 'site-shadow-size': '3px'},
    dark: {'accent': '#c4b5fd', 'site-button': '#2e1065', 'site-button-hover': '#4c1d95', 'site-button-text': '#f5f3ff', 'site-shadow-color': '#a78bfa', 'site-shadow-size': '3px'},
  },
  'Sunset': {
    light: {'accent': '#c2410c', 'site-button': '#fed7aa', 'site-button-hover': '#fdba74', 'site-button-text': '#431407', 'site-shadow-color': '#7c2d12', 'site-shadow-size': '3px'},
    dark: {'accent': '#fdba74', 'site-button': '#431407', 'site-button-hover': '#7c2d12', 'site-button-text': '#fff7ed', 'site-shadow-color': '#fb923c', 'site-shadow-size': '3px'},
  },
  'Forest': {
    light: {'accent': '#15803d', 'site-button': '#bbf7d0', 'site-button-hover': '#86efac', 'site-button-text': '#052e16', 'site-shadow-color': '#14532d', 'site-shadow-size': '3px'},
    dark: {'accent': '#86efac', 'site-button': '#052e16', 'site-button-hover': '#14532d', 'site-button-text': '#f0fdf4', 'site-shadow-color': '#4ade80', 'site-shadow-size': '3px'},
  },
  'Rose Pink': {
    light: {'accent': '#be185d', 'site-button': '#fbcfe8', 'site-button-hover': '#f9a8d4', 'site-button-text': '#500724', 'site-shadow-color': '#831843', 'site-shadow-size': '3px'},
    dark: {'accent': '#f9a8d4', 'site-button': '#500724', 'site-button-hover': '#831843', 'site-button-text': '#fdf2f8', 'site-shadow-color': '#f472b6', 'site-shadow-size': '3px'},
  },
  'Cherry Red': {
    light: {'accent': '#b91c1c', 'site-button': '#fecaca', 'site-button-hover': '#fca5a5', 'site-button-text': '#450a0a', 'site-shadow-color': '#7f1d1d', 'site-shadow-size': '3px'},
    dark: {'accent': '#fca5a5', 'site-button': '#450a0a', 'site-button-hover': '#7f1d1d', 'site-button-text': '#fef2f2', 'site-shadow-color': '#f87171', 'site-shadow-size': '3px'},
  },
  'Amber Gold': {
    light: {'accent': '#b45309', 'site-button': '#fde68a', 'site-button-hover': '#fcd34d', 'site-button-text': '#451a03', 'site-shadow-color': '#78350f', 'site-shadow-size': '3px'},
    dark: {'accent': '#fcd34d', 'site-button': '#451a03', 'site-button-hover': '#78350f', 'site-button-text': '#fffbeb', 'site-shadow-color': '#fbbf24', 'site-shadow-size': '3px'},
  },
  'Mint Teal': {
    light: {'accent': '#0f766e', 'site-button': '#99f6e4', 'site-button-hover': '#5eead4', 'site-button-text': '#042f2e', 'site-shadow-color': '#134e4a', 'site-shadow-size': '3px'},
    dark: {'accent': '#5eead4', 'site-button': '#042f2e', 'site-button-hover': '#134e4a', 'site-button-text': '#f0fdfa', 'site-shadow-color': '#2dd4bf', 'site-shadow-size': '3px'},
  },
  'Indigo Night': {
    light: {'accent': '#4338ca', 'site-button': '#c7d2fe', 'site-button-hover': '#a5b4fc', 'site-button-text': '#1e1b4b', 'site-shadow-color': '#312e81', 'site-shadow-size': '3px'},
    dark: {'accent': '#a5b4fc', 'site-button': '#1e1b4b', 'site-button-hover': '#312e81', 'site-button-text': '#eef2ff', 'site-shadow-color': '#818cf8', 'site-shadow-size': '3px'},
  },
  'Glacier Blue': colorPair('#1558a0', '#cae7ff', '#83c6ff', '#102f56', '#1b4e85'),
  'Saffron & Ink': colorPair('#92400e', '#ffe49a', '#ffc04a', '#172339', '#324563'),
  'Sage & Clay': colorPair('#3e6039', '#d5e7bb', '#b0cc8b', '#482f28', '#674539'),
  'Orchid': colorPair('#94257d', '#f6cff2', '#ed9be3', '#481440', '#702465'),
  'Stone & Copper': colorPair('#8a4024', '#e9d7c7', '#dbab8d', '#382b26', '#674334'),
  'Polar Aurora': colorPair('#116355', '#aef9dc', '#57e2be', '#25224c', '#443778'),
  'Coral Reef': colorPair('#a73531', '#ffd0bb', '#ff9886', '#083e46', '#125c64'),
  'Lemon & Olive': colorPair('#53600c', '#f4f5a8', '#d9e66f', '#303913', '#4c581e'),
  'Graphite': colorPair('#374151', '#e2e6ec', '#bcc5d0', '#222731', '#414957'),
  'Periwinkle & Plum': colorPair('#4c429e', '#d8d6ff', '#aba7ff', '#381939', '#61305e'),
};

function themeBlock(pattern) {
  return source.value.match(pattern)?.[0] || '';
}

function themeVar(block, name) {
  const match = new RegExp('--' + name + '\\s*:\\s*([^;}]+)').exec(block || '');
  return match ? match[1].trim() : '';
}

function themeColor(value, fallback) {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value || '');
  if (!match) return fallback;
  return match[1].length === 3 ? '#' + [...match[1]].map(character => character + character).join('').toLowerCase() : value.toLowerCase();
}

function themePx(value, fallback = 3) {
  const number = parseFloat(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(12, Math.round(number))) : fallback;
}

function setThemeVar(scope, name, value) {
  // Light variables live on :root, so give dark mode an independent fallback.
  if (scope === 'light' && dashboardColors.some(([key])=>key===name) && !themeVar(themeBlock(themeDarkPattern),name)) {
    setThemeVar('dark',name,themeDefaults.dark[name]);
  }
  const pattern = scope === 'dark' ? themeDarkPattern : themeLightPattern;
  if (!pattern.test(source.value)) return;
  source.value = source.value.replace(pattern, block => {
    const variable = new RegExp('(--' + name + '\\s*:\\s*)[^;}]*');
    if (variable.test(block)) return block.replace(variable, (_, prefix) => prefix + value);
    return block.replace(/\s*\}$/, scope === 'dark' ? '\n  --' + name + ': ' + value + ';\n}' : ';--' + name + ':' + value + '}');
  });
}

function refreshThemePreview() {
  let style = document.getElementById('theme-live-preview');
  if (!style) {
    style = document.createElement('style');
    style.id = 'theme-live-preview';
    document.head.append(style);
  }
  const designNames = Object.keys(themeDesignDefaults);
  const declarations = scope => {
    const block = themeBlock(scope === 'dark' ? themeDarkPattern : themeLightPattern);
    const names = [...themeFields.map(([name]) => name), 'site-shadow-size', ...(scope === 'light' ? designNames : [])];
    return names.map(name => '--' + name + ':' + (themeVar(block, name) || themeDefaults[scope]?.[name] || themeDesignDefaults[name] || '')).join(';');
  };
  style.textContent = ':root{' + declarations('light') + '}:root[data-theme="dark"]{' + declarations('dark') + '}';
  let custom = document.getElementById('theme-custom-css');
  if (!custom) {
    custom = document.createElement('style');
    custom.id = 'theme-custom-css';
    document.head.append(custom);
  }
  custom.textContent = getThemeCustomCss();
  window.dispatchEvent(new Event('atlas-pattern-preview'));
}

function renderThemeSetting(container) {
  if (!themeLightPattern.test(source.value) || !themeDarkPattern.test(source.value)) {
    container.hidden = true;
    return;
  }
  container.hidden = false;
  const controls = new Map();
  const preview = document.createElement('div');
  preview.className = 'theme-preview';
  const sampleCard = document.createElement('span');
  sampleCard.className = 'theme-preview-card';
  sampleCard.textContent = 'Card preview';
  const sampleButton = document.createElement('button');
  sampleButton.type = 'button';
  sampleButton.className = 'theme-preview-button';
  sampleButton.textContent = 'Button preview';
  preview.append(sampleCard, sampleButton);
  container.append(preview);

  const applyColors = (values, message) => {
    for (const scope of ['light', 'dark']) {
      for (const [name, value] of Object.entries(values[scope] || {})) {
        if (typeof value !== 'string') continue;
        setThemeVar(scope, name, value);
        const control = controls.get(scope + ':' + name);
        if (!control) continue;
        if (name === 'site-shadow-size') {
          control.input.value = String(themePx(value));
          control.output.textContent = themePx(value) + 'px';
        } else control.input.value = value;
      }
    }
    refreshThemePreview();
    if (message) status.textContent = message;
  };
  const applyDesign = (values, message) => {
    for (const [name, value] of Object.entries(values || {})) {
      if (!(name in themeDesignDefaults) || typeof value !== 'string') continue;
      setThemeVar('light', name, value);
      controls.get('design:' + name)?.update?.(value);
    }
    controls.get('design:site-shadow-direction')?.update?.();
    controls.get('design:site-pattern')?.update?.();
    refreshThemePreview();
    if (message) status.textContent = message;
  };

  const presets = document.createElement('div');
  presets.className = 'theme-presets';
  const presetLabel = document.createElement('p');
  presetLabel.className = 'muted';
  presetLabel.textContent = Object.keys(themePresets).length + ' color combinations (light and dark)';
  presets.append(presetLabel);
  for (const [presetName, preset] of Object.entries(themePresets)) {
    const button = document.createElement('button');
    button.type = 'button';
    const swatches = document.createElement('span');
    swatches.className = 'theme-preset-swatches';
    for (const scope of ['light', 'dark']) {
      const swatch = document.createElement('span');
      swatch.className = 'theme-swatch';
      swatch.style.background = preset[scope]['site-button'];
      swatches.append(swatch);
    }
    button.append(swatches, document.createTextNode(presetName));
    button.addEventListener('click', () => applyColors(preset, presetName + ' preset applied in the editor. Publish earth.css to save it.'));
    presets.append(button);
  }
  container.append(presets);

  const resetRow = document.createElement('div');
  resetRow.className = 'theme-resets';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'theme-reset';
  reset.textContent = 'Reset colors and design to default';
  reset.addEventListener('click', () => {
    applyColors(themeDefaults, '');
    applyDesign(themeDesignDefaults, '');
    status.textContent = 'Default colors and design restored in the editor. Publish earth.css to save them.';
  });
  resetRow.append(reset);
  container.append(resetRow);

  const designSection = document.createElement('section');
  designSection.className = 'theme-group';
  designSection.append(Object.assign(document.createElement('h3'), {textContent: 'Design'}));
  const designGrid = document.createElement('div');
  designGrid.className = 'theme-grid';
  const designBlock = () => themeBlock(themeLightPattern);
  const addRange = (name, label, min, max) => {
    const raw = themeVar(designBlock(), name) || themeDesignDefaults[name];
    const number = parseFloat(raw);
    const start = Number.isFinite(number) ? Math.max(min, Math.min(max, Math.round(number))) : parseFloat(themeDesignDefaults[name]);
    const field = document.createElement('label');
    field.textContent = label;
    const box = document.createElement('div');
    box.className = 'theme-size';
    const range = document.createElement('input');
    range.type = 'range';
    range.min = String(min);
    range.max = String(max);
    range.step = '1';
    range.value = String(start);
    const output = document.createElement('output');
    output.textContent = start + 'px';
    range.addEventListener('input', () => {
      output.textContent = range.value + 'px';
      setThemeVar('light', name, range.value + 'px');
      refreshThemePreview();
    });
    box.append(range, output);
    field.append(box);
    controls.set('design:' + name, {update: value => {
      const next = parseFloat(value);
      if (!Number.isFinite(next)) return;
      const clamped = Math.max(min, Math.min(max, Math.round(next)));
      range.value = String(clamped);
      output.textContent = clamped + 'px';
    }});
    return field;
  };
  designGrid.append(
    addRange('site-radius', 'Card corner radius', 0, 24),
    addRange('site-button-radius', 'Button corner radius', 0, 24),
    addRange('site-button-border', 'Button border width', 0, 4),
    addRange('site-hover-lift', 'Button hover lift', 0, 4),
    addRange('site-shadow-blur', 'Shadow blur', 0, 24),
  );
  const directionField = document.createElement('label');
  directionField.textContent = 'Shadow direction';
  const directionSelect = document.createElement('select');
  for (const [label, x, y] of themeShadows) directionSelect.add(new Option(label, x + ',' + y));
  const syncDirection = () => {
    const block = designBlock();
    const x = themeVar(block, 'site-shadow-x') || '1';
    const y = themeVar(block, 'site-shadow-y') || '1';
    const match = themeShadows.find(item => item[1] === x && item[2] === y);
    directionSelect.value = match ? match[1] + ',' + match[2] : '1,1';
  };
  syncDirection();
  directionSelect.addEventListener('change', () => {
    const [x, y] = directionSelect.value.split(',');
    setThemeVar('light', 'site-shadow-x', x);
    setThemeVar('light', 'site-shadow-y', y);
    refreshThemePreview();
  });
  directionField.append(directionSelect);
  designGrid.append(directionField);
  controls.set('design:site-shadow-direction', {update: syncDirection});
  const addFontSelect = (name, label) => {
    const field = document.createElement('label');
    field.textContent = label;
    const select = document.createElement('select');
    for (const [text, value] of themeFonts) select.add(new Option(text, value));
    const current = themeVar(designBlock(), name) || themeDesignDefaults[name];
    select.value = themeFonts.some(([, value]) => value === current) ? current : themeFonts[0][1];
    select.addEventListener('change', () => {
      setThemeVar('light', name, select.value);
      refreshThemePreview();
    });
    field.append(select);
    controls.set('design:' + name, {update: value => {
      if (themeFonts.some(([, item]) => item === value)) select.value = value;
    }});
    return field;
  };
  designGrid.append(addFontSelect('site-font-heading', 'Heading font'), addFontSelect('site-font-body', 'Body font'));
  const currentPattern = () => {
    const image = themeVar(designBlock(), 'site-pattern-image') || 'none';
    return Object.keys(themePatterns).find(name => themePatterns[name]['site-pattern-image'] === image) || 'None';
  };
  const patternNames = [...Object.keys(themePatterns), ...Object.keys(window.atlasPatterns)];
  function patternPicker(dark) {
    const field = document.createElement('label');
    field.textContent = dark ? 'Dark background pattern' : 'Background pattern';
    const select = document.createElement('select');
    if (dark) select.add(new Option('Same as light', 'auto'));
    for (const name of patternNames) select.add(new Option(name, name));
    const key = dark ? 'site-pattern-dark' : 'site-pattern-kind';
    const update = () => {
      const saved = themeVar(designBlock(), key);
      select.value = patternNames.includes(saved) ? saved : dark ? 'auto' : currentPattern();
    };
    update();
    select.onchange = () => {
      setThemeVar('light', key, select.value);
      if (!dark) {
        const pattern = themePatterns[select.value] || themePatterns.None;
        for (const [name,value] of Object.entries(pattern)) setThemeVar('light',name,value);
      } else {
        setThemeVar('light','site-pattern-night-image',themePatterns[select.value]?.['site-pattern-image'] || 'none');
        setThemeVar('light','site-pattern-night-size',themePatterns[select.value]?.['site-pattern-size'] || 'auto');
      }
      refreshThemePreview();
    };
    field.append(select);
    designGrid.append(field);
    controls.set(dark ? 'design:site-pattern-dark' : 'design:site-pattern', {update});
  }
  patternPicker(false);
  patternPicker(true);
  function patternSlider(key,label,max,step,unit) {
    const field = document.createElement('label');
    const input = Object.assign(document.createElement('input'), {type:'range',min:0,max,step});
    const value = document.createElement('span');
    const display = () => { value.textContent = input.value + unit; };
    const update = () => {
      input.value = themeVar(designBlock(),key) || themeDesignDefaults[key];
      display();
    };
    update();
    input.oninput = () => {
      display();
      setThemeVar('light',key,input.value);
      refreshThemePreview();
    };
    field.append(label+' ',value,input);
    designGrid.append(field);
    controls.set('design:'+key,{update});
  }
  patternSlider('site-pattern-opacity','Light opacity',100,1,'%');
  patternSlider('site-pattern-night-opacity','Dark opacity',100,1,'%');
  patternSlider('site-pattern-speed','Motion speed',3,.25,'×');
  const sample = document.createElement('div');
  sample.id = 'atlas-pattern-sample';
  sample.setAttribute('aria-label','Background preview');
  sample.style.cssText = 'position:relative;overflow:hidden;grid-column:1/-1;height:220px;background:var(--paper);border:1px solid var(--site-card-border)';
  designGrid.append(sample);
  designSection.append(designGrid);
  container.append(designSection);

  for (const [scope, heading] of [['light', 'Light theme'], ['dark', 'Dark theme']]) {
    const section = document.createElement('section');
    section.className = 'theme-group';
    section.append(Object.assign(document.createElement('h3'), {textContent: heading}));
    const grid = document.createElement('div');
    grid.className = 'theme-grid';
    const block = themeBlock(scope === 'dark' ? themeDarkPattern : themeLightPattern);
    for (const [name, label] of themeFields) {
      if(name==='hero-base'){
        const heading=document.createElement('h4');
        heading.textContent='Dashboard · Hero, globe & Time Machine';
        heading.style.gridColumn='1 / -1';
        grid.append(heading);
      }
      const field = document.createElement('label');
      field.textContent = label;
      const input = document.createElement('input');
      input.type = 'color';
      input.value = themeColor(themeVar(block, name), themeDefaults[scope][name]);
      input.addEventListener('input', () => {
        setThemeVar(scope, name, input.value);
        refreshThemePreview();
      });
      field.append(input);
      grid.append(field);
      controls.set(scope + ':' + name, {input});
    }
    const sizeField = document.createElement('label');
    sizeField.textContent = 'Shadow size';
    const sizeBox = document.createElement('div');
    sizeBox.className = 'theme-size';
    const range = document.createElement('input');
    range.type = 'range';
    range.min = '0';
    range.max = '12';
    range.step = '1';
    range.value = String(themePx(themeVar(block, 'site-shadow-size')));
    const output = document.createElement('output');
    output.textContent = range.value + 'px';
    range.addEventListener('input', () => {
      output.textContent = range.value + 'px';
      setThemeVar(scope, 'site-shadow-size', range.value + 'px');
      refreshThemePreview();
    });
    sizeBox.append(range, output);
    sizeField.append(sizeBox);
    grid.append(sizeField);
    controls.set(scope + ':site-shadow-size', {input: range, output});
    section.append(grid);
    container.append(section);
  }
  const customSection = document.createElement('section');
  customSection.className = 'theme-group';
  customSection.append(Object.assign(document.createElement('h3'), {textContent: 'Custom CSS (advanced)'}));
  customSection.append(Object.assign(document.createElement('p'), {
    className: 'muted',
    textContent: 'Extra CSS is saved at the end of earth.css and loads on every site page. Use it for changes that the controls above do not cover.',
  }));
  const customArea = document.createElement('textarea');
  customArea.className = 'theme-custom-css';
  customArea.spellcheck = false;
  customArea.value = getThemeCustomCss();
  customArea.addEventListener('input', () => {
    setThemeCustomCss(customArea.value);
    refreshThemePreview();
    status.textContent = 'Custom CSS updated in the editor. Publish earth.css to save it.';
  });
  customSection.append(customArea);
  container.append(customSection);

  const tools = document.createElement('div');
  tools.className = 'theme-resets admin-row';
  const exportButton = document.createElement('button');
  exportButton.type = 'button';
  exportButton.textContent = 'Export theme';
  exportButton.addEventListener('click', () => {
    const light = {};
    const dark = {};
    for (const scope of ['light', 'dark']) {
      const block = themeBlock(scope === 'dark' ? themeDarkPattern : themeLightPattern);
      const target = scope === 'light' ? light : dark;
      for (const [name] of [...themeFields, ['site-shadow-size']]) {
        target[name] = themeVar(block, name) || themeDefaults[scope][name];
      }
    }
    const design = {};
    for (const name of Object.keys(themeDesignDefaults)) {
      design[name] = themeVar(designBlock(), name) || themeDesignDefaults[name];
    }
    const data = {version: 1, light, dark, design, customCss: getThemeCustomCss()};
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'earth-theme.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Theme exported as earth-theme.json.';
  });
  const importButton = document.createElement('button');
  importButton.type = 'button';
  importButton.textContent = 'Import theme';
  const importInput = document.createElement('input');
  importInput.type = 'file';
  importInput.accept = '.json,application/json';
  importInput.hidden = true;
  importButton.addEventListener('click', () => importInput.click());
  importInput.addEventListener('change', async () => {
    const file = importInput.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('File is not a theme export.');
      applyColors({
        light: data.light && typeof data.light === 'object' ? data.light : {},
        dark: data.dark && typeof data.dark === 'object' ? data.dark : {},
      }, '');
      applyDesign(data.design && typeof data.design === 'object' ? data.design : {}, '');
      if (typeof data.customCss === 'string') {
        customArea.value = data.customCss;
        setThemeCustomCss(data.customCss);
      }
      refreshThemePreview();
      status.textContent = 'Theme imported in the editor. Publish earth.css to save it.';
    } catch (error) {
      status.textContent = 'Import failed: ' + error.message;
    }
    importInput.value = '';
  });
  tools.append(exportButton, importButton, importInput);
  container.append(tools);

  container.append(Object.assign(document.createElement('p'), {
    className: 'muted',
    textContent: 'Changes preview on this admin page and stay in the editor until you publish earth.css to main. Shadow size 0 removes the offset shadow; shadow blur adds softness; design settings and custom CSS are saved in earth.css too.',
  }));
  refreshThemePreview();
}

function renderSetting(path) {
  const container = $('#settings');
  container.replaceChildren();
  container.classList.toggle('theme-editor', path === 'earth.css');
  if (path === 'earth.css') {
    renderThemeSetting(container);
    return;
  }
  document.getElementById('theme-live-preview')?.remove();
  const definitions = {
    'theme.js': [/const mode = choice \|\| (.*);/, 'Default theme', {
      "(system.matches ? 'dark' : 'light')":'Follow device',
      "'light'":'Light',
      "'dark'":'Dark',
    }],
    'countries.js': [/let rotationMode = ('(?:real|auto|manual)');/, 'Default globe rotation', {
      "'real'":'Real time', "'auto'":'Auto-spin', "'manual'":'Manual',
    }],
  };
  container.hidden = !definitions[path];
  if (container.hidden) return;
  const [pattern, label, values] = definitions[path];
  const match = source.value.match(pattern);
  if (!match || !Object.hasOwn(values, match[1])) {
    container.hidden = true;
    return;
  }
  const field = document.createElement('label');
  field.textContent = label;
  const select = document.createElement('select');
  for (const [value, text] of Object.entries(values)) select.add(new Option(text,value));
  select.value = match[1];
  select.addEventListener('change', () => {
    source.value = source.value.replace(pattern, (whole, value) => whole.replace(value,select.value));
  });
  field.append(select);
  container.append(field);
}

function renderEntries(path) {
  if (renderDataEditor(path)) return;
  const panel = $('#entries');
  if (path === 'topics.js') {
    renderTopicArticles(panel);
    return;
  }
  panel.replaceChildren();
  panel.hidden = path !== 'index.html';
  if (panel.hidden) return;
  const stories = path === 'index.html';
  const topicScope = adminTopic && path === 'topics.js';
  const groups = stories
    ? [...source.value.matchAll(/<div class="featured-stories-track"[^>]*>([\s\S]*?)(?=<\/div>\s*<div class="featured-stories-controls")/g)]
    : [...source.value.matchAll(/^  (\w+):\s*\{[\s\S]*?entries:\[([\s\S]*?)^    \]/gm)]
      .filter(group => !adminTopic || group[1] === adminTopic);
  if (!groups.length) { panel.hidden = true; return; }
  const groupSelect = document.createElement('select');
  const entrySelect = document.createElement('select');
  groupSelect.setAttribute('aria-label','Topic');
  entrySelect.setAttribute('aria-label','Content item');
  groups.forEach((group,index) => groupSelect.add(new Option(stories ? 'Featured Stories' : group[1],index)));
  const labels = stories ? ['Title','Category','Description','Image URL or assets path','Image alt text','Source URL','Image credit URL','Explore link URL']
    : ['Title','Category','Description','Source URL'];
  const inputs = labels.map((label,index) => {
    const field = document.createElement('label');
    field.textContent = label;
    const input = document.createElement('input');
    input.dataset.index = String(index);
    field.append(input);
    panel.append(field);
    return input;
  });
  panel.dataset.mode = stories ? 'stories' : 'topics';
  let preview;
  if (stories) {
    preview = document.createElement('img');
    preview.className = 'admin-preview';
    preview.alt = '';
    preview.hidden = true;
    panel.append(preview);
    const updatePreview = () => {
      const value = inputs[3].value.trim();
      if (!value) { preview.hidden = true; return; }
      preview.src = /^https?:\/\//i.test(value) ? value : new URL('/' + value.replace(/^\/+/,''), location.origin).href;
      preview.hidden = false;
    };
    inputs[3].addEventListener('input',updatePreview);
    panel.updatePreview = updatePreview;
  }

  function records() {
    const group = groups[Number(groupSelect.value)];
    return stories
      ? [...group[1].matchAll(/<article class="featured-story"[\s\S]*?<\/article>/g)]
      : [...group[2].matchAll(/^\s*\[.*\],?[ \t]*$/gm)].map(row => [row[0].trim()]);
  }
  function values(record) {
    if (!record) return [];
    if (stories) {
      const doc = new DOMParser().parseFromString(record[0],'text/html');
      const image = doc.querySelector('img');
      return [
        doc.querySelector('h2')?.textContent,
        doc.querySelector('.kicker')?.textContent.split(' · ').at(-1),
        doc.querySelector('.featured-story-copy p:not(.kicker)')?.textContent,
        image?.getAttribute('src'),image?.alt,
        doc.querySelector('.featured-story-source')?.getAttribute('href'),
        doc.querySelector('figcaption a')?.getAttribute('href'),
        doc.querySelector('.featured-story-copy a:not(.featured-story-source)')?.getAttribute('href'),
      ];
    }
    return [...record[0].matchAll(/"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'/g)]
      .map(match => match[1] !== undefined ? JSON.parse(match[0]) : match[2].replace(/\\(['\\])/g,'$1'));
  }
  function populate() {
    entrySelect.replaceChildren(new Option('New item','new'),...records().map((item,index) => new Option(values(item)[0],index)));
    loadFields();
  }
  function loadFields() {
    const fields = values(records()[Number(entrySelect.value)]);
    inputs.forEach((input,index) => input.value = fields[index] || '');
    panel.updatePreview?.();
  }
  groupSelect.addEventListener('change',populate);
  entrySelect.addEventListener('change',loadFields);
  if (topicScope) {
    groupSelect.hidden = true;
    panel.append(Object.assign(document.createElement('p'), {
      className:'muted',
      textContent:'Editing the ' + adminTopic + ' topic entries in topics.js.',
    }));
  }
  panel.prepend(groupSelect,entrySelect);
  const actions = document.createElement('div');
  actions.className = 'admin-row';
  for (const [verb,remove] of [['Apply item to draft',false],['Remove item from draft',true]]) {
    const button = document.createElement('button');
    button.textContent = verb;
    button.addEventListener('click', () => run(() => {
      const group = groups[Number(groupSelect.value)];
      if (!source.value.includes(group[0])) throw new Error('Source changed. Save the draft and reopen it before using the form.');
      const items = records();
      const record = items[Number(entrySelect.value)];
      const previousSlide = stories && record
        ? new DOMParser().parseFromString(record[0],'text/html').querySelector('article') : null;
      const previousCrop = previousSlide?.querySelector('.featured-photo-crop');
      if (remove && !record) throw new Error('Choose an existing item to remove.');
      if (remove && stories && items.length === 1) throw new Error('Keep at least one Featured Story.');
      const fields = inputs.map(input => input.value.trim());
      if (!remove) {
        if (fields.slice(0,stories ? 6 : 4).some((value,index) => !value && !(previousCrop && [3,4].includes(index)))) {
          throw new Error('Complete the required fields.');
        }
        if (!/^(https?:\/\/|[a-z][a-z0-9-]*\.html(?:#[\w-]+)?$)/i.test(fields[stories ? 5 : 3])) {
          throw new Error('Use an http or https source URL, or an Earth Explorer page path.');
        }
        if (stories && ((fields[3] && !/^(https?:\/\/|assets\/)/i.test(fields[3])) || (fields[6] && !/^https?:\/\//i.test(fields[6])))) {
          throw new Error('Use an http or https URL, or an assets/ path for the image.');
        }
        if (stories && fields[7] && !/^(https?:\/\/|[a-z][a-z0-9-]*\.html(?:#[\w-]+)?$)/i.test(fields[7])) {
          throw new Error('Use an http or https explore URL, or an Earth Explorer page path.');
        }
      }
      const originals = items.map(item => item[0].replace(/,$/,''));
      if (stories) {
        if (remove) originals.splice(Number(entrySelect.value),1);
        else {
          const [title,category,description,image,alt,link,credit] = fields;
          const escape = value => value.replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
          const id = record?.[0].match(/aria-labelledby="([^"]+)"/)?.[1] || 'featured-' + crypto.randomUUID();
          let media = previousCrop?.outerHTML;
          if (image) {
            const previousImage = previousSlide?.querySelector('img');
            if (previousImage && previousImage.getAttribute('src') === image) {
              previousImage.alt = alt;
              media = previousImage.outerHTML;
            } else media = `<img src="${escape(image)}" alt="${escape(alt)}" loading="lazy">`;
          }
          const previousCaption = previousSlide?.querySelector('figcaption');
          const caption = credit === previousCaption?.querySelector('a')?.getAttribute('href') ? previousCaption.outerHTML :
            (credit ? `<figcaption><a href="${escape(credit)}">Image credits</a></figcaption>` : '');
          const previousExplore = previousSlide?.querySelector('.featured-story-copy a:not(.featured-story-source)');
          const exploreUrl = fields[7];
          let explore = '';
          if (exploreUrl) {
            const label = previousExplore ? previousExplore.textContent.replace(/\s*↗\s*$/,'').trim() : 'Explore the atlas';
            explore = previousExplore && previousExplore.getAttribute('href') === exploreUrl ? previousExplore.outerHTML :
              `<a href="${escape(exploreUrl)}">${escape(label || 'Explore the atlas')} <span aria-hidden="true">↗</span></a>`;
          } else if (previousExplore) explore = previousExplore.outerHTML;
          const slide = `<article class="featured-story" aria-labelledby="${id}">
      <figure>
        ${media}
        ${caption}
      </figure>
      <div class="featured-story-copy">
        <p class="kicker">Featured story · ${escape(category)}</p>
        <h2 id="${id}">${escape(title)}</h2>
        <p>${escape(description)}</p>
        ${explore}
        <a class="featured-story-source" href="${escape(link)}">Read source ↗</a>
      </div>
    </article>`;
          if (record) originals[Number(entrySelect.value)] = slide;
          else originals.push(slide);
        }
      } else if (remove) originals.splice(Number(entrySelect.value),1);
      else if (record) originals[Number(entrySelect.value)] = JSON.stringify(fields);
      else originals.push(JSON.stringify(fields));
      const content = '\n' + originals.map(item => (stories ? '    ' : '      ') + item).join(stories ? '\n' : ',\n') + '\n    ';
      const oldContent = group[stories ? 1 : 2];
      const offset = stories ? group[0].indexOf('>') + 1 : group[0].indexOf('entries:[') + 'entries:['.length;
      const start = group.index + offset;
      source.setRangeText(content,start,start + oldContent.length);
      renderEntries(path);
      status.textContent = 'Item updated in the editor. Save as a draft or publish when ready.';
    }));
    actions.append(button);
  }
  panel.append(actions);
  populate();
}

// ---------------------------------------------------------------------------
// Topic article editor
// Writes articles to topics.js as [title, category, description, source,
// image, body]. The body is formatted HTML from the rich text editor.
// ---------------------------------------------------------------------------

const articleState = {topic: '', item: 0};

function topicsRoot() {
  const match = /(?:export\s+)?const\s+topics\s*=\s*/.exec(source.value);
  if (!match) throw new Error('Could not find the topics list in topics.js.');
  return parseLiteral(source.value, match.index + match[0].length);
}

function findTopicEntries(code, topicName) {
  const match = /(?:export\s+)?const\s+topics\s*=\s*/.exec(code);
  if (!match) throw new Error('Could not find the topics list in topics.js.');
  const root = parseLiteral(code, match.index + match[0].length);
  const prop = root.props?.find(item => item.key === topicName);
  const entries = prop?.value?.props?.find(item => item.key === 'entries');
  if (!entries || entries.value.kind !== 'array') throw new Error('Could not find the article list for ' + topicName + ' in topics.js.');
  return entries.value;
}

function appendArticleRow(code, arrayNode, text) {
  const last = arrayNode.items[arrayNode.items.length - 1];
  if (!last) {
    const position = arrayNode.end - 1;
    return code.slice(0, position) + '\n      ' + text + '\n    ' + code.slice(position);
  }
  const lineStart = code.lastIndexOf('\n', last.start - 1) + 1;
  const prefix = code.slice(lineStart, last.start);
  const indent = /^[ \t]*$/.test(prefix) ? prefix : '      ';
  let cursor = last.end;
  while (code[cursor] === ' ' || code[cursor] === '\t') cursor++;
  if (code[cursor] === ',') {
    return code.slice(0, cursor + 1) + '\n' + indent + text + code.slice(cursor + 1);
  }
  return code.slice(0, last.end) + ',\n' + indent + text + code.slice(last.end);
}

function imagePreviewSource(value) {
  if (/^https?:\/\//i.test(value) || /^blob:/i.test(value)) return value;
  return new URL('/' + value.replace(/^\/+/, ''), location.origin).href;
}

async function uploadArticleImage(file) {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (PNG, JPEG, WebP, GIF or SVG).');
  if (file.size > 10_000_000) throw new Error('Choose an image smaller than 10 MB.');
  const extension = (file.name.match(/\.(png|jpe?g|webp|gif|svg|avif)$/i)?.[1] || 'png').toLowerCase().replace('jpeg', 'jpg');
  const base = file.name.replace(/\.[^.]+$/, '').toLowerCase().normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'image';
  const path = 'assets/articles/' + base + '-' + Date.now().toString(36) + '.' + extension;
  const bytes = new Uint8Array(await file.arrayBuffer());
  await github(contents(path), {method: 'PUT', payload: {
    branch, message: 'Upload article image ' + path, content: base64(bytes),
  }});
  return path;
}

function renderTopicArticles(panel) {
  panel.replaceChildren();
  panel.hidden = false;
  panel.dataset.mode = 'articles';
  let root;
  try {
    root = topicsRoot();
  } catch (error) {
    panel.append(Object.assign(document.createElement('p'), {
      className: 'muted',
      textContent: 'This file could not open in the article editor: ' + error.message + ' Use the source editor below instead.',
    }));
    return;
  }
  const groups = [];
  for (const prop of root.props || []) {
    if (adminTopic && prop.key !== adminTopic) continue;
    const entriesProp = prop.value?.props?.find(item => item.key === 'entries');
    if (!entriesProp || entriesProp.value.kind !== 'array') continue;
    groups.push({name: prop.key, entries: entriesProp.value});
  }
  if (!groups.length) { panel.hidden = true; return; }
  if (!groups.some(group => group.name === articleState.topic)) {
    articleState.topic = groups[0].name;
    articleState.item = 0;
  }
  const group = groups.find(item => item.name === articleState.topic) || groups[0];
  const records = group.entries.items.map(toValue);
  if (typeof articleState.item === 'number' && articleState.item >= records.length) {
    articleState.item = records.length ? records.length - 1 : 'new';
  }
  if (!records.length) articleState.item = 'new';
  const isNew = articleState.item === 'new';
  const record = isNew ? null : records[articleState.item];
  const data = isNew ? {title: '', group: '', description: '', source: '', image: '', body: ''} : articleData(record);

  const controls = document.createElement('div');
  controls.className = 'admin-row';
  const groupSelect = document.createElement('select');
  groupSelect.setAttribute('aria-label', 'Topic');
  groups.forEach(item => groupSelect.add(new Option(item.name, item.name)));
  groupSelect.value = group.name;
  groupSelect.addEventListener('change', () => {
    articleState.topic = groupSelect.value;
    articleState.item = 0;
    renderEntries('topics.js');
  });
  const entrySelect = document.createElement('select');
  entrySelect.setAttribute('aria-label', 'Article');
  entrySelect.add(new Option('New article', 'new'));
  records.forEach((item, index) => entrySelect.add(new Option((index + 1) + '. ' + (articleData(item).title || '(untitled)'), index)));
  entrySelect.value = String(articleState.item);
  entrySelect.addEventListener('change', () => {
    articleState.item = entrySelect.value === 'new' ? 'new' : Number(entrySelect.value);
    renderEntries('topics.js');
  });
  if (adminTopic || groups.length === 1) groupSelect.hidden = true;
  controls.append(groupSelect, entrySelect);
  panel.append(controls);
  if (adminTopic) {
    panel.append(Object.assign(document.createElement('p'), {
      className: 'muted',
      textContent: 'Editing the ' + adminTopic + ' articles in topics.js.',
    }));
  }

  const fieldsBox = document.createElement('div');
  fieldsBox.className = 'record-fields';
  panel.append(fieldsBox);
  const addField = (labelText, input) => {
    const label = document.createElement('label');
    label.textContent = labelText;
    label.append(input);
    fieldsBox.append(label);
    return input;
  };
  const textInput = (value, placeholder = '') => {
    const input = document.createElement('input');
    input.value = value;
    input.placeholder = placeholder;
    return input;
  };
  const titleInput = addField('Title', textInput(data.title));
  const categoryInput = addField('Category', textInput(data.group, 'For example: South Asia'));
  const descriptionArea = document.createElement('textarea');
  descriptionArea.className = 'record-text';
  descriptionArea.value = data.description;
  addField('Short description', descriptionArea);
  const sourceInput = addField('Source URL (optional)', textInput(data.source, 'https://… or a page path'));
  const imageInput = addField('Image URL or assets path', textInput(data.image, 'https://… or assets/…'));
  imageInput.name = 'article-image';

  const localState = {file: null, url: ''};
  const localInput = document.createElement('input');
  localInput.type = 'file';
  localInput.accept = 'image/*';
  addField('Local image file (uploads to assets/articles/ when you apply)', localInput);
  const localNote = document.createElement('span');
  localNote.className = 'muted';
  localNote.textContent = 'You can also paste an image URL above, or click an image in the media library on the hub.';
  fieldsBox.append(localNote);
  const clearImage = document.createElement('button');
  clearImage.type = 'button';
  clearImage.textContent = 'Clear image';
  const imageRow = document.createElement('div');
  imageRow.className = 'admin-row';
  imageRow.append(clearImage);
  fieldsBox.append(imageRow);
  const preview = document.createElement('img');
  preview.className = 'admin-preview';
  preview.alt = '';
  preview.hidden = true;
  fieldsBox.append(preview);
  const updatePreview = () => {
    const value = localState.file ? localState.url : imageInput.value.trim();
    if (!value) {
      preview.hidden = true;
      preview.removeAttribute('src');
      return;
    }
    preview.src = imagePreviewSource(value);
    preview.hidden = false;
  };
  const clearLocal = () => {
    if (localState.url) URL.revokeObjectURL(localState.url);
    localState.file = null;
    localState.url = '';
    localInput.value = '';
  };
  imageInput.addEventListener('input', () => {
    if (localState.file) {
      clearLocal();
      localNote.textContent = 'Local image cleared. The image field now uses the URL or path above.';
    }
    updatePreview();
  });
  localInput.addEventListener('change', () => {
    const file = localInput.files[0];
    if (!file) return;
    clearLocal();
    localState.file = file;
    localState.url = URL.createObjectURL(file);
    localNote.textContent = 'Local image selected: ' + file.name + '. Apply or add the article to upload it to assets/articles/.';
    updatePreview();
  });
  clearImage.addEventListener('click', () => {
    clearLocal();
    imageInput.value = '';
    localNote.textContent = 'Image cleared.';
    updatePreview();
  });
  updatePreview();

  const bodyBox = document.createElement('div');
  bodyBox.className = 'article-body-field';
  const bodyHeading = document.createElement('p');
  bodyHeading.textContent = 'Article text';
  const toolbar = document.createElement('div');
  toolbar.className = 'article-toolbar';
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', 'Article text formatting');
  const bodyEditor = document.createElement('div');
  bodyEditor.className = 'article-body';
  bodyEditor.contentEditable = 'true';
  bodyEditor.setAttribute('role', 'textbox');
  bodyEditor.setAttribute('aria-multiline', 'true');
  bodyEditor.setAttribute('aria-label', 'Article text');
  bodyEditor.innerHTML = sanitizeArticleHtml(data.body);

  let savedRange = null;
  const saveSelection = () => {
    const selection = getSelection();
    if (selection.rangeCount && bodyEditor.contains(selection.anchorNode)) savedRange = selection.getRangeAt(0).cloneRange();
  };
  const restoreSelection = () => {
    bodyEditor.focus();
    if (!savedRange) return;
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(savedRange);
  };
  const command = (name, value = null) => {
    restoreSelection();
    document.execCommand('styleWithCSS', false, true);
    document.execCommand(name, false, value);
    saveSelection();
    bodyEditor.focus();
  };
  for (const type of ['input', 'keyup', 'mouseup', 'blur']) bodyEditor.addEventListener(type, saveSelection);
  const addCommand = (label, title, name, value = null) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.title = title;
    button.setAttribute('aria-label', title);
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => command(name, value));
    toolbar.append(button);
  };
  addCommand('B', 'Bold', 'bold');
  addCommand('I', 'Italic', 'italic');
  addCommand('U', 'Underline', 'underline');
  addCommand('H3', 'Heading', 'formatBlock', '<h3>');
  addCommand('H4', 'Subheading', 'formatBlock', '<h4>');
  addCommand('❝', 'Quote', 'formatBlock', '<blockquote>');
  addCommand('• List', 'Bulleted list', 'insertUnorderedList');
  addCommand('1. List', 'Numbered list', 'insertOrderedList');
  addCommand('Paragraph', 'Paragraph', 'formatBlock', '<p>');
  addCommand('Clear', 'Clear formatting', 'removeFormat');
  const familySelect = document.createElement('select');
  familySelect.setAttribute('aria-label', 'Font family');
  for (const [value, label] of [['', 'Font'], ['Arial', 'Arial'], ['Georgia', 'Georgia'], ['Times New Roman', 'Times New Roman'], ['Verdana', 'Verdana'], ['Courier New', 'Courier New'], ['Trebuchet MS', 'Trebuchet MS']]) {
    familySelect.add(new Option(label, value));
  }
  familySelect.addEventListener('change', () => {
    if (familySelect.value) command('fontName', familySelect.value);
    familySelect.value = '';
  });
  const sizeSelect = document.createElement('select');
  sizeSelect.setAttribute('aria-label', 'Font size');
  for (const [value, label] of [['', 'Size'], ['2', 'Small'], ['3', 'Normal'], ['5', 'Large'], ['6', 'Extra large']]) {
    sizeSelect.add(new Option(label, value));
  }
  sizeSelect.addEventListener('change', () => {
    if (sizeSelect.value) command('fontSize', sizeSelect.value);
    sizeSelect.value = '';
  });
  toolbar.append(familySelect, sizeSelect);
  bodyBox.append(bodyHeading, toolbar, bodyEditor);
  fieldsBox.append(bodyBox);

  const collectRow = () => {
    const title = titleInput.value.trim();
    const category = categoryInput.value.trim();
    const description = descriptionArea.value.trim();
    const sourceUrl = sourceInput.value.trim();
    const image = imageInput.value.trim();
    const body = bodyEditor.textContent.trim() ? sanitizeArticleHtml(bodyEditor.innerHTML) : '';
    if (!title) throw new Error('Enter a title for the article.');
    if (!description && !body) throw new Error('Add a short description or article text.');
    if (sourceUrl && !/^(https?:\/\/|[a-z][a-z0-9-]*\.html(?:#[\w-]+)?$)/i.test(sourceUrl)) {
      throw new Error('Use an http or https source URL, or an Earth Explorer page path.');
    }
    if (!localState.file && image && !/^(https?:\/\/|assets\/)/i.test(image)) {
      throw new Error('Use an http or https image URL, or choose a local image file.');
    }
    return [title, category, description, sourceUrl, image, body];
  };
  const finishRow = async row => {
    if (!localState.file) return row;
    const path = await uploadArticleImage(localState.file);
    row[4] = path;
    status.textContent = 'Image uploaded to ' + path + '.';
    return row;
  };

  const actions = document.createElement('div');
  actions.className = 'admin-row';
  if (isNew) {
    const add = document.createElement('button');
    add.type = 'button';
    add.textContent = 'Add article to draft';
    add.addEventListener('click', () => run(async () => {
      const row = await finishRow(collectRow());
      const fresh = findTopicEntries(source.value, group.name);
      const text = serialize(row);
      source.value = appendArticleRow(source.value, fresh, text);
      articleState.item = fresh.items.length;
      renderEntries('topics.js');
      status.textContent = 'New article added to topics.js. Save a draft or publish when ready.';
    }));
    actions.append(add);
  } else {
    const apply = document.createElement('button');
    apply.type = 'button';
    apply.textContent = 'Apply article to draft';
    apply.addEventListener('click', () => run(async () => {
      const index = articleState.item;
      const fresh = findTopicEntries(source.value, group.name);
      if (typeof index !== 'number' || !fresh.items[index]) throw new Error('The article no longer exists. Reopen topics.js and try again.');
      const row = await finishRow(collectRow());
      const latest = findTopicEntries(source.value, group.name);
      if (!latest.items[index]) throw new Error('The article no longer exists. Reopen topics.js and try again.');
      const node = latest.items[index];
      source.value = source.value.slice(0, node.start) + serialize(row) + source.value.slice(node.end);
      articleState.item = index;
      renderEntries('topics.js');
      status.textContent = 'Article updated in the editor. Save a draft or publish when ready.';
    }));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove article from draft';
    remove.addEventListener('click', () => run(() => {
      const index = articleState.item;
      const fresh = findTopicEntries(source.value, group.name);
      if (typeof index !== 'number' || !fresh.items[index]) throw new Error('Choose an existing article to remove.');
      const total = fresh.items.length;
      source.value = removeFromArray(source.value, fresh.items[index]);
      articleState.item = Math.max(0, Math.min(index, total - 2));
      renderEntries('topics.js');
      status.textContent = 'Article removed from the draft. Save a draft or publish when ready.';
    }));
    actions.append(apply, remove);
  }
  panel.append(actions);
  panel.append(Object.assign(document.createElement('p'), {
    className: 'muted',
    textContent: 'Changes stay in the editor until you save a draft or publish. Use bold, italic, headings, lists, quotes, and the font and size menus to style the article text.',
  }));
}

async function openFile(path) {
  path = path.trim();
  const endpoint = contents(path);
  let sha;
  let text = '';
  const isText = /\.(?:html|css|js|json|geojson|md|txt|csv|svg|xml|yml|yaml)$/i.test(path);
  try {
    const file = await github(endpoint + '?ref=' + branch);
    if (file.type !== 'file') throw new Error('Choose a file.');
    sha = file.sha;
    if (isText) {
      if (file.size > 10_000_000) throw new Error('This file is too large for the browser editor.');
      text = file.content ? new TextDecoder().decode(Uint8Array.from(atob(file.content), c => c.charCodeAt(0)))
        : await github(endpoint + '?ref=' + branch,{raw:true});
    }
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  active = {path,endpoint,sha,isText,text};
  $('#filename').textContent = path;
  $('#source-label').hidden = !isText;
  $('#source-details').hidden = !isText;
  source.value = text;
  upload.value = '';
  $('#remove').disabled = !sha;
  $('#draft').disabled = $('#restore').disabled = !isText;
  $('#publish').disabled = false;
  renderSetting(path);
  renderEntries(path);
  editor.hidden = false;
  status.textContent = sha ? 'Loaded ' + path + '.' : 'New file. GitHub will create it when you publish.';
}

$('#open').addEventListener('submit', event => {
  event.preventDefault();
  run(() => openFile($('#path').value));
});
$('#workspace').addEventListener('click', event => {
  const button = event.target.closest('[data-file]');
  if (!button) return;
  $('#path').value = button.dataset.file;
  run(() => openFile(button.dataset.file));
});

const draftKey = () => 'earth-admin:' + repo + ':' + active.path;
$('#draft').addEventListener('click', () => run(() => {
  localStorage.setItem(draftKey(),JSON.stringify({sha:active.sha,text:source.value}));
  status.textContent = 'Draft saved on this browser.';
}));
$('#restore').addEventListener('click', () => run(() => {
  const draft = JSON.parse(localStorage.getItem(draftKey()));
  if (!draft) throw new Error('No local draft for this file.');
  if (draft.sha !== active.sha) throw new Error('GitHub changed since this draft was saved. Review both versions before publishing.');
  source.value = draft.text;
  renderSetting(active.path);
  renderEntries(active.path);
  status.textContent = 'Draft opened.';
}));

async function latestFile(path) {
  const endpoint = contents(path);
  try {
    const file = await github(endpoint + '?ref=' + branch);
    const text = file.content ? new TextDecoder().decode(Uint8Array.from(atob(file.content), c => c.charCodeAt(0)))
      : await github(endpoint + '?ref=' + branch,{raw:true});
    return {sha:file.sha,text};
  } catch (error) {
    if (error.status === 404) return undefined;
    throw error;
  }
}

function themeOnlyChange(base, edited) {
  const strip = text => text.replace(themeLightPattern,'').replace(themeDarkPattern,'').replace(themeCustomPattern,'');
  return strip(base) === strip(edited);
}

function mergeThemeBlock(remoteBlock, editedBlock) {
  let merged = remoteBlock;
  for (const match of editedBlock.matchAll(/--([\w-]+)\s*:\s*([^;}]+)/g)) {
    const [, name, value] = match;
    const variable = new RegExp('(--' + name + '\\s*:\\s*)[^;}]*');
    merged = variable.test(merged)
      ? merged.replace(variable, (_, prefix) => prefix + value.trim())
      : merged.replace(/\s*\}$/, ';--' + name + ':' + value.trim() + '}');
  }
  return merged;
}

function mergeThemeChange(remote, edited) {
  let merged = remote;
  const light = edited.match(themeLightPattern)?.[0];
  const dark = edited.match(themeDarkPattern)?.[0];
  if (light) merged = merged.replace(themeLightPattern, block => mergeThemeBlock(block, light));
  if (dark) merged = merged.replace(themeDarkPattern, block => mergeThemeBlock(block, dark));
  const custom = edited.match(themeCustomPattern)?.[0];
  if (custom) {
    merged = themeCustomPattern.test(merged)
      ? merged.replace(themeCustomPattern, () => custom)
      : merged.replace(/\s*$/, '') + '\n' + custom + '\n';
  } else {
    merged = merged.replace(themeCustomPattern,'').replace(/\n{3,}/g,'\n\n');
  }
  return merged;
}

$('#publish').addEventListener('click', () => run(async () => {
  const file = upload.files[0];
  if (!file && !active.isText) throw new Error('Select a file to upload.');
  if (!file && active.sha && active.text === source.value) throw new Error('There are no changes to publish.');
  if (file?.size > 10_000_000) throw new Error('Upload a file smaller than 10 MB.');
  if (!confirm('Publish ' + active.path + ' to GitHub main?')) {
    status.textContent = 'Publishing cancelled.';
    return;
  }
  let text = source.value;
  let sha = active.sha;
  if (!file) {
    const latest = await latestFile(active.path);
    if (latest && latest.sha !== active.sha) {
      if (latest.text === active.text) {
        sha = latest.sha;
      } else if (active.path === 'earth.css' && themeOnlyChange(active.text, text)) {
        text = mergeThemeChange(latest.text, text);
        sha = latest.sha;
      } else {
        throw new Error('This file changed on GitHub after you opened it. Reopen ' + active.path + ', then publish again.');
      }
    }
  }
  const bytes = file ? new Uint8Array(await file.arrayBuffer()) : new TextEncoder().encode(text);
  if (/\.(json|geojson)$/i.test(active.path)) JSON.parse(new TextDecoder().decode(bytes));
  if (bytes.length > 10_000_000) throw new Error('Files must be smaller than 10 MB.');
  const result = await github(active.endpoint,{method:'PUT',payload:{
    branch,sha,message:'Update ' + active.path + ' from Earth Explorer admin',content:base64(bytes),
  }});
  try { localStorage.removeItem(draftKey()); } catch {}
  active.sha = result.content.sha;
  active.text = new TextDecoder().decode(bytes);
  if (active.isText) source.value = active.text;
  upload.value = '';
  $('#remove').disabled = false;
  renderSetting(active.path);
  renderEntries(active.path);
  status.textContent = 'Published commit ' + result.commit.sha.slice(0,7) + ' to main.';
}));

$('#remove').addEventListener('click', () => run(async () => {
  if (!active.sha || prompt('Type the full path to delete ' + active.path + ' from main.') !== active.path) {
    status.textContent = 'Deletion cancelled.';
    return;
  }
  await github(active.endpoint,{method:'DELETE',payload:{
    branch,sha:active.sha,message:'Delete ' + active.path + ' from Earth Explorer admin',
  }});
  try { localStorage.removeItem(draftKey()); } catch {}
  editor.hidden = true;
  status.textContent = 'Deleted ' + active.path + ' from main. Git history retains the previous version.';
  active = undefined;
}));
// ---------------------------------------------------------------------------
// Map and place data editor
// Edits the records in the site's map data files: add, change or remove a
// place. Each change touches only that record's text in the source.
// ---------------------------------------------------------------------------

const datasets = {
  'ocean-places.js': [
    {name: 'places', label: 'Ocean and sea places'},
  ],
  'land-geology-data.js': [
    {name: 'landforms', label: 'Landforms'},
    {name: 'rockSamples', label: 'Rock samples'},
  ],
  'landform-map.js': [
    {name: 'mountains', label: 'Mountains', columns: ['Name', 'Latitude', 'Longitude', 'Elevation in metres', 'Range', 'Location', 'Britannica article slug']},
    {name: 'riverStops', label: 'Ganga river stops', columns: ['Name', 'Latitude', 'Longitude', 'Description']},
  ],
  'history-explorer-data.js': [
    {name: 'places', label: 'History map places', columns: ['Name', 'Point [lat, lng]', 'Description', 'Source [label, URL]']},
    {name: 'routes', label: 'History map routes', columns: ['Name', 'Points [[lat, lng], ...]', 'Description', 'Source [label, URL]']},
    {name: 'polities', label: 'Polities'},
  ],
  'local-art-data.js': [
    {name: 'traditions', label: 'Local art traditions'},
  ],
  'assets/atlas-volcanoes.json': [
    {name: 'volcanoes', label: 'Volcanoes', json: true},
  ],
  'assets/world-festivals.json': [
    {name: null, label: 'World festivals', json: true},
  ],
  'assets/india-festivals.json': [
    {name: null, label: 'India festivals', json: true},
  ],
  'assets/history-empires.json': [
    {name: null, label: 'History empires', json: true},
  ],
};

const dataState = {path: '', group: 0, item: 0};

function renderDataEditor(path) {
  const panel = $('#entries');
  if (!panel) return false;
  if (path === 'site-blocks.js') {
    renderBlocks(panel);
    return true;
  }
  const groups = datasets[path];
  if (!groups) return false;
  renderDataset(panel, path, groups);
  return true;
}

function renderBlocks(panel) {
  panel.replaceChildren();
  panel.hidden = false;
  panel.dataset.mode = 'blocks';
  const config = [
    ['blockedPlaces', 'Blocked places', 'Place names stay hidden on every map and place list. One name per line.'],
    ['blockedArticles', 'Blocked articles', 'Article titles stay hidden on topic pages. One title per line.'],
    ['blockedPages', 'Blocked pages', 'Page file names send visitors back to the home page. Example: geography-world-atlas.html'],
  ];
  const fields = config.map(([name, label, help]) => {
    let values = [];
    try { values = toValue(locateDataset(source.value, {name})); } catch { values = []; }
    const wrapper = document.createElement('label');
    wrapper.textContent = label;
    const note = document.createElement('span');
    note.className = 'muted';
    note.textContent = help;
    const area = document.createElement('textarea');
    area.className = 'record-list';
    area.value = (Array.isArray(values) ? values : []).map(String).join('\n');
    wrapper.append(note, area);
    panel.append(wrapper);
    return {name, area};
  });
  const actions = document.createElement('div');
  actions.className = 'admin-row';
  const apply = document.createElement('button');
  apply.type = 'button';
  apply.textContent = 'Apply blocked lists to draft';
  apply.addEventListener('click', () => run(() => {
    const listOf = field => field.area.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const arrayText = field => {
      const items = listOf(field).map(name => '  ' + jsQuote(name) + ',');
      return items.length ? '\n' + items.join('\n') + '\n' : '';
    };
    source.value = [
      '// Managed from /admin "Blocked lists". Names in these lists stay hidden on',
      '// the site: places disappear from maps and lists, articles disappear from topic',
      '// pages, and blocked pages send visitors back to the home page.',
      '',
      'export const blockedPlaces = [' + arrayText(fields[0]) + '];',
      '',
      'export const blockedArticles = [' + arrayText(fields[1]) + '];',
      '',
      'export const blockedPages = [' + arrayText(fields[2]) + '];',
      '',
      'export function isPlaceBlocked(name) {',
      '  return blockedPlaces.includes(name);',
      '}',
      '',
      'export function isArticleBlocked(title) {',
      '  return blockedArticles.includes(title);',
      '}',
      '',
      'export function isPageBlocked(path) {',
      '  return blockedPages.includes(path);',
      '}',
      '',
    ].join('\n');
    status.textContent = 'Blocked lists updated in the editor. Save as a draft or publish when ready.';
  }));
  actions.append(apply);
  panel.append(actions);
}

function recordTitle(value) {
  if (value === null || value === undefined) return '(empty)';
  if (Array.isArray(value)) return value.length ? String(value[0]) : '(empty)';
  if (typeof value === 'object') {
    for (const key of ['name', 'title', 'id', 'state']) {
      if (typeof value[key] === 'string' && value[key]) return value[key];
    }
    return '(record)';
  }
  return String(value);
}

function blankValue(value) {
  if (Array.isArray(value)) return [];
  if (typeof value === 'number') return 0;
  if (typeof value === 'boolean') return false;
  if (value && typeof value === 'object' && value.constructor?.name !== 'Raw') return {};
  return '';
}

function unionKeys(records) {
  const keys = [];
  for (const record of records) {
    if (record && typeof record === 'object' && !Array.isArray(record) && record.constructor?.name !== 'Raw') {
      for (const key of Object.keys(record)) if (!keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

function templateRecord(records) {
  const first = records[0];
  if (Array.isArray(first)) return first.map(blankValue);
  if (first && typeof first === 'object' && first.constructor?.name !== 'Raw') {
    const template = {};
    for (const key of unionKeys(records)) {
      const sample = records.find(record => record && typeof record === 'object' && key in record && record[key] !== undefined);
      template[key] = blankValue(sample ? sample[key] : undefined);
    }
    return template;
  }
  return '';
}

function fieldSpecs(record, records, group) {
  if (Array.isArray(record)) {
    const count = Math.max(record.length, group.columns?.length || 0);
    return Array.from({length: count}, (_, index) => ({
      key: index,
      label: group.columns?.[index] || 'Field ' + (index + 1),
    }));
  }
  if (record && typeof record === 'object' && record.constructor?.name !== 'Raw') {
    return Object.keys(record).map(key => ({key, label: key}));
  }
  return [{key: null, label: group.valueLabel || 'Value'}];
}

function valueAt(record, key) {
  if (key === null) return record;
  if (Array.isArray(record)) return record[key];
  return record?.[key];
}

function buildFieldInput(value, json) {
  if (typeof value === 'boolean') {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = value;
    input.dataset.kind = 'boolean';
    return input;
  }
  if (typeof value === 'number') {
    const input = document.createElement('input');
    input.type = 'number';
    input.step = 'any';
    input.value = String(value);
    input.dataset.kind = 'number';
    return input;
  }
  if (typeof value === 'string') {
    if (value.length > 140 || value.includes('\n')) {
      const area = document.createElement('textarea');
      area.className = 'record-text';
      area.value = value;
      area.dataset.kind = 'string';
      return area;
    }
    const input = document.createElement('input');
    input.value = value;
    input.dataset.kind = 'string';
    return input;
  }
  const input = document.createElement('input');
  input.value = value === undefined ? '' : serializeCompact(value, json);
  input.dataset.kind = 'literal';
  return input;
}

function readFieldInput(input, label) {
  const kind = input.dataset.kind;
  if (kind === 'boolean') return input.checked;
  if (kind === 'number') {
    const number = Number(input.value);
    if (input.value.trim() === '' || !Number.isFinite(number)) throw new Error('Enter a number for ' + label + '.');
    return number;
  }
  if (kind === 'string') return input.value;
  const text = input.value.trim();
  if (!text) return '';
  try {
    return toValue(parseLiteral(text));
  } catch (error) {
    throw new Error('Invalid value for ' + label + ': ' + error.message);
  }
}

function validateRecord(value) {
  if (Array.isArray(value)) {
    if (!String(value[0] ?? '').trim()) throw new Error('Enter a name in the first field.');
    return;
  }
  if (value && typeof value === 'object') {
    for (const key of ['name', 'title']) {
      if (key in value && (value[key] === '' || value[key] === null)) {
        throw new Error('Enter a ' + key + ' for this record.');
      }
    }
  }
}

function renderDataset(panel, path, groups) {
  if (dataState.path !== path) {
    dataState.path = path;
    dataState.group = 0;
    dataState.item = 0;
  }
  let nodes;
  try {
    nodes = groups.map(group => locateDataset(source.value, group));
  } catch (error) {
    panel.replaceChildren();
    panel.hidden = false;
    panel.dataset.mode = 'dataset';
    panel.append(Object.assign(document.createElement('p'), {
      className: 'muted',
      textContent: 'This file could not open in the map data editor: ' + error.message + ' Use the source editor below instead.',
    }));
    return;
  }
  const groupIndex = Math.min(dataState.group, groups.length - 1);
  const group = groups[groupIndex];
  const arrayNode = nodes[groupIndex];
  panel.replaceChildren();
  panel.hidden = false;
  panel.dataset.mode = 'dataset';
  if (arrayNode.kind !== 'array') {
    panel.append(Object.assign(document.createElement('p'), {
      className: 'muted',
      textContent: 'This dataset is not a list. Use the source editor below to change it.',
    }));
    return;
  }
  const nodesList = arrayNode.items;
  const records = nodesList.map(toValue);
  dataState.group = groupIndex;
  if (typeof dataState.item === 'number' && dataState.item >= records.length) {
    dataState.item = records.length ? records.length - 1 : 'new';
  }
  if (!records.length) dataState.item = 'new';

  const controls = document.createElement('div');
  controls.className = 'admin-row';
  const groupSelect = document.createElement('select');
  groupSelect.setAttribute('aria-label', 'Map dataset');
  groups.forEach((item, index) => groupSelect.add(new Option(item.label, index)));
  groupSelect.value = String(groupIndex);
  groupSelect.addEventListener('change', () => {
    dataState.group = Number(groupSelect.value);
    dataState.item = 0;
    renderEntries(path);
  });
  const itemSelect = document.createElement('select');
  itemSelect.setAttribute('aria-label', 'Place record');
  itemSelect.add(new Option('New item', 'new'));
  records.forEach((record, index) => itemSelect.add(new Option((index + 1) + '. ' + recordTitle(record), index)));
  itemSelect.value = String(dataState.item);
  itemSelect.addEventListener('change', () => {
    dataState.item = itemSelect.value === 'new' ? 'new' : Number(itemSelect.value);
    renderEntries(path);
  });
  controls.append(groupSelect, itemSelect);
  panel.append(controls);

  const isNew = dataState.item === 'new';
  const record = isNew ? templateRecord(records) : records[dataState.item];
  const specs = fieldSpecs(record, records, group);

  const fieldsBox = document.createElement('div');
  fieldsBox.className = 'record-fields';
  panel.append(fieldsBox);
  const fields = specs.map(spec => {
    const field = document.createElement('label');
    field.textContent = spec.label;
    const input = buildFieldInput(valueAt(record, spec.key), Boolean(group.json));
    field.append(input);
    fieldsBox.append(field);
    return {input, spec};
  });

  const collect = () => {
    let base = record;
    if (Array.isArray(base)) base = [...base];
    else if (base && typeof base === 'object') base = {...base};
    else base = {};
    for (const field of fields) {
      const value = readFieldInput(field.input, field.spec.label);
      if (field.spec.key === null) base = value;
      else base[field.spec.key] = value;
    }
    validateRecord(base);
    return base;
  };

  const actions = document.createElement('div');
  actions.className = 'admin-row';

  if (isNew) {
    const add = document.createElement('button');
    add.type = 'button';
    add.textContent = 'Add item to draft';
    add.addEventListener('click', () => run(() => {
      const fresh = locateDataset(source.value, group);
      if (fresh.kind !== 'array') throw new Error('The file changed. Reopen it and try again.');
      const value = collect();
      const text = serialize(value, {json: Boolean(group.json), level: 1});
      source.value = addToArray(source.value, fresh, text);
      dataState.item = fresh.items.length;
      renderEntries(path);
      status.textContent = 'New item added in the editor. Save as a draft or publish when ready.';
    }));
    actions.append(add);
  } else {
    const apply = document.createElement('button');
    apply.type = 'button';
    apply.textContent = 'Apply item to draft';
    apply.addEventListener('click', () => run(() => {
      const fresh = locateDataset(source.value, group);
      if (fresh.kind !== 'array' || !fresh.items[dataState.item]) {
        throw new Error('The record no longer exists. Reopen the file and try again.');
      }
      const node = fresh.items[dataState.item];
      const value = collect();
      const text = serialize(value, {json: Boolean(group.json), level: 1});
      source.value = source.value.slice(0, node.start) + text + source.value.slice(node.end);
      renderEntries(path);
      status.textContent = 'Item updated in the editor. Save as a draft or publish when ready.';
    }));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove item from draft';
    remove.addEventListener('click', () => run(() => {
      const fresh = locateDataset(source.value, group);
      if (fresh.kind !== 'array' || !fresh.items[dataState.item]) {
        throw new Error('Choose an existing item to remove.');
      }
      const total = fresh.items.length;
      source.value = removeFromArray(source.value, fresh.items[dataState.item]);
      dataState.item = Math.max(0, Math.min(dataState.item, total - 2));
      renderEntries(path);
      status.textContent = 'Item removed from the draft. Save a draft or publish when ready.';
    }));
    actions.append(apply, remove);
  }
  panel.append(actions);

  const note = document.createElement('p');
  note.className = 'muted';
  note.textContent = 'Changes stay in the editor until you save a draft or publish. Blocked names are managed in Blocked lists (site-blocks.js).';
  panel.append(note);
}
