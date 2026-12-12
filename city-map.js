import {cityArticle} from './city-data.js';
import {getCountryRegions,getPlaceData} from './place-data.js';
import {stateSummary} from './state-facts.js';
import {controlLineGeometry,controlLineInfo} from './control-lines.js';

const canvas = document.querySelector('#country-outline');
const context = canvas.getContext('2d');
const markers = document.querySelector('#city-markers');
const picker = document.querySelector('#city-select');
const zoomIn = document.querySelector('#map-in');
const zoomOut = document.querySelector('#map-out');
const reset = document.querySelector('#map-reset');
const card = document.querySelector('#city-card');
const name = document.querySelector('#city-name');
const description = document.querySelector('#city-description');
const source = document.querySelector('#city-source');
const fullProfile = document.querySelector('#city-full-profile');
const photo = document.querySelector('#city-photo');
const photoCredit = photo.querySelector('a');
const catalog = fetch('./assets/country-cities.json')
  .then(response => {
    if (!response.ok) throw new Error('City data unavailable');
    return response.json();
  }).catch(() => null);
const {width, height} = canvas;
const statePicker = document.querySelector('#map-state-select');
const statePickerLabel = document.querySelector('#map-state-picker');
const tooltip = document.querySelector('#map-state-tooltip');
const hoverName = document.querySelector('#map-hover-name');
const hoverCapitalLabel = document.querySelector('#map-hover-capital-label');
const hoverCapital = document.querySelector('#map-hover-capital');
const hoverPopulation = document.querySelector('#map-hover-population');
const format = new Intl.NumberFormat('en');
const countrySeats = new Map();
let hoverTimer;
const stateStatus = document.querySelector('#map-state-status');
const directory = getPlaceData('place-catalog.json').catch(() => []);
let states = [];
let activeState;
let hoverState;
let activeCountrySignal;
let stateAnimation;
let moved = false;
let pressedState;
let controlPaths = [];
let hoveredControl;
let pinnedControl;
const controlKey = document.querySelector('#map-control-key');
const controlTooltip = document.querySelector('#map-control-tooltip');
const controlName = document.querySelector('#map-control-name');
const controlHistory = document.querySelector('#map-control-history');
const controlSeparates = document.querySelector('#map-control-separates');
const controlButtons = [...controlKey.querySelectorAll('button')];

let outline;
let administeredDisputes;
let cityMarkers = [];
let zoom = 1;
let offset = [0, 0];
let drag;
let selected;
let cityRequest;
let countryId;

function draw() {
  const dark = document.documentElement.dataset.theme === "dark";
  context.clearRect(0, 0, width, height);
  context.save();
  context.translate(width / 2 + offset[0], height / 2 + offset[1]);
  context.scale(zoom, zoom);
  context.fillStyle = dark ? '#36534e' : '#cedacf';
  context.fill(outline, 'evenodd');
  context.save();
  context.clip(outline, 'evenodd');
  context.strokeStyle = dark ? '#8aac99' : '#72947d';
  context.lineWidth = 1.5 / zoom;
  for (const state of states) {
    if (state === activeState || state === hoverState) {
      context.fillStyle = state === activeState ? (dark ? '#6e9b83' : '#79ad91') : (dark ? '#53796a' : '#a9c7af');
      context.fill(state.path,'evenodd');
    }
    context.stroke(state.path);
  }
  if (administeredDisputes) {
    context.fillStyle = '#53718d39';
    context.fill(administeredDisputes, 'evenodd');
    context.strokeStyle = '#3b5972';
    context.lineWidth = 1.7 / zoom;
    context.setLineDash([5 / zoom, 4 / zoom]);
    context.stroke(administeredDisputes);
  }
  context.restore();
  context.strokeStyle = dark ? '#a0c2ac' : '#44735b';
  context.lineWidth = 2 / zoom;
  context.stroke(outline);
  for (const {key,path} of controlPaths) {
    const {color,dash} = controlLineInfo[key];
    const highlighted = key === (hoveredControl || pinnedControl);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.setLineDash([]);
    context.strokeStyle = '#fffdf5';
    context.lineWidth = (highlighted ? 6 : 4.6) / zoom;
    context.stroke(path);
    context.strokeStyle = color;
    context.lineWidth = (highlighted ? 3.8 : 2.7) / zoom;
    context.setLineDash(dash.map(value => value/zoom));
    context.stroke(path);
  }
  context.restore();
  for (const {button, point: [x, y]} of cityMarkers) {
    const px = width / 2 + offset[0] + zoom * x;
    const py = height / 2 + offset[1] + zoom * y;
    button.style.left = px / width * 100 + '%';
    button.style.top = py / height * 100 + '%';
    button.hidden = px < 10 || py < 10 || px > width - 10 || py > height - 10;
  }
  canvas.classList.toggle("map-zoomed", zoom > 1);
  zoomIn.disabled = !!activeState || zoom >= 5;
  zoomOut.disabled = !!activeState || zoom <= 1;
}

