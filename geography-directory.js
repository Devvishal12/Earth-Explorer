import {getPlaceData, normalizePlaceName} from './place-data.js';
import {countryCatalog, display} from './geography-data.js';

const byId = id => document.getElementById('geo-' + id);

async function initializeDirectory() {
  const [countries, physicalGeography] = await Promise.all([
    countryCatalog,
    getPlaceData('country-geography.json').catch(() => ({})),
  ]);
  const search = byId('directory-search');
  const list = byId('directory-list');
  const detail = byId('directory-detail');
  const directoryStatus = byId('directory-status');
  const buttons = new Map();
  let selected;

  function showGeography(country) {
    buttons.get(selected)?.setAttribute('aria-pressed', 'false');
    selected = country;
    buttons.get(country).setAttribute('aria-pressed', 'true');
    const heading = document.createElement('h3');
    heading.textContent = country.name;
    const facts = document.createElement('dl');
    facts.className = 'geo-directory-facts';
    const data = {
      Region:country.region,
      'Area (km²)':country.area > 0 ? display(country.area) : null,
      ...physicalGeography[country.id],
    };
    for (const [label, value] of Object.entries(data)) {
      if (!value) continue;
      const term = document.createElement('dt');
      const description = document.createElement('dd');
      term.textContent = label;
      description.textContent = value;
      facts.append(term, description);
    }
    const actions = document.createElement('div');
    actions.className = 'geo-directory-actions';
    const profile = document.createElement('a');
    profile.href = 'globe.html?' + new URLSearchParams({country:country.id});
    profile.textContent = 'Open full country profile →';
    const reference = document.createElement('a');
    reference.href = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(country.article.replaceAll(' ', '_'));
    reference.textContent = 'Read more about ' + country.name;
    actions.append(profile, reference);
    detail.replaceChildren(heading, facts, actions);
  }

  for (const country of countries) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = country.name;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => showGeography(country));
    list.append(button);
    buttons.set(country, button);
  }

  function filterDirectory() {
    const query = normalizePlaceName(search.value);
    const matches = countries.filter(country =>
      normalizePlaceName(country.name).includes(query) || country.id.toLowerCase() === query
    );
    const visible = new Set(matches);
    for (const [country, button] of buttons) button.hidden = !visible.has(country);
    detail.hidden = !matches.length;
    if (matches.length && !visible.has(selected)) showGeography(matches[0]);
    directoryStatus.textContent = matches.length
      ? display(matches.length) + ' matching countries and territories'
      : 'No countries or territories match this search.';
  }

  showGeography(countries.find(country => country.id === 'IND') || countries[0]);
  filterDirectory();
  search.addEventListener('input', filterDirectory);
}

initializeDirectory().catch(() => {
  byId('directory-status').textContent = 'Country directory unavailable. Reload the page to try again.';
});
