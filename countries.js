import {mountCapitalClock} from './capital-clock.js';
import {mountGlobeClouds} from './globe-clouds.js';
import {mountGlobeClock} from './globe-clock.js';
import {countryCapitalDestinations,discoverCountryLandmarks} from './country-landmarks.js';
import {createOrbitalGlobe} from './orbital-globe.js';
import {flyToSurface, returnToOrbit, zoomOutToOrbit} from './surface-flight.js';
import {findPlaceCountry,getCountryRegions,getPlaceData} from './place-data.js';
import {renderOverview, showGeographyPhoto} from './country-overview.js';

const countryDirectory = getPlaceData('place-catalog.json').catch(() => []);
const host = document.querySelector('#orbital-globe');
const stage = document.querySelector('#globe');
const fullscreen = document.querySelector('#globe-fullscreen');
fullscreen.hidden = !document.fullscreenEnabled || !stage.requestFullscreen;
fullscreen.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement === stage) await document.exitFullscreen();
    else await stage.requestFullscreen();
  } catch {
    fullscreen.hidden = true;
  }
});
document.addEventListener('fullscreenchange', () => {
  fullscreen.textContent = document.fullscreenElement === stage ? 'Exit full screen' : 'Full screen';
});

const orbitLabel = document.querySelector('#orbit-label');
const flyButton = document.querySelector('#country-fly');
const capitalFlights = document.createElement('div');
flyButton.after(capitalFlights);
const landmarkList = document.querySelector('#country-landmark-list');
const landmarkStatus = document.querySelector('#country-landmarks-status');
let discovery;
const clock = mountGlobeClock();
const showCapitalTime = mountCapitalClock(clock.now);
let globe;
try {
  globe = createOrbitalGlobe(host, clock.now, startManualDayPreview);
} catch {
  host.classList.add('orbit-fallback');
  document.querySelector('.country-picker span').textContent = 'Choose a country to explore its surface';
}
mountGlobeClouds(globe, clock.now);
const picker = document.querySelector('#country-select');
const reset = document.querySelector('#country-reset');
const topicControls = document.querySelector('#country-topics');
const rotationButtons = new Map([
  ['real', document.querySelector('#spin')],
  ['auto', document.querySelector('#auto-spin')],
]);
const rotationStatus = document.querySelector('#globe-rotation-status');
rotationButtons.get('real').title = 'Return to the live globe position and resume its 24-hour rotation';
const coreTunnelButton = document.querySelector('#core-tunnel-toggle');
let tunnel;
if (!globe) coreTunnelButton.disabled = true;
else coreTunnelButton.addEventListener('click', async () => {
  coreTunnelButton.disabled = true;
  try {
    tunnel ??= await import('./core-tunnel.js').then(module => module.createCoreTunnel({globe, utcNow: clock.now, host, button: coreTunnelButton}));
    tunnel.setActive(!tunnel.active);
  } catch {
    coreTunnelButton.textContent = 'Core Tunnel: Off';
  } finally {
    coreTunnelButton.disabled = false;
  }
});
addEventListener('pagehide', () => { tunnel?.destroy(); globe?.destroy(); }, {once: true});
const controlsToggle = document.querySelector('#globe-controls-toggle');
const controlsContent = document.querySelector('#globe-controls-content');
controlsToggle.addEventListener('click', () => {
  const collapsed = !controlsContent.inert;
  controlsContent.inert = collapsed;
  controlsToggle.closest('.map-controls').classList.toggle('controls-collapsed', collapsed);
  controlsToggle.setAttribute('aria-expanded', String(!collapsed));
  const label = collapsed ? 'Expand globe controls' : 'Collapse globe controls';
  controlsToggle.setAttribute('aria-label', label);
  controlsToggle.title = label;
  controlsToggle.firstElementChild.textContent = collapsed ? '›' : '‹';
});
const profile = document.querySelector('#country-profile');
const status = document.querySelector('#country-status');
const sections = document.querySelector('#country-sections');