window.addEventListener('earth-theme-change', () => { if (outline) draw(); });

function changeZoom(multiplier) {
  if (activeState) return;
  const next = Math.min(5, Math.max(1, zoom * multiplier));
  offset = next === 1 ? [0, 0] : offset.map(value => value * next / zoom);
  zoom = next;
  draw();
}

zoomIn.addEventListener('click', () => changeZoom(1.5));
zoomOut.addEventListener('click', () => changeZoom(1 / 1.5));
reset.addEventListener('click', () => {
  cancelAnimationFrame(stateAnimation);
  activeState = undefined;
  pressedState = undefined;
  showStateHover(undefined);
  hoveredControl = pinnedControl = undefined;
  showControlInfo();
  statePicker.value = '';
  if (states.length) stateStatus.textContent = 'Select a boundary to open its profile.';
  zoom = 1;
  offset = [0, 0];
  draw();
});
canvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  moved = false;
  pressedState = activeState ? undefined : stateAt(event);
  if (zoom === 1 || activeState) return;
  drag = {id: event.pointerId, x: event.clientX, y: event.clientY, offset};
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) {
    if (event.pointerType === 'mouse' && !activeState) {
      const control = controlAt(event);
      const hovered = control ? undefined : stateAt(event);
      if (hovered !== hoverState || control !== hoveredControl) {
        hoveredControl = control;
        showStateHover(hovered);
        showControlInfo();
        draw();
      }
    }
    return;
  }
  if (!moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y) < 5) return;
  if (!moved) {
    showStateHover(undefined);
    hoveredControl = undefined;
    showControlInfo();
  }
  moved = true;
  const box = canvas.getBoundingClientRect();
  offset = [
    Math.max(-width * zoom / 2, Math.min(width * zoom / 2, drag.offset[0] + (event.clientX - drag.x) * width / box.width)),
    Math.max(-height * zoom / 2, Math.min(height * zoom / 2, drag.offset[1] + (event.clientY - drag.y) * height / box.height)),
  ];
  draw();
});
canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
canvas.addEventListener('pointerleave', () => {
  if (!hoverState && !hoveredControl) return;
  showStateHover(undefined);
  hoveredControl = undefined;
  showControlInfo();
  draw();
});
canvas.addEventListener('pointercancel', () => { pressedState = undefined; });
canvas.addEventListener('click', event => {
  const state = pressedState || stateAt(event);
  pressedState = undefined;
  if (moved || activeState) return;
  if (state) openState(state);
});
statePicker.addEventListener('change', () => {
  const state = states.find(entry => entry.code === statePicker.value);
  if (state && !activeState) openState(state);
});
window.addEventListener('pageshow', event => {
  if (event.persisted && outline) reset.click();
});

