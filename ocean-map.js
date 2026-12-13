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

const liveStatus = byId('live-status');
const liveGrid = byId('live-grid');
const buoyPanel = byId('live-buoy');
const liveCenter = byId('live-center');
const liveRefresh = byId('live-refresh');
const liveCoast = byId('live-coast');
const oceanTime = new Intl.DateTimeFormat('en-IN', {
  timeZone:'Asia/Kolkata', dateStyle:'medium', timeStyle:'short',
});
let livePoint;
let liveRequest;
let livePin;

async function getConditions(url, signal) {
  const response = await fetch(url, {signal:AbortSignal.any([signal, AbortSignal.timeout(10_000)])});
  if (!response.ok) throw new Error('Conditions unavailable');
  return response.json();
}

function readingTime(value) {
  if (!value) return 'Time unavailable';
  const date = new Date(value.endsWith('Z') ? value : value + 'Z');
  return Number.isFinite(date.getTime()) ? oceanTime.format(date) + ' IST' : 'Time unavailable';
}

function windDirection(value) {
  if (!Number.isFinite(value) || value < 0 || value > 360) return 'Unavailable';
  const compass = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  const degrees = Math.round(value) % 360;
  return `From ${compass[Math.round(degrees / 22.5) % 16]} · ${degrees}°`;
}

function liveReading(label, value, unit, source, url, timeLabel, time, format = v => `${numberFormat.format(v)} ${unit}`) {
  const item = document.createElement('div');
  const available = Number.isFinite(value);
  const reading = element('dd', available ? format(value) : 'Unavailable');
  if (available) {
    const detail = document.createElement('small');
    const link = element('a', source);
    link.href = url;
    detail.append(link, ` · ${timeLabel} ${readingTime(time)}`);
    reading.append(detail);
  }
  item.append(element('dt', label), reading);
  return item;
}

async function loadOceanConditions(point) {
  liveRequest?.abort();
  const request = new AbortController();
  liveRequest = request;
  livePoint = point.wrap();
  const lat = livePoint.lat.toFixed(2);
  const lon = livePoint.lng.toFixed(2);
  const coordinate = `${lat}°, ${lon}°`;
  const location = liveCoast.value ? `${liveCoast.selectedOptions[0].text} offshore · ${coordinate}` : coordinate;
  liveStatus.textContent = `Loading conditions for ${location}…`;
  liveGrid.hidden = buoyPanel.hidden = true;
  liveRefresh.disabled = false;

  livePin ??= L.circleMarker(livePoint, {radius:6, color:'#fff', fillColor:'#007d94', fillOpacity:1, interactive:false}).addTo(map);
  livePin.setLatLng(point);
  const localQuery = `latitude=${lat}&longitude=${lon}&cell_selection=nearest&timezone=GMT`;
  const [marine, weather, observations] = await Promise.all([
    getConditions(`https://marine-api.open-meteo.com/v1/marine?${localQuery}&current=wave_height,sea_surface_temperature`, request.signal).catch(() => null),
    getConditions(`https://api.open-meteo.com/v1/forecast?${localQuery}&current=wind_speed_10m,wind_direction_10m`, request.signal).catch(() => null),
    getConditions(`/api/ocean-observations?lat=${lat}&lon=${lon}`, request.signal).catch(() => null),
  ]);
  if (request.signal.aborted) return;

  const sea = marine?.current;
  const wind = weather?.current;
  const satellite = observations?.satellite;
  const marineUrl = 'https://open-meteo.com/en/docs/marine-weather-api';
  const weatherUrl = 'https://open-meteo.com/en/docs';
  const hasOceanGrid = [sea?.sea_surface_temperature, sea?.wave_height, satellite?.value].some(Number.isFinite);
  if (!hasOceanGrid && !observations?.buoy) {
    liveStatus.textContent = `No ocean conditions available for ${location}. Try a point farther offshore or refresh.`;
    return;
  }

  liveStatus.textContent = `${location} · Latest available data. Model times are valid times, and satellite and buoy readings have their own observation dates.`;
  liveGrid.replaceChildren(
    liveReading('Sea-surface temperature', sea?.sea_surface_temperature, '°C', 'Open-Meteo marine model', marineUrl, 'Valid', sea?.time),
    liveReading('Significant wave height', sea?.wave_height, 'm', 'Open-Meteo wave model', marineUrl, 'Valid', sea?.time),
    liveReading('Wind speed at 10 m', hasOceanGrid ? wind?.wind_speed_10m : null, 'km/h', 'Open-Meteo weather model', weatherUrl, 'Valid', wind?.time),
    liveReading('Wind direction at 10 m', hasOceanGrid && wind?.wind_speed_10m > 0 ? wind.wind_direction_10m : null, '', 'Open-Meteo weather model', weatherUrl, 'Valid', wind?.time, windDirection),
    liveReading('Satellite-blended sea temperature', satellite?.value, '°C', 'NOAA OISST daily analysis', 'https://www.ncei.noaa.gov/products/optimum-interpolation-sst', 'Analysis date', satellite?.time)
  );
  liveGrid.hidden = false;

  const buoy = observations?.buoy;
  buoyPanel.hidden = false;
  if (!buoy) {
    buoyPanel.textContent = !observations || observations.buoyUnavailable
      ? 'NOAA buoy observations are temporarily unavailable.'
      : 'No NOAA buoy reporting within 250 km in the past 12 hours.';
    return;
  }

  const station = element('a', `NOAA NDBC buoy ${buoy.id}`);
  station.href = `https://www.ndbc.noaa.gov/station_page.php?station=${encodeURIComponent(buoy.id)}`;
  const heading = element('p', '');
  heading.append(station, ` · ${Math.round(buoy.distance)} km away · Observed ${readingTime(buoy.time)}`);
  const measurements = element('dl', '');
  for (const [label, value, unit] of [
    ['Water temperature', buoy.values.temperature, '°C'],
    ['Significant wave height', buoy.values.wave, 'm'],
    ['Wind speed at buoy sensor', buoy.values.wind, 'm/s'],
  ]) {
    const field = element('div', '');
    field.append(element('dt', label), element('dd', Number.isFinite(value) ? `${value} ${unit}` : 'Unavailable'));
    measurements.append(field);
  }
  const direction = element('div', '');
  direction.append(element('dt', 'Wind direction at buoy sensor'), element('dd', buoy.values.wind === 0 ? 'Calm' : windDirection(buoy.values.direction)));
  measurements.append(direction);
  buoyPanel.replaceChildren(heading, measurements);
}

