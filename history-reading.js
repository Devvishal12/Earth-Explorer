const directoryId = 'empire-sources';
const atlas = 'https://atlaspi.it/v1/entities/';
let library;

export function empireReadingURL(id) {
  return 'history.html?empire=' + encodeURIComponent(id) + '#' + directoryId;
}

async function readData(file) {
  const response = await fetch('./assets/' + file + '.json', {signal: AbortSignal.timeout(8000)});
  if (!response.ok) throw new Error('Reading library unavailable');
  return response.json();
}

function loadLibrary() {
  library ??= Promise.all([
    readData('history-empires'),
    readData('history-empire-reading'),
    readData('history-researched-rulers').catch(() => ({})),
  ]).catch(error => {
    library = undefined;
    throw error;
  });
  return library;
}

function externalLink(label, href) {
  const anchor = document.createElement('a');
  anchor.textContent = label;
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

export async function showEmpireReading(container, id, name) {
  const heading = document.createElement('h4');
  heading.textContent = 'Further reading · ' + name;
  const list = document.createElement('ul');
  const seen = new Set();
  const add = (label, href) => {
    if (!label || !/^https:\/\//i.test(href || '') || seen.has(href)) return;
    seen.add(href);
    const item = document.createElement('li');
    item.append(externalLink(label, href));
    list.append(item);
  };
  container.replaceChildren(heading, list);
  const [, articles, rulers] = await loadLibrary().catch(() => [[], {}, {}]);
  if (heading.parentNode !== container) return;
  const reading = articles[id];
  const article = reading?.article;
  const wikiPath = article && encodeURIComponent(article.replaceAll(' ', '_'));
  add(article ? article + ' · Wikipedia' : 'Search Wikipedia', article
    ? 'https://en.wikipedia.org/wiki/' + wikiPath
    : 'https://en.wikipedia.org/wiki/Special:Search?search=' + encodeURIComponent(name));
  const media = new URLSearchParams({title: 'Special:MediaSearch', type: 'image', search: article || name});
  add('Search maps and images · Wikimedia Commons', 'https://commons.wikimedia.org/w/index.php?' + media);
  for (const [label, href] of reading?.references || []) add(label, href);
  const chronology = rulers[id];
  add(chronology?.sourceTitle || 'Ruler chronology and references', chronology?.source);
  for (const {label, url} of chronology?.references || []) add(label, url);
  add('Historical record and bibliography · AtlasPI', atlas + id);
}

export function mountEmpireReading() {
  const section = document.getElementById(directoryId);
  const search = section.querySelector('input');
  const select = section.querySelector('select');
  const status = section.querySelector('[role="status"]');
  const result = section.querySelector('article');
  const byName = value => value.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase();

  loadLibrary().then(([catalog]) => {
    search.disabled = false;
    const params = new URLSearchParams(location.search);
    const requested = params.get('empire');
    const render = () => {
      const record = catalog.find(item => String(item.id) === select.value);
      result.hidden = !record;
      if (record) return showEmpireReading(result, record.id, record.name);
      result.replaceChildren();
    };
    const filter = (preferred = select.value) => {
      const query = byName(search.value.trim());
      const matches = catalog.filter(empire => [empire.name, ...(empire.aliases || [])]
        .some(name => byName(name).includes(query)));
      select.replaceChildren(...matches.map(empire => new Option(empire.name, empire.id)));
      if (matches.some(empire => String(empire.id) === preferred)) select.value = preferred;
      select.disabled = !matches.length;
      status.textContent = matches.length
        ? matches.length + (matches.length === 1 ? ' atlas record' : ' atlas records')
        : 'No empires match. Try another name or spelling.';
      render();
    };
    search.addEventListener('input', () => filter());
    select.addEventListener('change', render);
    filter(requested);
  }).catch(() => {
    status.textContent = 'The empire source library could not load. Refresh the page to try again.';
  });
}