function administrativeSeat(state) {
  if (!countrySeats.has(state.country)) {
    countrySeats.set(state.country,getCountryRegions(state.country).then(groups =>
      new Map(groups.map(([code,,rows]) => [code,rows.filter(row => row[7] === 'PPLA').map(row => row[1])]))
    ).catch(() => new Map()));
  }
  return countrySeats.get(state.country).then(seats => seats.get(state.code) || []);
}

function showStateHover(state) {
  clearTimeout(hoverTimer);
  hoverState = state;
  canvas.classList.toggle('state-hover',!!state);
  tooltip.hidden = !state;
  if (!state) return;
  hoverName.textContent = state.label;
  hoverCapitalLabel.textContent = 'Capital';
  hoverCapital.textContent = 'Loading…';
  hoverPopulation.textContent = 'Loading…';
  const signal = activeCountrySignal;
  hoverTimer = setTimeout(async () => {
    const facts = await stateSummary(state.entity);
    if (signal.aborted || hoverState !== state) return;
    const population = facts.population;
    hoverPopulation.textContent = population ?
      format.format(population.amount) + (population.year ? ' (' + population.year + ')' : '') : 'Unavailable';
    const capitals = facts.capitals || [];
    if (capitals.length) {
      hoverCapital.textContent = capitals.join(', ');
      return;
    }
    const seats = await administrativeSeat(state);
    if (signal.aborted || hoverState !== state) return;
    if (seats.length) hoverCapitalLabel.textContent = 'Administrative seat';
    hoverCapital.textContent = seats.join(', ') || 'Unavailable';
  },130);
}

function mapCoordinates(event) {
  const box = canvas.getBoundingClientRect();
  return [
    ((event.clientX-box.left)*width/box.width-width/2-offset[0])/zoom,
    ((event.clientY-box.top)*height/box.height-height/2-offset[1])/zoom,
  ];
}

function controlAt(event) {
  if (!controlPaths.length) return undefined;
  const [x,y] = mapCoordinates(event);
  context.save();
  context.lineWidth = 8 / zoom;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  const match = controlPaths.find(({path}) => context.isPointInStroke(path,x,y));
  context.restore();
  return match?.key;
}

function showControlInfo() {
  const info = controlLineInfo[hoveredControl || pinnedControl];
  controlTooltip.hidden = !info || !!hoverState;
  if (info) {
    controlName.textContent = info.name;
    controlHistory.textContent = info.history;
    controlSeparates.textContent = info.separates;
  }
  for (const button of controlButtons) button.setAttribute('aria-pressed',String(button.dataset.controlLine === pinnedControl));
}

for (const button of controlButtons) button.addEventListener('click', () => {
  const key = button.dataset.controlLine;
  pinnedControl = pinnedControl === key ? undefined : key;
  hoveredControl = undefined;
  showStateHover(undefined);
  showControlInfo();
  draw();
});

function stateAt(event) {
  if (!states.length) return undefined;
  const [x,y] = mapCoordinates(event);
  if (!context.isPointInPath(outline,x,y,'evenodd')) return undefined;
  return states.find(({path,bounds:[left,top,right,bottom]}) =>
    x >= left && x <= right && y >= top && y <= bottom && context.isPointInPath(path,x,y,'evenodd'));
}

function openState(state) {
  activeState = state;
  showStateHover(undefined);
  hoveredControl = pinnedControl = undefined;
  showControlInfo();
  statePicker.value = state.code;
  stateStatus.textContent = 'Opening ' + state.label + '…';
  const [left,top,right,bottom] = state.bounds;
  const target = Math.min(18,Math.max(1.18,Math.min((width-76)/Math.max(1,right-left),(height-76)/Math.max(1,bottom-top))));
  const finalOffset = [-(left+right)/2*target,-(top+bottom)/2*target];
  const from = zoom;
  const startOffset = [...offset];
  const start = performance.now();
  const signal = activeCountrySignal;
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 530;
  function frame(time) {
    if (signal.aborted || activeState !== state) return;
    const fraction = duration ? Math.min(1,(time-start)/duration) : 1;
    const eased = 1-Math.pow(1-fraction,3);
    zoom = from + (target-from)*eased;
    offset = startOffset.map((value,i) => value+(finalOffset[i]-value)*eased);
    draw();
    if (fraction < 1) stateAnimation = requestAnimationFrame(frame);
    else location.href = 'state.html?' + new URLSearchParams({country:state.country,region:state.code});
  }
  stateAnimation = requestAnimationFrame(frame);
}