function checkMapPoint(point) {
  liveCoast.value = '';
  loadOceanConditions(point);
}

liveCenter.disabled = !map;
liveCenter.addEventListener('click', () => checkMapPoint(map.getCenter()));
liveRefresh.addEventListener('click', () => loadOceanConditions(livePoint));
map?.on('click', event => checkMapPoint(event.latlng));

const coastalSamples = [
  ["Albania", 41.029, 19.35],
  ["Algeria", 36.053, -0.038],
  ["American Samoa", -14.045, -170.659],
  ["Angola", -11.721, 13.749],
  ["Anguilla", 18.476, -63.068],
  ["Antarctica", -70.689, 20.076],
  ["Antigua and Barbuda", 17.354, -61.756],
  ["Argentina", -39.162, -62.177],
  ["Aruba", 12.763, -70.028],
  ["Ashmore and Cartier Islands", -12.187, 123.575],
  ["Australia", -32.157, 132.894],
  ["Australian Indian Ocean Territories", -10.23, 105.655],
  ["Bahrain", 25.84, 50.357],
  ["Bangladesh", 21.15, 90.4],
  ["Barbados", 13.471, -59.537],
  ["Belgium", 51.615, 3.349],
  ["Belize", 17.337, -88.079],
  ["Benin", 6.275, 2.126],
  ["Bermuda", 32.564, -64.74],
  ["Bosnia and Herzegovina", 42.569, 17.89],
  ["Brazil", -23.15, -43.02],
  ["British Indian Ocean Territory", -7.083, 72.426],
  ["British Virgin Islands", 18.66, -64.613],
  ["Brunei", 4.921, 114.494],
  ["Bulgaria", 42.49, 27.788],
  ["Cambodia", 10.874, 103.524],
  ["Cameroon", 3.802, 9.481],
  ["Canada", 44.35, -62.85],
  ["Cape Verde", 15.402, -23.584],
  ["Cayman Islands", 19.574, -81.294],
  ["Chile", -35.081, -72.507],
  ["Colombia", 3.679, -77.329],
  ["Comoros", -11.438, 43.509],
  ["Cook Islands", -21.01, -159.771],
  ["Costa Rica", 9.586, -84.764],
  ["Croatia", 44.258, 14.933],
  ["Cuba", 21.392, -78.831],
  ["Curaçao", 12.441, -68.961],
  ["Cyprus", 34.575, 33.339],
  ["Democratic Republic of the Congo", -5.976, 12.206],
  ["Denmark", 56.9, 9.012],
  ["Djibouti", 11.794, 43.163],
  ["Dominica", 15.207, -61.546],
  ["Dominican Republic", 18.213, -70.741],
  ["East Timor", -9.057, 126.291],
  ["Ecuador", -0.523, -80.535],
  ["Egypt", 28.84, 32.865],
  ["El Salvador", 13.062, -88.599],
  ["Equatorial Guinea", 1.599, 9.484],
  ["Eritrea", 15.811, 39.555],
  ["Estonia", 59.815, 25.826],
  ["Falkland Islands", -52.197, -58.784],
  ["Faroe Islands", 62.047, -6.466],
  ["Federated States of Micronesia", 7.13, 158.16],
  ["Fiji", -17.157, 177.978],
  ["Finland", 65.197, 25.14],
  ["France", 43.263, 3.647],
  ["French Polynesia", -17.51, -149.232],
  ["French Southern and Antarctic Lands", -49.101, 69.833],
  ["Gabon", 0.807, 9.522],
  ["Georgia", 41.702, 41.495],
  ["Germany", 54.084, 11.241],
  ["Ghana", 5.382, -0.144],
  ["Greece", 39.821, 22.939],
  ["Greenland", 81.959, -45.267],
  ["Grenada", 12.305, -61.497],
  ["Guam", 13.446, 145.055],
  ["Guatemala", 15.962, -88.751],
  ["Guernsey", 49.739, -2.56],
  ["Guinea", 9.185, -13.401],
  ["Guinea-Bissau", 11.675, -15.77],
  ["Guyana", 6.533, -57.537],
  ["Haiti", 18.679, -72.652],
  ["Heard Island and McDonald Islands", -52.785, 73.426],
  ["Honduras", 16.011, -86.375],
  ["Hong Kong", 22.295, 114.448],
  ["Iceland", 66.222, -18.542],
  ["India", 17.923, 83.704],
  ["Indonesia", -1.704, 116.565],
  ["Iran", 37.038, 53.872],
  ["Iraq", 29.918, 48.406],
  ["Ireland", 53.216, -9.325],
  ["Isle of Man", 54.517, -4.598],
  ["Israel", 31.867, 34.514],
  ["Italy", 44.248, 12.661],
  ["Ivory Coast", 4.983, -5.234],
  ["Jamaica", 18.669, -77.217],
  ["Japan", 37.228, 137.683],
  ["Jersey", 49.446, -2.138],
  ["Jordan", 29.129, 34.808],
  ["Kenya", -2.718, 40.531],
  ["Kiribati", 2.098, -157.412],
  ["Kuwait", 29.484, 47.943],
  ["Latvia", 57.178, 24.024],
  ["Lebanon", 33.875, 35.386],
  ["Liberia", 5.689, -9.926],
  ["Libya", 30.506, 19.057],
  ["Lithuania", 55.097, 21.078],
  ["Macau", 22.333, 113.747],
  ["Madagascar", -19.846, 48.972],
  ["Malaysia", 4.154, 113.738],
  ["Maldives", 4.431, 73.521],
  ["Malta", 36.107, 14.363],
  ["Marshall Islands", 7.316, 171.226],
  ["Mauritania", 20.076, -16.425],
  ["Mauritius", -19.917, 57.474],
  ["Mexico", 22.334, -105.862],
  ["Monaco", 43.74, 7.765],
  ["Montenegro", 42.044, 18.886],
  ["Montserrat", 16.977, -62.148],
  ["Morocco", 29.919, -9.794],
  ["Mozambique", -18.14, 37.038],
  ["Myanmar", 19.599, 93.607],
  ["Namibia", -22.788, 14.509],
  ["Nauru", -0.25, 166.939],
  ["Netherlands", 53.097, 4.98],
  ["New Caledonia", -20.967, 165.569],
  ["New Zealand", -42.996, 170.227],
  ["Nicaragua", 12.817, -83.37],
  ["Nigeria", 5.616, 4.999],
  ["Niue", -18.763, -169.916],
  ["Norfolk Island", -28.817, 167.95],
  ["North Korea", 39.784, 127.874],
  ["Northern Mariana Islands", 15.39, 145.745],
  ["Norway", 65.2, 11.915],
  ["Oman", 20.218, 58.089],
  ["Pakistan", 25.273, 66.511],
  ["Palau", 7.732, 134.746],
  ["Palestine", 31.678, 34.348],
  ["Panama", 8.493, -79.684],
  ["Papua New Guinea", -7.791, 144.574],
  ["People's Republic of China", 38.894, 117.843],
  ["Peru", -11.06, -77.831],
  ["Philippines", 15.916, 121.817],
  ["Pitcairn Islands", -24.126, -128.291],
  ["Poland", 54.585, 19.002],
  ["Portugal", 40.006, -9.057],
  ["Puerto Rico", 17.781, -66.362],
  ["Qatar", 25.516, 51.646],
  ["Republic of the Congo", -4.703, 11.693],
  ["Romania", 44.448, 29.024],
  ["Russia", 72.984, 105.923],
  ["Saint Barthélemy", 18.13, -62.851],
  ["Saint Helena", -15.751, -5.716],
  ["Saint Kitts and Nevis", 17.532, -62.713],
  ["Saint Lucia", 14.041, -60.769],
  ["Saint Martin", 18.23, -62.852],
  ["Saint Pierre and Miquelon", 47.074, -56.032],
  ["Saint Vincent and the Grenadines", 13.53, -61.27],
  ["Samoa", -13.933, -172.466],
  ["Saudi Arabia", 27.831, 48.974],
  ["Senegal", 13.571, -16.727],
  ["Seychelles", -4.4, 55.476],
  ["Sierra Leone", 7.872, -13.016],
  ["Singapore", 1.08, 103.656],
  ["Sint Maarten", 18.153, -62.799],
  ["Slovenia", 45.57, 13.4],
  ["Solomon Islands", -10.018, 160.33],
  ["Somalia", 3.561, 47.221],
  ["Somaliland", 10.933, 46.448],
  ["South Africa", -33.842, 26.117],
  ["South Georgia and the South Sandwich Islands", -54.028, -36.667],
  ["South Korea", 35.876, 126.516],
  ["Spain", 43.568, -3.008],
  ["Sri Lanka", 8.344, 81.517],
  ["Sudan", 19.121, 37.553],
  ["Suriname", 5.967, -56.008],
  ["Sweden", 62.352, 17.78],
  ["Syria", 34.518, 35.728],
  ["São Tomé and Príncipe", 0.3, 6.911],
  ["Taiwan", 23.952, 121.798],
  ["Tanzania", -5.911, 38.987],
  ["Thailand", 13.404, 100.721],
  ["The Bahamas", 24.786, -78.451],
  ["The Gambia", 13.547, -16.764],
  ["Togo", 6.182, 1.671],
  ["Tonga", -20.922, -175.204],
  ["Trinidad and Tobago", 10.354, -61.713],
  ["Tunisia", 34.173, 10.3],
  ["Turkey", 36.686, 36.02],
  ["Turkish Republic of Northern Cyprus", 35.582, 33.281],
  ["Turks and Caicos Islands", 22.076, -71.72],
  ["Tuvalu", -8.27, 179.202],
  ["Ukraine", 46.515, 31.456],
  ["United Arab Emirates", 24.373, 54.022],
  ["United Kingdom", 53.979, -3.17],
  ["United States Virgin Islands", 18.03, -64.769],
  ["United States of America", 29.574, -94.872],
  ["Uruguay", -34.885, -55.44],
  ["Vanuatu", -14.92, 166.813],
  ["Venezuela", 10.389, -65.459],
  ["Vietnam", 17.67, 106.676],
  ["Wallis and Futuna", -14.045, -178.105],
  ["Western Sahara", 21.157, -17.146],
  ["Yemen", 13.929, 48.216],
  ["Åland", 60.433, 19.713],
];

liveCoast.append(...coastalSamples.map(([name], index) => new Option(name, String(index))));
liveCoast.disabled = !map;
liveCoast.addEventListener('change', () => {
  if (!liveCoast.value) return;
  const [, lat, lon] = coastalSamples[Number(liveCoast.value)];
  const point = L.latLng(lat, lon);
  map.flyTo(point, 6, {animate, duration:.8});
  loadOceanConditions(point);
});
