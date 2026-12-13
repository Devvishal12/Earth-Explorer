import {landforms, photos, rockSamples} from './land-geology-data.js';
import {getPlaceData} from './place-data.js';

const byId = id => document.getElementById(id);
const region = byId('land-region');
const state = byId('land-state');
const type = byId('land-type');
const picker = byId('land-place');
const profile = byId('land-profile');
const status = byId('land-map-status');
const photo = byId('land-photo');
const L = window.L;
const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const map = L?.map('land-map', {minZoom:0, maxZoom:12, scrollWheelZoom:false});
const layer = map && L.layerGroup().addTo(map);
const markers = new Map();
const colors = {Mountain:'#70449d', 'Mountain range':'#70449d', 'Mountain pass':'#70449d', Hills:'#70449d', Plateau:'#1d7869', Escarpment:'#1d7869', Desert:'#aa4d15', Canyon:'#953e31', Valley:'#953e31'};
let selected;

if (map) {
  map.setView([20,12], 1);
  map.createPane('land-outline').style.zIndex = 190;
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom:12,
    attribution:'Shaded relief &copy; Esri',
  }).addTo(map);

  getPlaceData('countries.json').then(countries => L.geoJSON(countries.map(country => ({
    type:'Feature',
    properties:{},
    geometry:{type:'MultiPolygon', coordinates:country.polygons.map(([, polygon]) => polygon)},
  })), {
    pane:'land-outline', interactive:false,
    style:{color:'#667d86', weight:.6, fillColor:'#c2c9ba', fillOpacity:1},
  }).addTo(map)).catch(() => {});
}

function mapPoint(place) {
  return place.regionPoints?.[state.value] ?? place.countryPoints?.[region.value] ?? place.point;
}

function showProfile(place) {
  markers.get(selected)?.getElement()?.classList.remove('is-selected');
  selected = place;
  profile.hidden = !place;
  if (!place) return;

  picker.value = place.name;
  markers.get(place)?.getElement()?.classList.add('is-selected');
  const heading = byId('land-profile-name');
  heading.textContent = place.name;
  byId('land-profile-location').textContent = `${place.type} · ${place.location}`;
  const regionNames = Object.entries(place.regions).map(([country, regions]) =>
    regions.length ? `${country} (${regions.join(', ')})` : country);
  byId('land-profile-location').append(` · ${regionNames.join(' · ')}`);
  byId('land-measure-label').textContent = place.measure[0];
  byId('land-measure').textContent = place.measure[1];
  byId('land-formation').textContent = place.formation;
  byId('land-source').href = place.source;
  const picture = photos[place.photoKey];
  byId('land-figure').hidden = !picture;
  if (picture) {
    const [image, source, credit] = picture;
    byId('land-photo-credit').href = source;
    byId('land-photo-credit').textContent = credit;
    photo.alt = place.alt;
    photo.src = image;
  }
  status.textContent = `${place.name} profile opened below the map.`;
  map?.flyTo(mapPoint(place), place.zoom, {animate, duration:.8});
  heading.focus({preventScroll:true});
  profile.scrollIntoView({block:'nearest', behavior:animate ? 'smooth' : 'auto'});
}

function updateLandforms() {
  showProfile(null);
  layer?.clearLayers();
  markers.clear();
  const visible = landforms.filter(place => {
    const regions = place.regions[region.value];
    return (!region.value || regions) && (!state.value || regions?.includes(state.value))
      && (!type.value || place.type === type.value);
  });
  picker.replaceChildren(new Option('Choose a place', ''), ...visible.map(place => new Option(place.name, place.name)));
  picker.disabled = !visible.length;
  status.textContent = visible.length
    ? `${visible.length} featured landforms. ${map ? 'Choose a marker or select a place.' : 'Select a place to read its profile.'}`
    : 'No featured landforms match these filters. Try another type or region.';

  if (!layer || !visible.length) return;
  for (const place of visible) {
    const dot = document.createElement('span');
    dot.style.setProperty('--land-color', colors[place.type]);
    const icon = L.divIcon({className:'land-marker', html:dot, iconSize:[28,28]});
    const marker = L.marker(mapPoint(place), {icon, title:place.name, alt:place.name})
      .bindTooltip(place.name).on('click', () => showProfile(place)).addTo(layer);
    markers.set(place, marker);
  }
  map.fitBounds(visible.map(mapPoint), {padding:[26,26], maxZoom:5, animate});
}

