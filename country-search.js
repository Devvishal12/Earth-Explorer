const form = document.querySelector('#country-search');
const input = document.querySelector('#country-query');
const panel = document.querySelector('#country-results');
const status = document.querySelector('#country-search-status');
const list = document.querySelector('#country-matches');
let catalog;
let searchVersion = 0;

function getCatalog() {
  catalog ??= fetch('./assets/countries.json').then(async response => {
    if (!response.ok) throw new Error('Country catalog unavailable');
    return (await response.json()).map(({id, name, article, region}) => ({id, name, article, region}));
  }).catch(error => {
    catalog = undefined;
    throw error;
  });
  return catalog;
}

function normalize(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

function closeResults() {
  searchVersion++;
  panel.hidden = true;
}

async function search() {
  const query = normalize(input.value);
  const version = ++searchVersion;
  list.replaceChildren();
  panel.hidden = !query;
  if (!query) return;
  status.textContent = 'Finding countries…';

  try {
    const countries = await getCatalog();
    if (version !== searchVersion) return;
    const matches = countries.filter(country =>
      [country.name, country.article, country.id].some(value => normalize(value).includes(query))
    ).sort((a, b) => Number(normalize(b.name).startsWith(query)) - Number(normalize(a.name).startsWith(query)) ||
      a.name.localeCompare(b.name)).slice(0, 8);
    status.textContent = matches.length ? 'Select a country to view its profile.' : 'No countries found. Try another name.';
    list.replaceChildren(...matches.map(country => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = 'globe.html?' + new URLSearchParams({country: country.id});
      const name = document.createElement('strong');
      name.textContent = country.name;
      const region = document.createElement('span');
      region.textContent = country.region;
      link.append(name, region);
      item.append(link);
      return item;
    }));
  } catch {
    if (version === searchVersion) status.textContent = 'Country search is unavailable. Try again in a moment.';
  }
}

input.addEventListener('input', search);
input.addEventListener('focus', search);
form.addEventListener('submit', event => {
  event.preventDefault();
  const first = panel.hidden ? null : list.querySelector('a');
  if (first) first.focus();
  else search();
});
form.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) {
    event.preventDefault();
    input.focus();
    closeResults();
  } else if (event.key === 'ArrowDown' && event.target === input && !panel.hidden) {
    const first = list.querySelector('a');
    if (first) {
      event.preventDefault();
      first.focus();
    }
  }
});
form.addEventListener('focusout', event => {
  if (event.relatedTarget && !form.contains(event.relatedTarget)) closeResults();
});
document.addEventListener('pointerdown', event => {
  if (!form.contains(event.target)) closeResults();
});
