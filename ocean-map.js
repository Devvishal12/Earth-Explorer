import {places} from './ocean-places.js';
import {getPlaceData} from './place-data.js';
import {addMonsoonCurrents} from './monsoon-currents.js';
import {addMarineLife} from './marine-life.js';

const byId = id => document.getElementById('ocean-' + id);
const picker = byId('place');
const profile = byId('profile');
const status = byId('status');
const L = window.L;
const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const map = L?.map(byId('map'), {minZoom:1, maxZoom:10, scrollWheelZoom:false});
const markers = new Map();
const layer = map && L.layerGroup().addTo(map);
const depthSlider = byId('depth-slider');
const numberFormat = new Intl.NumberFormat('en');
const zones = [
  {from:0, temperature:25, name:'Sunlight zone', color:'#135779', light:'Sunlight supports photosynthesis.', life:'Phytoplankton, tuna and jellyfish.'},
  {from:200, temperature:12, name:'Twilight zone', color:'#17446b', light:'Faint sunlight remains, generally too weak for photosynthesis.', life:'Lanternfish, bristlemouths and some squid.'},
  {from:1000, temperature:4, name:'Midnight zone', color:'#243359', light:'No sunlight reaches this zone. Some animals produce their own light.', life:'Deep-sea anglerfish, gulper eels and other deep-water animals.'},
  {from:4000, temperature:2, name:'Abyssal zone', color:'#242744', light:'No sunlight reaches these waters.', life:'Sea cucumbers, brittle stars and other animals feed on or near the seafloor.'},
  {from:6000, temperature:2, name:'Hadal zone', color:'#211b35', light:'Complete darkness apart from light produced by organisms.', life:'Amphipods and microbes live in deep trenches. Some snailfish inhabit shallower parts of this zone.'},
];
let selected;
let tileFailed = false;

if (map) {
  map.createPane('ocean-fallback');
  map.getPane('ocean-fallback').style.zIndex = 190;
  map.attributionControl.addAttribution('Country outlines · Earth Explorer');
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom:10,
    attribution:'Ocean basemap &copy; Esri, GEBCO, NOAA',
  }).on('tileerror', () => {
    tileFailed = true;
    status.textContent = 'Some ocean tiles are unavailable. You can still choose a place and read its profile.';
  }).addTo(map);

  getPlaceData('countries.json').then(countries => {
    const outlines = countries.map(country => ({
      type:'Feature',
      properties:{},
      geometry:{type:'MultiPolygon', coordinates:country.polygons.map(([, polygon]) => polygon)},
    }));
    L.geoJSON(outlines, {
      pane:'ocean-fallback', interactive:false,
      style:{color:'#718c98', weight:.6, fillColor:'#34545e', fillOpacity:1},
    }).addTo(map);
  }).catch(() => {});
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function updateDepth(depth = depthSlider.valueAsNumber) {
  depthSlider.value = depth;
  const nextIndex = zones.findIndex(zone => zone.from > depth);
  const zone = zones[nextIndex === -1 ? zones.length - 1 : nextIndex - 1];
  const next = zones[nextIndex];
  const temperature = next
    ? zone.temperature + (next.temperature - zone.temperature) * (depth - zone.from) / (next.from - zone.from)
    : zone.temperature;
  const value = `${numberFormat.format(depth)} m`;
  byId('depth-value').textContent = value;
  depthSlider.setAttribute('aria-valuetext', `${value}, ${zone.name}`);
  byId('depth-zone').textContent = zone.name;
  byId('depth-light').textContent = zone.light;
  byId('depth-temperature').textContent = `About ${Math.round(temperature)} °C`;
  byId('depth-life').textContent = depth >= 9000
    ? 'Amphipods and microbes are examples of life found at these trench depths.'
    : zone.life;
  byId('depth-reading').style.setProperty('--water-color', zone.color);
}

function selectPlace(place) {
  markers.get(selected)?.getElement()?.classList.remove('is-selected');
  selected = place;
  markers.get(place)?.getElement()?.classList.add('is-selected');
  picker.value = place?.name ?? '';
  profile.hidden = !place;
  if (!place) return;

  byId('profile-title').textContent = place.name;
  const facts = [
    ['Approximate area', place.area],
    ['Deepest surveyed point', place.deep],
    ['Currents', place.current],
    ['How it formed', place.geology],
    ['Featured coast', place.site],
    ['Marine life and habitat', place.life],
  ];
  byId('facts').replaceChildren(...facts.filter(([, value]) => value).map(([label, value]) => {
    const fact = document.createElement('div');
    fact.append(element('dt', label), element('dd', value));
    return fact;
  }));
  byId('sources').replaceChildren(...place.sources.map(([label, url]) => {
    const item = document.createElement('li');
    const link = element('a', label);
    link.href = url;
    item.append(link);
    return item;
  }));
  byId('reef').hidden = place.name !== 'Pacific Ocean';
  byId('dive').hidden = !place.dive;
  status.textContent = `${place.name} profile opened below the map.`;
  map?.flyTo(place.point, place.zoom, {animate, duration:.8});
}

function showView(india) {
  selectPlace(null);
  byId('india').setAttribute('aria-pressed', india);
  byId('world').setAttribute('aria-pressed', !india);
  picker.replaceChildren(new Option('Choose a place', ''));
  layer?.clearLayers();
  markers.clear();

  const visible = places.filter(place => india ? place.india : place.group !== 'Indian coastal states and territories');
  const groups = new Map();
  for (const place of visible) {
    if (!groups.has(place.group)) {
      const group = document.createElement('optgroup');
      group.label = place.group;
      picker.append(group);
      groups.set(place.group, group);
    }
    groups.get(place.group).append(new Option(place.name, place.name));

    if (layer) {
      const marker = L.marker(place.point, {
        title:place.name,
        icon:L.divIcon({className:'ocean-marker',html:'<span></span>',iconSize:[24,24]}),
      }).bindTooltip(place.name).on('click', () => selectPlace(place)).addTo(layer);
      markers.set(place, marker);
    }
  }

  if (india) map?.fitBounds([[0,63],[27,98]], {padding:[12,12], animate});
  else map?.setView([17,0], map.getSize().x < 600 ? 1 : 2, {animate});
  status.textContent = !map || tileFailed
    ? 'Map imagery may be unavailable. Choose a place to open its profile.'
    : 'Select a marker or choose a place to open its profile.';
}

picker.addEventListener('change', () => selectPlace(places.find(place => place.name === picker.value)));
byId('world').addEventListener('click', () => showView(false));
byId('india').addEventListener('click', () => showView(true));
depthSlider.addEventListener('input', () => updateDepth());
for (const button of byId('depth').querySelectorAll('[data-depth]')) {
  button.addEventListener('click', () => updateDepth(Number(button.dataset.depth)));
}
byId('dive').addEventListener('click', () => {
  updateDepth(selected.dive);
  depthSlider.focus({preventScroll:true});
  byId('depth').scrollIntoView({behavior:animate ? 'smooth' : 'auto'});
});
updateDepth();
if (map) map.setView([17,0], 1);
showView(false);
addMonsoonCurrents(L, map);
addMarineLife(L, map, animate);