picker.addEventListener('change', () => showProfile(landforms.find(place => place.name === picker.value)));
const sorted = values => [...new Set(values)].sort((a,b) => a.localeCompare(b,'en'));
region.append(...sorted(landforms.flatMap(place => Object.keys(place.regions))).map(name => new Option(name, name)));
type.append(...sorted(landforms.map(place => place.type)).map(name => new Option(name, name)));
function updateStates() {
  const regions = sorted(landforms.flatMap(place => place.regions[region.value] ?? []));
  state.replaceChildren(new Option('All states and regions', ''), ...regions.map(name => new Option(name, name)));
  state.disabled = !regions.length;
  updateLandforms();
}
region.addEventListener('change', updateStates);
state.addEventListener('change', updateLandforms);
type.addEventListener('change', updateLandforms);
photo.addEventListener('error', () => { byId('land-figure').hidden = true; });
updateStates();

const stages = [
  ['Magma', 'Molten rock beneath the surface can cool and solidify. Underground cooling can form granite. Lava at the surface can cool into basalt.'],
  ['Igneous rock', 'At the surface, water, ice and wind weather the rock and transport its fragments as sediment.'],
  ['Sediment', 'Sand, mud and other particles accumulate. Burial compacts the layers, and minerals can cement the grains together.'],
  ['Sedimentary rock', 'If buried deeply or squeezed during mountain building, the rock can change under heat and pressure while staying solid.'],
  ['Metamorphic rock', 'Minerals or textures have changed in the solid state. Under suitable conditions, some of the rock can later melt, producing magma again.'],
];
const play = byId('rock-play');
let stage = 0;
let playback;
const steps = stages.map(([name], index) => {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = name;
  button.addEventListener('click', () => showStage(index));
  item.append(button);
  byId('rock-steps').append(item);
  return button;
});

function showStage(index) {
  stage = index;
  const [name, description] = stages[stage];
  byId('rock-stage-title').textContent = name;
  byId('rock-stage-copy').textContent = description;
  steps.forEach((step, i) => step.setAttribute('aria-pressed', i === stage));
  if (animate) byId('rock-stage').animate([{opacity:.35},{opacity:1}], {duration:250});
}

function nextStage() {
  showStage((stage + 1) % stages.length);
}
function toggleCycle() {
  if (playback) {
    clearInterval(playback);
    playback = undefined;
  } else {
    playback = setInterval(nextStage, 4500);
  }
  play.textContent = playback ? 'Pause cycle' : 'Play cycle';
  play.setAttribute('aria-pressed', Boolean(playback));
}

byId('rock-next').addEventListener('click', nextStage);
play.addEventListener('click', toggleCycle);
showStage(0);

const samplePanel = byId('rock-sample');
const sampleHeading = byId('rock-sample-name');
const samplePhoto = byId('rock-sample-photo');
const sampleFigure = byId('rock-sample-figure');
const sampleButtons = new Map();
const rockLayer = map && L.featureGroup().addTo(map);
const rockMapControls = byId('rock-map-controls');
const rockMapLink = byId('rock-sample-map');
const rockCountry = byId('rock-map-country');
const rockState = byId('rock-map-state');
let selectedRock;
let mappedRock;

function fitRockLocations() {
  const bounds = rockLayer?.getBounds();
  if (bounds?.isValid()) map.fitBounds(bounds, {padding:[30,30], maxZoom:7, animate});
}

function rockSiteImagery([lat, lon]) {
  const longitudeSpan = .025 / Math.max(.2, Math.cos(lat * Math.PI / 180));
  const bbox = [lon - longitudeSpan, lat - .016, lon + longitudeSpan, lat + .016].join(',');
  const service = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer';
  const params = new URLSearchParams({bbox, bboxSR:'4326', imageSR:'3857', size:'320,210', format:'jpg', f:'image'});
  return [`${service}/export?${params}`, service, 'Esri World Imagery and contributors', 'Satellite or aerial view around the marker'];
}

function rockLocationPopup(location) {
  const popup = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = location.name;
  const place = document.createElement('p');
  place.textContent = `${location.region}, ${location.country}`;
  popup.append(heading, place);

  const photoNote = document.createElement('p');
  const nearbyPhotos = document.createElement('a');
  nearbyPhotos.href = `https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search=${encodeURIComponent(`${location.name} ${location.region}`)}`;
  nearbyPhotos.textContent = 'Search Wikimedia Commons for location photos';
  photoNote.append(nearbyPhotos);
  const siteImagery = rockSiteImagery(location.point);
  const figure = document.createElement('figure');
  function showImage(imageInfo) {
    const [image, page, credit, caption] = imageInfo;
    const img = document.createElement('img');
    img.alt = caption;
    const figcaption = document.createElement('figcaption');
    const attribution = document.createElement('a');
    attribution.href = page;
    attribution.textContent = credit;
    figcaption.append(caption, ' · ', attribution);
    img.addEventListener('error', () => {
      if (imageInfo === siteImagery) figure.replaceWith(photoNote);
      else showImage(siteImagery);
    }, {once:true});
    img.src = image;
    figure.replaceChildren(img, figcaption);
  }
  showImage(location.photo ?? siteImagery);
  popup.append(figure);

  const facts = document.createElement('dl');
  for (const [title, text] of [['Rock age', location.age], ['How it formed here', location.formation]]) {
    const label = document.createElement('dt');
    const value = document.createElement('dd');
    label.textContent = title;
    value.textContent = text;
    facts.append(label, value);
  }
  popup.append(facts);
  for (const [label, url] of [location.source, location.ageSource].filter(Boolean)) {
    const line = document.createElement('p');
    const link = document.createElement('a');
    link.textContent = label;
    link.href = url;
    line.append(link);
    popup.append(line);
  }
  return popup;
}

