import {addLandformLayers} from './landform-map.js';
import {addContinentalDrift} from './continental-drift.js';
import {addVolcanoLayer} from './volcano-map.js';
import {addEarthquakeLayer} from './earthquake-map.js';
import {addTectonicLayer} from './tectonic-map.js';
import {getPlaceData, normalizePlaceName} from './place-data.js';

const byId = id => document.getElementById('geo-' + id);
const status = byId('status');
const countryCatalog = getPlaceData('countries.json').then(countries =>
  countries.sort((a, b) => a.name.localeCompare(b.name))
);
const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const places = [
  ['Himalayas', 28, 86.9, 'Alpine · Temperatures and vegetation change sharply with elevation.'],
  ['Indo-Gangetic Plain', 26, 81, 'Monsoon-influenced lowland · Most rainfall arrives in the summer monsoon.'],
  ['Deccan Plateau', 16.5, 76.8, 'Seasonally dry plateau · Parts of the interior lie in the Western Ghats rain shadow.'],
  ['Amazon Basin', -3.1, -60, 'Tropical rainforest · High rainfall and warm temperatures throughout the year.'],
  ['Sahara', 23.4, 13, 'Hot desert · Very low rainfall over large areas.'],
  ['Antarctic Plateau', -79, 69, 'Polar ice cap · Extremely cold and dry conditions.'],
  ['Mediterranean coast', 40, 16, 'Mediterranean · Typically dry summers and wetter winters.'],
  ['Japan', 36.2, 138.2, 'Temperate to subtropical · Latitude, elevation and seasonal winds influence regional climates.'],
];

const format = new Intl.NumberFormat('en');
const display = value => Number.isFinite(value) ? format.format(value) : 'Unavailable';