async function loadStates(country, signal, projectPoint) {
  stateStatus.textContent = 'Loading state boundaries…';
  try {
    const nations = await directory;
    if (signal.aborted) return;
    const iso = {KOS:'XKX',SDS:'SSD',PSX:'PSE'}[country.id] || country.id;
    const nation = nations.find(row => row[2] === iso);
    const rows = nation ? await getPlaceData('state-boundaries/' + nation[0] + '.json') : [];
    if (signal.aborted) return;
    states = rows.map(([code,label,entity,polygons]) => {
      const path = new Path2D();
      const bounds = [Infinity,Infinity,-Infinity,-Infinity];
      for (const polygon of polygons) for (const ring of polygon) {
        ring.forEach((point,i) => {
          const [x,y] = projectPoint(point);
          if (i===0) path.moveTo(x,y); else path.lineTo(x,y);
          bounds[0] = Math.min(bounds[0],x);
          bounds[1] = Math.min(bounds[1],y);
          bounds[2] = Math.max(bounds[2],x);
          bounds[3] = Math.max(bounds[3],y);
        });
        path.closePath();
      }
      return {code,label,entity,path,bounds,country:nation[0]};
    });
    statePicker.append(...states.map(state => new Option(state.label,state.code)));
    statePickerLabel.hidden = !states.length;
    stateStatus.textContent = states.length ? 'Select a boundary to open its profile.' : '';
    canvas.setAttribute('aria-label','Map of ' + country.name + ' with state and city markers');
    draw();
  } catch {
    if (!signal.aborted) stateStatus.textContent = 'State boundaries are unavailable for this country.';
  }
}

async function showCity(index, countrySignal) {
  const entry = cityMarkers[index];
  if (!entry) return;
  cityRequest?.abort();
  const request = new AbortController();
  cityRequest = request;
  const signal = AbortSignal.any([request.signal, countrySignal, AbortSignal.timeout(12000)]);
  selected?.setAttribute('aria-pressed', 'false');
  selected = entry.button;
  selected.setAttribute('aria-pressed', 'true');
  picker.value = String(index);
  if (selected.hidden) {
    offset = entry.point.map(value => -value * zoom);
    draw();
  }
  const [label,,,capital, entity] = entry.city;
  fullProfile.href = 'city.html?' + new URLSearchParams({country: countryId, city: String(index)});
  card.hidden = false;
  photo.hidden = true;
  photo.querySelector('img').removeAttribute('src');
  name.textContent = label;
  description.textContent = capital ? 'Capital · Loading city details…' : 'Loading city details…';
  source.href = entity ? 'https://www.wikidata.org/wiki/' + entity : 'https://en.wikipedia.org/wiki/Special:Search?search=' + encodeURIComponent(label);
  try {
    const article = await cityArticle(entry.city, signal);
    if (signal.aborted) return;
    description.textContent = article?.extract?.trim() || (capital ? 'Capital city. A short summary is unavailable.' : 'A short summary is unavailable.');
    if (!article) return;
    source.href = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(article.title.replaceAll(' ', '_'));
    if (article.thumbnail && article.pageimage && !/\b(flag|logo|coat of arms|locator map)\b/i.test(article.pageimage.replaceAll('_', ' '))) {
      const image = new Image();
      image.alt = 'View of ' + label;
      photo.querySelector('img').replaceWith(image);
      photoCredit.href = 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(article.pageimage.replaceAll(' ', '_'));
      image.onload = () => { if (!countrySignal.aborted && cityRequest === request) photo.hidden = false; };
      image.src = article.thumbnail.source;
    }
  } catch {
    if (!countrySignal.aborted && cityRequest === request) description.textContent = 'City details could not be loaded. You can open the source below.';
  }
}