function showRockLocations(rock) {
  if (!rockLayer) return;
  if (mappedRock !== rock) {
    mappedRock = rock;
    const countries = sorted(rock?.locations.map(location => location.country) ?? []);
    rockCountry.replaceChildren(new Option('All countries and territories', ''), ...countries.map(name => new Option(name, name)));
    updateRockStates();
  } else {
    renderRockLocations();
  }
}

function renderRockLocations() {
  const rock = mappedRock;
  rockLayer.clearLayers();
  rockMapControls.hidden = !rock;
  if (!rock) return;

  const visible = rock.locations.filter(location =>
    (!rockCountry.value || location.country === rockCountry.value) &&
    (!rockState.value || location.region === rockState.value));
  const longitudes = visible.map(({point}) => point[1]).sort((a,b) => a-b);
  let cut = longitudes[0];
  let largestGap = (cut + 360) - longitudes.at(-1);
  for (let i = 1; i < longitudes.length; i++) {
    const gap = longitudes[i] - longitudes[i - 1];
    if (gap > largestGap) {
      largestGap = gap;
      cut = longitudes[i];
    }
  }
  for (const location of visible) {
    const {point:[lat, lon], name} = location;
    const longitude = lon < cut ? lon + 360 : lon;
    const symbol = document.createElement('span');
    symbol.setAttribute('aria-hidden', 'true');
    const icon = L.divIcon({className:'rock-location-marker', html:symbol, iconSize:[25,25]});
    L.marker([lat, longitude], {icon, title:`${rock.name} · ${name}`, zIndexOffset:600})
      .bindTooltip(name)
      .bindPopup(() => rockLocationPopup(location), {className:'rock-location-popup', maxWidth:265, maxHeight:340})
      .addTo(rockLayer);
  }

  byId('rock-map-status').textContent = `${rock.name} · ${visible.length} of ${rock.locations.length} example locations. Markers are approximate.`;
  fitRockLocations();
}

function updateRockStates() {
  const regions = sorted(mappedRock?.locations.filter(location => location.country === rockCountry.value)
    .map(location => location.region) ?? []);
  rockState.replaceChildren(new Option('All states and regions', ''), ...regions.map(name => new Option(name, name)));
  rockState.disabled = !regions.length;
  renderRockLocations();
}

rockMapLink.hidden = !map;
rockMapLink.addEventListener('click', () => showRockLocations(selectedRock));
rockCountry.addEventListener('change', updateRockStates);
rockState.addEventListener('change', renderRockLocations);
byId('rock-map-fit').addEventListener('click', fitRockLocations);
byId('rock-map-clear').addEventListener('click', () => showRockLocations(null));

function setSampleFact(field, [text, label, url]) {
  const link = document.createElement('a');
  link.textContent = label;
  link.href = url;
  byId('rock-sample-' + field).replaceChildren(text, ' ', link);
}

function showSample(rock) {
  selectedRock = rock;
  for (const [entry, button] of sampleButtons) button.setAttribute('aria-pressed', entry === rock);
  sampleHeading.textContent = rock.name;
  byId('rock-sample-type').textContent = rock.type;
  const [image, source, credit] = rock.photo;
  byId('rock-sample-credit').href = source;
  byId('rock-sample-credit').textContent = credit;
  samplePhoto.alt = rock.alt;
  sampleFigure.hidden = false;
  samplePhoto.src = image;
  setSampleFact('formation', rock.formation);
  setSampleFact('india', rock.india);
  setSampleFact('world', rock.world);
  showRockLocations(rock);
  samplePanel.hidden = false;
  sampleHeading.focus({preventScroll:true});
  samplePanel.scrollIntoView({block:'nearest', behavior:animate ? 'smooth' : 'auto'});
}

samplePhoto.addEventListener('error', () => { sampleFigure.hidden = true; });
for (const rock of rockSamples) {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = rock.name;
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-controls', samplePanel.id);
  button.addEventListener('click', () => showSample(rock));
  sampleButtons.set(rock, button);
  item.append(button);
  byId('rock-samples').append(item);
}
