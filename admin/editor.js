const $ = selector => document.querySelector(selector);
const repo = 'Devvishal12/Earth-Explorer';
const repository = '/repos/' + repo;
const branch = 'main';
const status = $('#status');
const editor = $('#editor');
const source = $('#source');
const upload = $('#upload');
const adminTopic = document.body.dataset.adminTopic || '';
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
        : response.status === 401 ? 'Use a valid, unexpired token.' : '';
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
      const input = entries.dataset.mode === 'stories' ? entries.querySelector('input[data-index="3"]') : null;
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

function renderSetting(path) {
  const container = $('#settings');
  container.replaceChildren();
  if (path === 'earth.css') {
    const darkTheme = /:root\[data-theme="dark"\]\s*\{[^}]*\}/;
    container.hidden = !darkTheme.test(source.value);
    for (const [property,label] of [['paper','Dark background'],['ink','Dark text'],['surface','Dark cards'],['accent','Dark accent']]) {
      const valuePattern = new RegExp('(--' + property + ':\\s*)(#[0-9a-f]{3}(?:[0-9a-f]{3})?);','i');
      const value = source.value.match(darkTheme)?.[0].match(valuePattern)?.[2];
      if (!value) continue;
      const field = document.createElement('label');
      field.textContent = label;
      const color = document.createElement('input');
      color.type = 'color';
      color.value = value.length === 4 ? '#' + [...value.slice(1)].map(char => char + char).join('') : value;
      color.addEventListener('input', () => {
        source.value = source.value.replace(darkTheme, block =>
          block.replace(valuePattern, (_,prefix) => prefix + color.value + ';'));
      });
      field.append(color);
      container.append(field);
    }
    return;
  }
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
  const panel = $('#entries');
  panel.replaceChildren();
  panel.hidden = !['topics.js','index.html'].includes(path);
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

$('#publish').addEventListener('click', () => run(async () => {
  const file = upload.files[0];
  if (!file && !active.isText) throw new Error('Select a file to upload.');
  if (!file && active.sha && active.text === source.value) throw new Error('There are no changes to publish.');
  if (file?.size > 10_000_000) throw new Error('Upload a file smaller than 10 MB.');
  if (!confirm('Publish ' + active.path + ' to GitHub main?')) {
    status.textContent = 'Publishing cancelled.';
    return;
  }
  const bytes = file ? new Uint8Array(await file.arrayBuffer()) : new TextEncoder().encode(source.value);
  if (/\.(json|geojson)$/i.test(active.path)) JSON.parse(new TextDecoder().decode(bytes));
  if (bytes.length > 10_000_000) throw new Error('Files must be smaller than 10 MB.');
  const result = await github(active.endpoint,{method:'PUT',payload:{
    branch,sha:active.sha,message:'Update ' + active.path + ' from Earth Explorer admin',content:base64(bytes),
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
