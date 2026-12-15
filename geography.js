import {addLandformLayers} from './landform-map.js';
import {addContinentalDrift} from './continental-drift.js';
import {addVolcanoLayer} from './volcano-map.js';
import {addEarthquakeLayer} from './earthquake-map.js';
import {addTectonicLayer} from './tectonic-map.js';
import {leafletReady} from './leaflet-ready.js';
import {getPlaceData, normalizePlaceName} from './place-data.js';
import {countryCatalog, populationCatalog, display, density} from './geography-data.js';

const byId = id => document.getElementById('geo-' + id);
const status = byId('status');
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

async function initializeAtlas() {
  const L = await leafletReady();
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
    populationCatalog,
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

  const style = country => {
    const value = density(country, populations);
    const color = value == null ? '#a0a7ab' : value < 25 ? '#9cd9f3' : value < 100 ? '#54a6e1' : value < 500 ? '#8a72dc' : '#59279f';
    return {
      color: country === selected ? '#ffd993' : '#b5c6c6',
      weight: country === selected ? 2.5 : 1,
      opacity: byId('borders').checked || country === selected ? 1 : 0,
      dashArray: byId('density').checked && value == null ? '3 3' : null,
      fillColor: byId('density').checked ? color : '#344b55',
      fillOpacity: byId('density').checked && value != null ? .78 : country === selected ? .3 : .24,
    };
  };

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

  async function applyDeepLink() {
    const params = new URLSearchParams(location.search);
    const river = params.get('river');
    if (river) {
      waterToggle.checked = true;
      await updateWaterLayer();
      if (waterToggle.checked) focusRiver(river);
    }
    const focus = params.get('focus');
    if (focus) {
      byId('climate').checked = true;
      climateLayer.addTo(map);
      const marker = markers.get(focus);
      if (marker) {
        map.setView(marker.getLatLng(), 6, {animate:motion});
        marker.openPopup();
      }
    }
  }

  status.textContent = 'Select a country on the map or search by name.';
  applyDeepLink();
}

initializeAtlas().catch(() => {
  status.textContent = 'The interactive atlas could not load. You can still explore countries using the 3D Globe.';
});
