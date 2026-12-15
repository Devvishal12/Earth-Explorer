import {createHistoryData,mountHistoricalBoundaries} from './history-boundaries.js';
import {addRelief,mountHistoryExplorer} from './history-explorer.js';
import {eras, events} from './history-events.js';

import {mountEmpireReading} from './history-reading.js';
import {leafletReady} from './leaflet-ready.js';

mountEmpireReading();

const byId = name => document.getElementById('history-' + name);
const era = byId('era');
const region = byId('region');
const india = byId('india');
const slider = byId('time');
const detail = byId('detail');
const list = byId('event-list');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
era.append(...Object.entries(eras).map(([value,label]) => new Option(label,value)));
region.append(...[...new Set(events.map(event => event.region))].sort().map(label => new Option(label)));

const L = await leafletReady();
let map;
let markerLayer;
let indiaOnly = false;
let visible = [];
let selected = events.find(event => event.photo);
const markers = new Map();
const buttons = new Map();

try {
  if (!L) throw new Error('Leaflet unavailable');
  map = L.map(byId('map'), {minZoom:2, maxZoom:10, scrollWheelZoom:false}).setView([20,11],2);
  addRelief(L,map);
  markerLayer = L.layerGroup().addTo(map);
} catch {
  byId('map').hidden = true;
  byId('map-fallback').hidden = false;
}

const atlasData = createHistoryData();
const selectBoundaryYear = mountHistoricalBoundaries(L,map,atlasData,markerLayer);
mountHistoryExplorer(L,map,atlasData,selectBoundaryYear);

function text(tag,value,className) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

function link(label,href) {
  const node = text('a',label);
  node.href = href;
  return node;
}

function showEvent(event, center = true) {
  const previous = selected;
  selected = event;
  if (previous) {
    buttons.get(previous)?.setAttribute('aria-pressed','false');
    markers.get(previous)?.setStyle({fillColor:'#f2ad63',radius:6});
  }
  const index = visible.indexOf(event);
  slider.value = String(index);
  slider.setAttribute('aria-valuetext',event.date + ' · ' + event.title);
  byId('date').textContent = event.date;
  selectBoundaryYear(event.year);
  const button = buttons.get(event);
  button?.setAttribute('aria-pressed','true');
  if (button && (button.offsetTop < list.scrollTop || button.offsetTop + button.offsetHeight > list.scrollTop + list.clientHeight)) {
    list.scrollTop = Math.max(0,button.offsetTop - 12);
  }
  const marker = markers.get(event);
  marker?.setStyle({fillColor:'#abdcff',radius:8}).bringToFront();
  if (center && map) map.setView(event.at,5,{animate:!reducedMotion.matches});

  const sections = [
    text('p',event.date + ' · ' + event.place,'history-note'),
    text('h3',event.title),
    text('p',event.summary),
  ];
  if (event.photo) {
    const [src,caption,credit] = event.photo;
    const figure = document.createElement('figure');
    const image = document.createElement('img');
    image.src = src;
    image.alt = caption;
    image.loading = 'lazy';
    const note = document.createElement('figcaption');
    note.append(caption + ' · ',link('Photo credit',credit));
    figure.append(image,note);
    sections.push(figure);
  }
  sections.push(link(event.source[0] + ' ↗',event.source[1]));
  detail.replaceChildren(...sections);
  detail.hidden = false;
}

function updateFilters() {
  visible = events.filter(event =>
    (!era.value || event.era === era.value) &&
    (indiaOnly ? event.india : !region.value || event.region === region.value)
  );
  list.replaceChildren();
  buttons.clear();
  markerLayer?.clearLayers();
  markers.clear();
  slider.max = String(Math.max(0,visible.length - 1));
  slider.disabled = visible.length < 2;
  byId('first').textContent = visible[0]?.date || '';
  byId('last').textContent = visible.at(-1)?.date || '';
  byId('status').textContent = visible.length
    ? visible.length + (visible.length === 1 ? ' event' : ' events')
    : 'No events match this combination. Try a different era or region.';
  region.disabled = indiaOnly;
  india.setAttribute('aria-pressed',String(indiaOnly));

  if (!visible.length) {
    selected = undefined;
    detail.hidden = true;
    byId('date').textContent = '';
    return;
  }

  for (const event of visible) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed','false');
    button.append(text('time',event.date),text('span',event.title));
    button.addEventListener('click',() => showEvent(event));
    list.append(button);
    buttons.set(event,button);

    if (markerLayer) {
      const label = text('span',event.title);
      const marker = L.circleMarker(event.at,{radius:6,color:'#172838',weight:1.5,fillColor:'#f2ad63',fillOpacity:1})
        .bindTooltip(label).on('click',() => showEvent(event)).addTo(markerLayer);
      markers.set(event,marker);
    }
  }

  const centered = !visible.includes(selected) || indiaOnly || Boolean(region.value);
  showEvent(visible.includes(selected) ? selected : visible[0],centered);
}

india.addEventListener('click',() => {
  indiaOnly = !indiaOnly;
  updateFilters();
});
era.addEventListener('change',updateFilters);
region.addEventListener('change',updateFilters);
slider.addEventListener('input',() => showEvent(visible[Number(slider.value)]));
updateFilters();