const topics = [
  ['Geography', /^(geography|physical geography|landscape|terrain)/i],
  ['History', /^(history|early history|historical background)/i],
  ['Politics', /^(government|politics|political system|administration)/i],
  ['Culture', /^(culture|cultural life|society and culture|arts and culture)/i],
];
let pending;
let pointer;
let active;
let rotationMode = 'real';

function startManualDayPreview() {
  if (active) return;
  rotationMode = 'manual';
  updateRotation();
}

function updateRotation() {
  const running = active ? null : rotationMode;
  for (const [mode, button] of rotationButtons) {
    button.setAttribute('aria-pressed', String(Boolean(globe) && running === mode));
    button.disabled = !globe || (mode === 'auto' && Boolean(active));
  }
  rotationStatus.textContent = !globe ? '3D globe unavailable' : active ? 'Rotation paused' :
    running === 'real' ? 'Live rotation · 24 h per turn' :
    running === 'auto' ? 'Auto-spin · 72 s per turn' :
    'Manual rotation';
  globe?.setRotation(running);
}

for (const [mode, button] of rotationButtons) {
  button.addEventListener('click', () => {
    rotationMode = mode === 'auto' && rotationMode !== 'auto' ? 'auto' : 'real';
    if (active && mode === 'real') {
      reset.click();
      return;
    }
    updateRotation();
  });
}
updateRotation();

function insideRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i];
    const [c, d] = ring[j];
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) inside = !inside;
  }
  return inside;
}

function contains(country, x, y) {
  return country.polygons.some(([[left, bottom, right, top], [outer, ...holes]]) =>
    x >= left && x <= right && y >= bottom && y <= top &&
    insideRing(x, y, outer) && !holes.some(ring => insideRing(x, y, ring)));
}

let subdivisions = [];
let indiaSubdivisions = [];
let countryCatalog = [];
let regionCatalog;

function buildSubdivisions(rows, country) {
  return rows.map(([region,name,,polygons]) => ({
    code:region,name,country,
    polygons:polygons.filter(polygon => polygon[0]?.length).map(polygon => {
      const bounds = [Infinity,Infinity,-Infinity,-Infinity];
      for (const [lon,lat] of polygon[0]) {
        bounds[0] = Math.min(bounds[0],lon);
        bounds[1] = Math.min(bounds[1],lat);
        bounds[2] = Math.max(bounds[2],lon);
        bounds[3] = Math.max(bounds[3],lat);
      }
      return [bounds,polygon];
    }),
  }));
}

function subdivisionAt(point) {
  if (!point || !globe?.stateBoundariesVisible) return undefined;
  return subdivisions.find(region => contains(region,...point));
}

function flyToSubdivision(region, point) {
  const country = active || countryCatalog.find(item => item.id === region.country);
  if (!country) return;
  const signal = pending?.signal || new AbortController().signal;
  const profileURL = 'state.html?' + new URLSearchParams({country:region.country,region:region.code});
  regionCatalog ??= getCountryRegions(region.country,signal).catch(() => {
    if (!signal.aborted) regionCatalog = undefined;
    return [];
  });
  const destination = regionCatalog.then(rows => {
    const cities = rows.find(([code]) => code === region.code)?.[2] || [];
    const sharedCapital = region.country === 'IN' && ['10','23'].includes(region.code)
      ? [1274746,'Chandigarh',30.73629,76.7884]
      : undefined;
    const seat = sharedCapital || cities.find(city => city[7] === 'PPLA' || city[7] === 'PPLC');
    return seat
      ? {name:seat[1],point:[seat[3],seat[2]],placeId:seat[0],capitalOf:region.name,profileURL}
      : {name:region.name,point,profileURL};
  });
  flyToSurface(country,globe,destination,signal);
}

function articleLink(country, anchor, label) {
  const link = document.createElement('a');
  link.textContent = label;
  link.href = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(country.article.replaceAll(' ', '_')) +
    (anchor ? '#' + encodeURIComponent(anchor) : '');
  return link;
}