export function renderCityMap(country, signal) {
  countryId = country.id;
  activeCountrySignal = signal;
  states = [];
  statePickerLabel.hidden = true;
  statePicker.replaceChildren(new Option('Choose a state or region',''));
  canvas.classList.remove('state-hover');
  canvas.title = '';
  card.hidden = true;
  selected = undefined;
  cityMarkers = [];
  markers.replaceChildren();
  picker.replaceChildren(new Option('Loading cities…', ''));
  picker.disabled = true;
  picker.onchange = null;
  const [longitude, latitude] = country.center;
  const horizontalScale = Math.max(.2, Math.cos(latitude * Math.PI / 180));
  const flatten = ([x,y]) => [(((x - longitude + 540) % 360) - 180) * horizontalScale, -y];
  const rings = country.polygons.flatMap(([, polygon]) => polygon.map(ring => ring.map(flatten)));
  const points = rings.flat();
  const xs = points.map(([x]) => x);
  const ys = points.map(([,y]) => y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const scale = Math.min((width - 70) / Math.max(right - left, .001), (height - 70) / Math.max(bottom - top, .001));
  const project = ([x,y]) => [(x - (left + right) / 2) * scale, (y - (top + bottom) / 2) * scale];
  function pathFromRings(rings) {
    const path = new Path2D();
    for (const ring of rings) {
      ring.forEach((point,i) => {
        if (i === 0) path.moveTo(...project(point));
        else path.lineTo(...project(point));
      });
      path.closePath();
    }
    return path;
  }
  outline = pathFromRings(rings);
  controlPaths = country.id === 'IND' ? Object.entries(controlLineGeometry).map(([key,lines]) => {
    const path = new Path2D();
    for (const line of lines) line.forEach((point,i) => {
      const coords = project(flatten(point));
      if (i === 0) path.moveTo(...coords); else path.lineTo(...coords);
    });
    return {key,path};
  }) : [];
  controlKey.hidden = !controlPaths.length;
  administeredDisputes = country.administeredDisputes ?
    pathFromRings(country.administeredDisputes.flatMap(([,polygon]) => polygon.map(ring => ring.map(flatten)))) : undefined;
  const boundaryLabel = document.querySelector('#map-boundary-view');
  boundaryLabel.hidden = country.boundaryView !== 'india';
  document.querySelector('#map-boundary-detail').textContent = administeredDisputes ?
    'Dashed blue areas show territory claimed by India and administered by Pakistan or China. Pakistan-administered areas include Gilgit-Baltistan and Azad Jammu and Kashmir (PoK).' :
    'The Kashmir boundary follows India’s claim. Actual administration differs in disputed areas.';
  canvas.setAttribute('aria-label', 'Outline map of ' + country.name);
  reset.click();
  loadStates(country, signal, point => project(flatten(point)));
  catalog.then(data => {
    if (signal.aborted) return;
    const cities = data?.[country.id] || [];
    picker.replaceChildren(new Option(cities.length ? 'Choose a city' : 'No mapped cities available', ''));
    picker.disabled = cities.length === 0;
    cityMarkers = cities.map((city, index) => {
      const [label,x,y,capital] = city;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'city-pin';
      button.textContent = capital ? '★' : '●';
      button.dataset.capital = String(capital);
      button.title = capital ? label + ' (capital)' : label;
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed','false');
      button.addEventListener('click', () => showCity(index, signal));
      markers.append(button);
      picker.add(new Option(button.title, String(index)));
      return {button, city, point:project(flatten([x,y]))};
    });
    picker.onchange = () => {
      if (picker.value !== '') showCity(Number(picker.value), signal);
    };
    draw();
  });
}
