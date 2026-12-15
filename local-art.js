import { traditions } from './local-art-data.js';
import { isPlaceBlocked } from './site-blocks.js';

const visibleTraditions = traditions.filter(entry => !isPlaceBlocked(entry.name));

const filters = document.querySelector('#local-art-filters');
const country = document.querySelector('#local-art-country');
const region = document.querySelector('#local-art-region');
const bihar = document.querySelector('#local-art-bihar');
const results = document.querySelector('#local-art-results');
const status = document.querySelector('#local-art-status');
const catalog = [...visibleTraditions, {country: 'India', region: 'Bihar'}];
const sortedUnique = values => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'en'));

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function link(url, label) {
  const node = element('a', label);
  node.href = url;
  return node;
}

function detail(label, text) {
  const node = document.createElement('details');
  node.append(element('summary', label), element('p', text));
  return node;
}

function profile(entry) {
  const card = document.createElement('article');
  const place = element('p', `${entry.region} · ${entry.country}`);
  place.className = 'local-art-region';
  card.append(element('h3', entry.name), place);

  if (entry.photo) {
    const figure = document.createElement('figure');
    const image = document.createElement('img');
    image.loading = 'lazy';
    image.alt = entry.photoAlt || entry.name;
    image.src = entry.photo;
    const caption = document.createElement('figcaption');
    caption.append(link(entry.photoSource, entry.credit), ' · ');
    caption.append(entry.licenseUrl ? link(entry.licenseUrl, entry.license) : entry.license);
    image.addEventListener('error', () => { image.hidden = true; }, {once: true});
    figure.append(image, caption);
    card.append(figure);
  }

  const reading = element('p', '');
  reading.append(link(entry.source, 'Read about this tradition'));
  card.append(detail('How it’s made', entry.method), detail('Artists and makers', entry.makers), reading);
  return card;
}

function render() {
  const matches = visibleTraditions.filter(entry =>
    (!country.value || entry.country === country.value) &&
    (!region.value || entry.region === region.value));
  const showBihar = (!country.value || country.value === 'India') &&
    (!region.value || region.value === 'Bihar');
  bihar.hidden = !showBihar;
  results.replaceChildren(...matches.map(profile));
  const count = matches.length + (showBihar ? 2 : 0);
  status.textContent = count ? `${count} ${count === 1 ? 'tradition' : 'traditions'}` : 'No profiles for this selection yet.';
}

function updateRegions() {
  const regions = country.value
    ? sortedUnique(catalog.filter(entry => entry.country === country.value).map(entry => entry.region))
    : [];
  region.replaceChildren(new Option('All regions', ''), ...regions.map(name => new Option(name, name)));
  region.disabled = !country.value;
  render();
}

country.replaceChildren(new Option('All countries', ''), ...sortedUnique(catalog.map(entry => entry.country)).map(name => new Option(name, name)));
country.value = 'India';
country.addEventListener('change', updateRegions);
region.addEventListener('change', render);
updateRegions();
filters.hidden = false;