async function wiki(params, signal) {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    origin: '*', action: 'parse', format: 'json', formatversion: '2', redirects: '1', ...params,
  });
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Country source unavailable');
  const data = await response.json();
  if (!data.parse) throw new Error('Country article unavailable');
  return data.parse;
}

function excerpt(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const paragraphs = [...doc.querySelectorAll('p')].filter(p => !p.closest('table, figure, aside'));
  for (const paragraph of paragraphs) {
    paragraph.querySelectorAll('.reference, .mw-editsection').forEach(node => node.remove());
    const text = paragraph.textContent.replace(/\s+/g, ' ').trim();
    if (text.length > 75) {
      if (text.length < 560) return text;
      const sentences = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)];
      const brief = sentences.slice(0, 2).map(item => item.segment).join('').trim();
      return brief.length <= 560 ? brief : text.slice(0, 550).replace(/\s+\S*$/, '') + '…';
    }
  }
  return '';
}

function clearHover() {
  orbitLabel.hidden = true;
  globe?.inspect();
  globe?.outline(active);
}

function flyToCountryLandmark(target) {
  if (!active || !pending || !discovery) return;
  const destination = target || discovery.then(({landmarks,fallback}) => landmarks[0] || fallback);
  flyToSurface(active,globe,destination,pending.signal);
}

function loadLandmarkList(country,signal) {
  capitalFlights.replaceChildren();
  landmarkList.replaceChildren();
  landmarkStatus.textContent = 'Finding landmarks…';
  countryCapitalDestinations(country,(x,y) => contains(country,x,y),signal).then(capitals => {
    if (signal.aborted) return;
    for (const capital of capitals) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'country-fly';
      button.textContent = 'Explore ' + capital.name;
      button.addEventListener('click',() => flyToCountryLandmark(capital));
      capitalFlights.append(button);
    }
  });
  discovery = discoverCountryLandmarks(country,(x,y) => contains(country,x,y),signal);
  discovery.then(({landmarks}) => {
    if (signal.aborted) return;
    landmarkStatus.textContent = landmarks.length ? '' : 'No landmark destinations found.';
    for (const landmark of landmarks) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      const label = document.createElement('span');
      label.textContent = landmark.name;
      const direction = document.createElement('span');
      direction.textContent = '↗';
      direction.setAttribute('aria-hidden','true');
      button.append(label,direction);
      button.addEventListener('click',() => flyToCountryLandmark(landmark));
      item.append(button);
      landmarkList.append(item);
    }
  });
}