async function initializeAtlas() {
  const L = window.L;
  if (!L) throw new Error('Map library unavailable');

  const map = L.map(byId('map'), {minZoom:2, maxZoom:11, scrollWheelZoom:false}).setView([21, 8], 2);
  addContinentalDrift(map);
  addLandformLayers(L, map);
  addTectonicLayer(L, map);
  addEarthquakeLayer(L, map);
  addVolcanoLayer(L, map);
  const relief = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}',
    {maxNativeZoom:13, attribution:'Relief © Esri'}
  ).addTo(map);
  relief.on('tileerror', () => {
    if (byId('terrain').checked) byId('relief-status').hidden = false;
  });

  const [countries, populations] = await Promise.all([
    countryCatalog,
    getPlaceData('country-population.json').catch(() => ({})),
  ]);
  const paths = new Map();
  const countryLayer = L.featureGroup().addTo(map);
  const climateLayer = L.layerGroup();
  const waterLayer = L.layerGroup();
  const riverPicker = byId('river');
  const rivers = new Map();
  const riverPane = map.createPane('atlas-rivers');
  riverPane.style.zIndex = '425';
  const markers = new Map();
  let selected;
  let waterRequest;

  const density = country => {
    const population = populations[country.id]?.[0];
    return Number.isFinite(population) && country.area > 0 ? Math.round(population / country.area) : null;
  };

  function style(country) {
    const value = density(country);
    const color = value == null ? '#a0a7ab' : value < 25 ? '#9cd9f3' : value < 100 ? '#54a6e1' : value < 500 ? '#8a72dc' : '#59279f';
    return {
      color: country === selected ? '#ffd993' : '#b5c6c6',
      weight: country === selected ? 2.5 : 1,
      opacity: byId('borders').checked || country === selected ? 1 : 0,
      dashArray: byId('density').checked && value == null ? '3 3' : null,
      fillColor: byId('density').checked ? color : '#344b55',
      fillOpacity: byId('density').checked && value != null ? .78 : country === selected ? .3 : .24,
    };
  }

  function openCountry(country) {
    const previous = selected;
    selected = country;
    paths.get(previous)?.setStyle(style(previous));
    const path = paths.get(country);
    path?.setStyle(style(country)).bringToFront();
    byId('country').value = country.name;

    // Center on the mainland for countries spread across the antimeridian.
    const bounds = path?.getBounds();
    if (bounds?.isValid() && bounds.getEast() - bounds.getWest() < 140) {
      map.flyToBounds(bounds, {maxZoom:7, padding:[25,25], animate:motion});
    } else {
      map.setView([...country.center].reverse(), 4, {animate:motion});
    }

    const panel = byId('profile');
    const heading = document.createElement('h3');
    heading.textContent = country.name;
    const facts = document.createElement('p');
    const population = populations[country.id];
    facts.textContent = [
      country.capital?.length ? 'Capital · ' + country.capital.join(', ') : null,
      country.area > 0 ? display(country.area) + ' km²' : null,
      population ? display(population[0]) + ' people (' + population[1] + ')' : null,
    ].filter(Boolean).join('  |  ');
    const link = document.createElement('a');
    link.href = 'globe.html?' + new URLSearchParams({country:country.id});
    link.textContent = 'Open country profile and browse states →';
    panel.replaceChildren(heading, facts, link);
    panel.hidden = false;
    status.textContent = 'Showing ' + country.name;
  }

  for (const country of countries) {
    const rings = country.polygons?.map(([, polygon]) => polygon.map(ring => ring.map(([lon, lat]) => [lat, lon])));
    if (!rings?.length) continue;
    const path = L.polygon(rings, style(country)).addTo(countryLayer);
    const name = document.createElement('span');
    name.textContent = country.name;
    path.bindTooltip(name, {sticky:true}).on('click', () => openCountry(country));
    paths.set(country, path);
  }

  for (const [name, lat, lon, description] of places) {
    const content = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = name;
    const text = document.createElement('p');
    text.textContent = description;
    content.append(title, text);
    const marker = L.circleMarker([lat, lon], {radius:7, color:'#fff', weight:1.5, fillColor:'#e09d38', fillOpacity:1})
      .bindPopup(content).addTo(climateLayer);
    markers.set(name, marker);
  }

  const regions = [...new Set(countries.map(country => country.region).filter(Boolean))].sort();
  byId('region').append(...regions.map(region => new Option(region, region)));
  byId('region').addEventListener('change', () => {
    const region = byId('region').value;
    if (!region) {
      byId('reset').click();
      return;
    }
    const bounds = L.latLngBounds(countries.filter(country => country.region === region).map(country => [...country.center].reverse()));
    map.flyToBounds(bounds, {maxZoom:5, padding:[45,45], animate:motion});
    status.textContent = 'Showing ' + region;
  });
  byId('reset').addEventListener('click', () => {
    const previous = selected;
    selected = undefined;
    paths.get(previous)?.setStyle(style(previous));
    map.closePopup();
    map.setView([21, 8], 2, {animate:motion});
    byId('region').value = '';
    byId('country').value = '';
    byId('profile').hidden = true;
    status.textContent = 'Select a country on the map or search by name.';
  });
  byId('countries').append(...countries.map(country => new Option(country.name)));
  byId('search').addEventListener('submit', event => {
    event.preventDefault();
    const query = normalizePlaceName(byId('country').value);
    const found = countries.find(country => normalizePlaceName(country.name) === query || country.id.toLowerCase() === query);
    if (found) openCountry(found);
    else status.textContent = 'Choose a country or territory from the search suggestions.';
  });

  byId('terrain').addEventListener('change', event => {
    byId('relief-status').hidden = true;
    if (event.currentTarget.checked) relief.addTo(map);
    else relief.remove();
  });
  for (const id of ['borders', 'density']) {
    byId(id).addEventListener('change', () => {
      for (const [country, path] of paths) path.setStyle(style(country));
      byId('legend').hidden = !byId('density').checked;
    });
  }
  async function updateWaterLayer() {
    if (!byId('water').checked) {
      waterLayer.remove();
      riverPicker.disabled = true;
      return;
    }
    try {
      waterRequest ??= Promise.all(['atlas-rivers.geojson', 'atlas-lakes.geojson'].map(file => getPlaceData(file)));
      const [riverData, lakeData] = await waterRequest;
      if (!waterLayer.getLayers().length) {
        L.geoJSON(lakeData, {
          interactive:false, style:{color:'#36b8ff', weight:1.4, fillOpacity:.75},
        }).addTo(waterLayer);
        L.geoJSON(riverData, {
          pane:'atlas-rivers',
          style:{color:'#187cb9', weight:2.4, opacity:.9},
          onEachFeature(feature, layer) {
            const {name, detail, source} = feature.properties;
            const popup = document.createElement('div');
            const heading = document.createElement('strong');
            heading.textContent = name;
            const text = document.createElement('p');
            text.textContent = detail;
            const link = document.createElement('a');
            link.href = source;
            link.textContent = 'Read about this river';
            popup.append(heading, text, link);
            layer.bindPopup(popup);
            layer.on('popupopen', () => {
              riverPicker.value = name;
              layer.setStyle({color:'#10a2de', weight:4});
            });
            layer.on('popupclose', () => layer.setStyle({color:'#187cb9', weight:2.4}));
            rivers.set(name, layer);
          },
        }).addTo(waterLayer);
        riverPicker.replaceChildren(new Option('Choose a river', ''),
          ...[...rivers.keys()].map(name => new Option(name, name)));
      }
      if (byId('water').checked) {
        waterLayer.addTo(map);
        riverPicker.disabled = false;
      }
    } catch {
      waterRequest = undefined;
      waterLayer.clearLayers();
      rivers.clear();
      riverPicker.disabled = true;
      byId('water').checked = false;
      status.textContent = 'River and lake data could not load. Toggle the layer to retry.';
    }
  }
  const waterToggle = byId('water');
  waterToggle.addEventListener('change', updateWaterLayer);
  waterToggle.disabled = false;
  if (waterToggle.checked) updateWaterLayer();
  function focusRiver(name) {
    const river = rivers.get(name);
    if (!river) {
      map.closePopup();
      return;
    }
    map.fitBounds(river.getBounds(), {padding:[30,30], maxZoom:8, animate:false});
    const lines = river.getLatLngs();
    const main = lines.reduce((longest, line) => line.length > longest.length ? line : longest, []);
    river.openPopup(main[Math.floor(main.length / 2)]);
  }
  riverPicker.addEventListener('change', () => focusRiver(riverPicker.value));
  for (const button of document.querySelectorAll('[data-geo-river]')) {
    button.disabled = false;
    button.addEventListener('click', async () => {
      if (!byId('drift').hidden) byId('drift-toggle').click();
      byId('map').scrollIntoView({behavior:motion ? 'smooth' : 'instant', block:'center'});
      waterToggle.checked = true;
      await updateWaterLayer();
      if (waterToggle.checked) focusRiver(button.dataset.geoRiver);
    });
  }
  byId('climate').addEventListener('change', event => {
    if (event.currentTarget.checked) climateLayer.addTo(map);
    else climateLayer.remove();
  });
  for (const button of document.querySelectorAll('[data-geo-focus]')) {
    button.addEventListener('click', () => {
      byId('climate').checked = true;
      climateLayer.addTo(map);
      const marker = markers.get(button.dataset.geoFocus);
      map.setView(marker.getLatLng(), 6, {animate:motion});
      byId('map').scrollIntoView({behavior:motion ? 'smooth' : 'instant', block:'center'});
      marker.openPopup();
    });
  }

  function compare() {
    const [first, second] = ['first', 'second'].map(id => countries.find(country => country.id === byId(id).value));
    const table = document.createElement('table');
    function row(parent, values) {
      const line = parent.insertRow();
      for (const [index, value] of values.entries()) {
        const header = parent === table.tHead || index === 0;
        const cell = document.createElement(header ? 'th' : 'td');
        if (header) cell.scope = parent === table.tHead ? 'col' : 'row';
        cell.textContent = value;
        line.append(cell);
      }
    }
    row(table.createTHead(), ['Measure', first.name, second.name]);
    const body = table.createTBody();
    row(body, ['Region', first.region, second.region]);
    row(body, ['Area (km²)', display(first.area), display(second.area)]);
    const populationLabel = country => {
      const record = populations[country.id];
      return record ? display(record[0]) + ' (' + record[1] + ')' : 'Unavailable';
    };
    row(body, ['Population', populationLabel(first), populationLabel(second)]);
    row(body, ['People per km²', display(density(first)), display(density(second))]);
    byId('comparison').replaceChildren(table);
  }

  for (const [id, value] of [['first', 'IND'], ['second', 'JPN']]) {
    byId(id).append(...countries.map(country => new Option(country.name, country.id)));
    byId(id).value = value;
    byId(id).addEventListener('change', compare);
  }
  compare();
  status.textContent = 'Select a country on the map or search by name.';
}

initializeAtlas().catch(() => {
  status.textContent = 'The interactive atlas could not load. You can still explore countries using the 3D Globe.';
});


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
      ? format.format(matches.length) + ' matching countries and territories'
      : 'No countries or territories match this search.';
  }

  showGeography(countries.find(country => country.id === 'IND') || countries[0]);
  filterDirectory();
  search.addEventListener('input', filterDirectory);
}

initializeDirectory().catch(() => {
  byId('directory-status').textContent = 'Country directory unavailable. Reload the page to try again.';
});
