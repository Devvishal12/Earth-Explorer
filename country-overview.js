import {renderCityMap} from './city-map.js';

const photo = document.querySelector('#country-photo');
const region = document.querySelector('#country-region');
const facts = document.querySelector('#country-facts');
const format = new Intl.NumberFormat('en');

const featured = {
  IND: ['assets/culture.webp', 'Taj Mahal, Agra', 'https://commons.wikimedia.org/wiki/File:Taj_Mahal_(Edited).jpeg'],
  JPN: ['assets/japan-fuji.webp', 'Mount Fuji and the Shinkansen', 'https://commons.wikimedia.org/wiki/File:Series-N700a-Mt.Fuji.jpg'],
  AUS: ['assets/sea.webp', 'Great Barrier Reef', 'https://commons.wikimedia.org/wiki/File:ISS-45_StoryOfWater,_Great_Barrier_Reef,_Australia.jpg'],
  BHS: ['assets/bahamas-landsat.webp', 'Ocean Sand, Bahamas', 'https://images.nasa.gov/details/GSFC_20171208_Archive_e001879'],
  EGY: ['assets/history.webp', 'Giza pyramid complex', 'https://commons.wikimedia.org/wiki/File:Pyramids_of_the_Giza_Necropolis.jpg'],
  USA: ['assets/land.webp', 'Grand Canyon', 'https://commons.wikimedia.org/wiki/File:Canyon_River_Tree_(165872763).jpeg'],
  GBR: ['assets/mysteries.webp', 'Stonehenge', 'https://commons.wikimedia.org/wiki/File:Stonehenge2007_07_30.jpg'],
};
const population = fetch('./assets/country-population.json')
  .then(response => response.ok ? response.json() : {})
  .catch(() => ({}));

function showPhoto(src, caption, source) {
  const image = new Image();
  image.alt = caption;
  const note = document.createElement('figcaption');
  const credit = document.createElement('a');
  credit.textContent = 'Photo credit';
  credit.href = source;
  note.append(caption, ' · ', credit);
  photo.replaceChildren(image, note);
  image.addEventListener('load', () => {
    if (photo.contains(image)) photo.hidden = false;
  }, { once: true });
  image.src = src;
}

export function showGeographyPhoto(html, country) {
  if (featured[country.id]) return;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const image of doc.querySelectorAll('figure img, .thumb img')) {
    const width = Number(image.getAttribute('width'));
    const height = Number(image.getAttribute('height'));
    const src = new URL(image.getAttribute('src') || '', 'https://en.wikipedia.org');
    if (!['upload.wikimedia.org', 'thumb.wikimedia.org'].includes(src.hostname) || width < 160 || height < 90 ||
        !/\.(?:jpe?g|webp)(?:$|\/)/i.test(src.pathname) ||
        /(?:map|flag|coat_of_arms|diagram|topo[_-]|satellite_map)/i.test(src.pathname)) continue;
    const file = image.closest('a')?.getAttribute('href')?.match(/(?:^|\/)File:([^#?]+)/)?.[1];
    if (!file) continue;
    const caption = image.closest('figure, .thumb')?.querySelector('figcaption, .thumbcaption')?.textContent.trim();
    const larger = new URL(image.getAttribute('srcset')?.trim().split(/\s+/)[0] || src.href, src);
    showPhoto(larger.origin === src.origin ? larger.href : src.href, caption || country.name, 'https://commons.wikimedia.org/wiki/File:' + file);
    return;
  }
}

function addFact(title, value) {
  const row = document.createElement('div');
  const label = document.createElement('dt');
  const detail = document.createElement('dd');
  label.textContent = title;
  detail.textContent = value;
  row.append(label, detail);
  facts.append(row);
  return detail;
}

export function renderOverview(country, signal) {
  region.textContent = country.region;
  photo.hidden = true;
  photo.replaceChildren();
  if (featured[country.id]) showPhoto(...featured[country.id]);
  renderCityMap(country, signal);
  facts.replaceChildren();
  addFact('Capital', country.capital.join(', ') || 'Unavailable');
  const people = addFact('Population', 'Loading…');
  addFact('Area', country.area == null ? 'Unavailable' : format.format(country.area) + ' km²');
  population.then(dataset => {
    if (signal.aborted) return;
    const estimate = dataset[country.id];
    people.textContent = estimate ? format.format(estimate[0]) : 'Unavailable';
    if (estimate) {
      const source = document.createElement('a');
      source.href = 'https://data.worldbank.org/indicator/SP.POP.TOTL';
      source.textContent = estimate[1] + ' · World Bank';
      people.append(source);
    }
  });
}