async function showCountry(country) {
  if (active === country) return;
  active = country;
  globe?.setActiveCountry(country.id);
  pending?.abort();
  returnToOrbit();
  const request = new AbortController();
  pending = request;
  picker.value = country.id;
  updateRotation();
  clearHover();
  loadLandmarkList(country,request.signal);
  subdivisions = [];
  regionCatalog = undefined;
  globe?.setStateBoundaries();
  globe?.fly(country.center,2.25,750,request.signal);
  profile.hidden = false;
  profile.scrollTop = 0;
  host.closest('.globe-stage').classList.add('profile-open');
  document.querySelector('#country-name').textContent = country.name;
  renderOverview(country, request.signal);
  showCapitalTime(country, request.signal);
  const directoryLink = document.querySelector('#browse-country-cities');
  directoryLink.href = 'places.html';
  countryDirectory.then(async directory => {
    if (request.signal.aborted) return;
    const match = findPlaceCountry(directory,country.id);
    if (!match) return;
    const [code] = match;
    directoryLink.href = 'places.html?' + new URLSearchParams({country:code});
    if (!globe) return;
    try {
      const rows = await getPlaceData('state-boundaries/' + code + '.json',request.signal);
      if (request.signal.aborted) return;
      subdivisions = buildSubdivisions(rows,code);
      globe.setStateBoundaries(rows);
    } catch { /* The country remains explorable when its subdivision data is unavailable. */ }
  });
  status.textContent = 'Loading country details…';
  const cards = topics.map(([title]) => {
    const card = document.createElement('article');
    card.className = 'entry';
    const heading = document.createElement('h3');
    heading.textContent = title;
    const copy = document.createElement('p');
    card.append(heading, copy, articleLink(country, title, 'Read about ' + title.toLowerCase()));
    return {card, copy};
  });
  sections.replaceChildren(...cards.map(({card}) => card));
  const buttons = topics.map(([title], i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = title;
    button.setAttribute('aria-controls', 'country-section-' + i);
    cards[i].card.id = 'country-section-' + i;
    button.addEventListener('click', () => selectTopic(i));
    return button;
  });
  function selectTopic(selected) {
    buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === selected));
      cards[i].card.hidden = i !== selected;
    });
  }
  topicControls.replaceChildren(...buttons);
  selectTopic(0);
  const articleSignal = AbortSignal.any([request.signal,AbortSignal.timeout(12000)]);
  try {
    const index = await wiki({page: country.article, prop: 'sections'}, articleSignal);
    await Promise.allSettled(topics.map(async ([title, pattern], i) => {
      const section = index.sections.find(item => item.toclevel === 1 && pattern.test(item.line)) ??
        index.sections.find(item => pattern.test(item.line));
      const {card, copy} = cards[i];
      if (!section) {
        copy.textContent = 'Explore this topic in the country article.';
        card.lastElementChild.replaceWith(articleLink(country, '', 'Read country article'));
        return;
      }
      card.lastElementChild.replaceWith(articleLink(country, section.anchor, 'Read more about ' + title.toLowerCase()));
      const article = await wiki({page: index.title, prop: 'text', section: section.index}, articleSignal);
      if (i === 0 && !articleSignal.aborted) showGeographyPhoto(article.text, country);
      copy.textContent = excerpt(article.text) || 'Read the full section for details.';
    }));
  } catch {
    // Keep the source links available if the network request fails.
  } finally {
    if (pending === request) {
      status.textContent = '';
      for (const {copy} of cards) {
        if (!copy.textContent) copy.textContent = 'Summary unavailable. Open the article to read more.';
      }
    }
  }
}

reset.addEventListener('click', () => {
  pending?.abort();
  pending = undefined;
  showCapitalTime();
  subdivisions = indiaSubdivisions;
  regionCatalog = undefined;
  globe?.setActiveCountry();
  globe?.setStateBoundaries();
  active = undefined;
  updateRotation();
  picker.value = '';
  returnToOrbit();
  clearHover();
  globe?.overview();
  profile.hidden = true;
  host.closest('.globe-stage').classList.remove('profile-open');
  (controlsContent.inert ? controlsToggle : picker).focus();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !profile.hidden) reset.click();
});

async function loadCountryBoundaries() {
  if ('DecompressionStream' in window) {
    try {
      const compressed = await fetch('./assets/countries.json.gz');
      if (compressed.ok && compressed.body) {
        return await new Response(compressed.body.pipeThrough(new DecompressionStream('gzip'))).json();
      }
    } catch { /* The original catalog works in browsers without streaming gzip. */ }
  }
  return getPlaceData('countries.json');
}

try {
  const countries = await loadCountryBoundaries();
  countryCatalog = countries;
  globe?.setWorldBorders(countries);
  countries.sort((a,b) => a.name.localeCompare(b.name));
  if (globe) getPlaceData('state-boundaries/IN.json').then(rows => {
    indiaSubdivisions = buildSubdivisions(rows,'IN');
    if (!active) subdivisions = indiaSubdivisions;
  }).catch(() => {});
  picker.append(...countries.map(country => new Option(country.name, country.id)));
  picker.disabled = false;
  picker.addEventListener('change', () => {
    const country = countries.find(item => item.id === picker.value);
    if (country) showCountry(country);
    else if (active) reset.click();
  });
  const india = countries.find(item => item.id === 'IND');
  const requested = new URLSearchParams(location.search).get('country');
  const selected = countries.find(country => country.id === requested);
  function countryAt(point) {
    if (!point) return undefined;
    const [x,y] = point;
    return india && contains(india,x,y) ? india : countries.find(item => contains(item,x,y));
  }
  let dragging = false;
  host.addEventListener('pointerdown', event => {
    pointer = event.isPrimary && event.button === 0 ? [event.clientX,event.clientY] : undefined;
    dragging = true;
    clearHover();
  });
  host.addEventListener('pointermove', event => {
    if (pointer && Math.hypot(event.clientX-pointer[0],event.clientY-pointer[1]) > 6) pointer = undefined;
    if (dragging || event.pointerType !== 'mouse' || tunnel?.active) return;
    const point = globe?.pointAt(event.clientX,event.clientY);
    const region = subdivisionAt(point);
    const country = region ? active : countryAt(point);
    orbitLabel.hidden = !country || (!region?.name && !host.hasAttribute('data-country-labels'));
    globe?.outline(country || active);
    globe?.inspect(country && !active ? country.center : undefined);
    if (country) {
      orbitLabel.textContent = region?.name || country.name;
      orbitLabel.style.left = Math.min(innerWidth-165,event.clientX+16) + 'px';
      orbitLabel.style.top = Math.min(innerHeight-35,event.clientY+16) + 'px';
    }
  });
  host.addEventListener('pointerleave', clearHover);
  host.addEventListener('pointercancel', () => { pointer = undefined; dragging = false; });
  host.addEventListener('pointerup', event => {
    dragging = false;
    if (!pointer || !event.isPrimary) return;
    pointer = undefined;
    if (tunnel?.active) { clearHover(); return; }
    if (globe?.pickQuake(event.clientX,event.clientY,event.pointerType==='touch')) { clearHover(); return; }
    const point = globe?.pointAt(event.clientX,event.clientY);
    const region = subdivisionAt(point);
    if (region) {
      clearHover();
      flyToSubdivision(region,point);
      return;
    }
    const country = countryAt(point);
    if (country) showCountry(country);
  });
  flyButton.addEventListener('click', () => flyToCountryLandmark());
  document.querySelector('#surface-back').addEventListener('click', async () => {
    if(!await zoomOutToOrbit())return;
    if (active) globe?.fly(active.center,2.25,750,pending.signal);
    else globe?.overview();
  });
  const searchForm=document.createElement('form');
  searchForm.id='country-search';
  searchForm.setAttribute('role','search');
  searchForm.innerHTML=`
    <label for="country-query">Find a place</label>
    <input type="search" id="country-query" autocomplete="off" aria-controls="country-results"
      style="display:block;width:100%;padding:9px;margin:5px 0 10px;background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:8px">
    <div id="country-results" class="country-results" style="position:static;margin-bottom:8px;overflow-wrap:anywhere" hidden>
      <p id="country-search-status" role="status"></p><ul id="country-matches"></ul>
    </div>`;
  picker.closest('label').before(searchForm);
  const gps=document.createElement('div');
  gps.innerHTML=`<div style="display:flex;gap:6px;flex-wrap:wrap">
    <button type="button" class="country-fly" style="margin:0;flex:1">◎ My location</button>
    </div><small role="status" style="display:block;margin:6px 0 10px"></small>`;
  searchForm.after(gps);
  const locate=gps.querySelector('button');
  const message=gps.querySelector('small');
  const hint='Center the map or open radar on your current location.';
  message.textContent=hint;
  let locating;
  function cancelLookup(){
    if(!locating)return;
    locate.textContent="◎ My location";
    locating.abort();
    locating=null;
    locate.disabled=false;
    message.textContent=hint;
  }
  const getFix=options=>new Promise((resolve,reject)=>{
    navigator.geolocation.getCurrentPosition(resolve,reject,options);
  });
  async function locateDevice(){
    if(locating)return;
    if(!navigator.geolocation){
      message.textContent='Location unavailable. Use HTTPS and allow location access.';
      return;
    }
    const lookup=locating=new AbortController();
    const previous=pending;
    locate.disabled=true;
    locate.textContent='◎ Locating…';
    message.textContent='Finding your location… Allow access if prompted.';
    let request;
    try{
      let position;
      try{
        // Accept a recent fix without waiting for a GPS cold start.
        position=await getFix({enableHighAccuracy:false,timeout:3500,maximumAge:10000});
      }catch(error){
        if(lookup.signal.aborted || error.code===1)throw error;
        message.textContent='Waiting for GPS… No need to tap again.';
        position=await getFix({enableHighAccuracy:true,timeout:10000,maximumAge:10000});
      }
      if(lookup.signal.aborted || previous!==pending)return;
      const {longitude,latitude,accuracy}=position.coords;
      const point=[longitude,latitude];
      if(active)reset.click();
      pending?.abort();
      request=pending=new AbortController();
      startManualDayPreview();
      clearHover();
      message.textContent='Location accuracy ±'+Math.round(accuracy)+' m';
      const radar=document.querySelector('.radar-dock');
      if(radar && globe){
        if(await globe.fly(point,2.25,500,request.signal)){
          radar.querySelector('[aria-label="Load latest radar frames"]')?.click();
        }
        return;
      }
      const shown=await flyToSurface({center:point},globe,{name:'My location',point,position},request.signal);
      if(!shown && !request.signal.aborted)message.textContent='Location map unavailable. Please retry.';
    }catch(error){
      if(lookup.signal.aborted || request?.signal.aborted)return;
      message.textContent=request?'Unable to open location map.':
        error.code===1?'Allow location in browser site settings and retry.':
        error.code===3?'Location timed out. Please retry.':'Turn on device location and try again.';
    }finally{
      if(locating===lookup){
        locating=null;
        locate.disabled=false;
        locate.textContent='◎ My location';
        if(!request && previous!==pending)message.textContent=hint;
      }
    }
  }
  locate.onclick=locateDevice;
  window.addEventListener('pagehide',cancelLookup);
  // Only explicit navigation supersedes a lookup. Permission prompts can hide the page.
  picker.addEventListener('change',cancelLookup);
  reset.addEventListener('click',event=>{if(event.isTrusted)cancelLookup()});
  const queryInput=searchForm.querySelector('input');
  function visitPlace(place) {
    cancelLookup();
    if(active)reset.click();
    pending?.abort();
    pending=new AbortController();
    queryInput.value=place.name;
    queryInput.blur();
    clearHover();
    startManualDayPreview();
    const name=[place.name,place.region].filter(Boolean).join(' · ');
    flyToSurface({center:place.center},globe,{name,point:place.center},pending.signal);
  }
  searchForm.addEventListener('click',event=>{
    const link=event.target.closest('a');
    if(!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
    event.preventDefault();
    if(link.place)return visitPlace(link.place);
    const id=new URL(link.href).searchParams.get('country');
    const country=countries.find(c=>c.id===id);
    if(country){
      queryInput.value='';
      queryInput.blur();
      showCountry(country);
    }
  });
  import('./country-search.js').catch(()=>{searchForm.hidden=true;});
  const params=new URLSearchParams(location.search);
  const place=params.get('place')?.trim();
  const lon=Number(params.get('lon')),lat=Number(params.get('lat'));
  if(!selected && place && params.get('lon') && params.get('lat') && Math.abs(lon)<=180 && Math.abs(lat)<=90){
    visitPlace({name:place.slice(0,120),region:params.get('region')?.slice(0,160),center:[lon,lat]});
  }
  if (selected) showCountry(selected);
} catch {
  picker.options[0].text = 'Country catalog unavailable';
}
