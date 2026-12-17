import {localityMatch,addressCandidates,mergePlaces} from './locality-match.js';
const form = document.querySelector('#country-search');
const input = document.querySelector('#country-query');
const panel = document.querySelector('#country-results');
const status = document.querySelector('#country-search-status');
const list = document.querySelector('#country-matches');
let catalog;
let searchVersion = 0;

function getCatalog() {
  catalog ??= fetch('./assets/countries.json').then(async response => {
    if (!response.ok) throw new Error('Country catalog unavailable');
    return (await response.json()).map(({id, name, article, region}) => ({id, name, article, region}));
  }).catch(error => {
    catalog = undefined;
    throw error;
  });
  return catalog;
}

function normalize(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

let timer, request, submitted;
const cache = new Map([['muzaffarpur',[
  {name:'Muzaffarpur',region:'Bihar, India',center:[85.39055,26.12259]}
]]]);
async function places(text, signal) {
  const local=localityMatch(text);
  const key = normalize(text);
  if (cache.has(key)) return cache.get(key);
  const q = encodeURIComponent(text);
  async function read(url) {
    const response = await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(4500)])});
    if (!response.ok) throw Error();
    return response.json();
  }
  const [addresses,towns,osm] = await Promise.allSettled([
    addressCandidates(text,signal),
    read('https://geocoding-api.open-meteo.com/v1/search?name='+q+'&count=5&language=en'),
    read('https://photon.komoot.io/api/?q='+q+'&limit=6&lang=en').catch(()=>{
      signal.throwIfAborted();
      return read('https://en.wikipedia.org/w/api.php?action=query&generator=prefixsearch&gpssearch='+q+'&gpslimit=6&prop=coordinates&format=json&origin=*');
    })
  ]);
  if (signal.aborted) return [];
  if (!local && addresses.status==="rejected" && towns.status==='rejected' && osm.status==='rejected') throw Error();
  const found = local ? [local] : [];
  function add(name,parts,lon,lat) {
    if (!name || !Number.isFinite(lon) || !Number.isFinite(lat)) return;
    if (found.some(p=>normalize(p.name)===normalize(name) && Math.hypot(p.center[0]-lon,p.center[1]-lat)<.08)) return;
    const region = [...new Set(parts.filter(v=>v && v!==name))].join(', ');
    found.push({name,region,center:[lon,lat]});
  }
  for (const p of towns.value?.results || []) {
    if (!p.feature_code?.startsWith('PCL')) add(p.name,[p.admin3,p.admin2,p.admin1,p.country],p.longitude,p.latitude);
  }
  for (const {properties:p,geometry:g} of osm.value?.features || []) {
    if (p.type!=='country') add(p.name,[p.city||p.town||p.village||p.district||p.county,p.state,p.country],...g.coordinates);
  }
  for (const page of Object.values(osm.value?.query?.pages || {})) {
    const point=page.coordinates?.[0];
    if(point?.globe==='earth')add(page.title,['Wikipedia'],point.lon,point.lat);
  }
  const merged=mergePlaces(text,found,addresses.value);
  if (merged.length && !addresses.value?.length) {
    if(cache.size>=32)cache.delete(cache.keys().next().value);
    cache.set(key,merged);
  }
  return merged;
}

function addPlaces(rows) {
  for (const place of rows.slice(0,6)) {
    const item=document.createElement('li');
    const link=document.createElement('a');
    const [lon,lat]=place.center;
    link.href='globe.html?'+new URLSearchParams({place:place.name,lon,lat,region:place.region});
    link.place=place;
    const title=document.createElement('strong');
    title.textContent=place.name;
    const detail=document.createElement('span');
    detail.textContent=(place.alternative ? "Similar name · " : "")+place.region || lat.toFixed(3)+'°, '+lon.toFixed(3)+'°';
    link.append(title,detail);
    item.append(link);
    if(normalize(place.name)===normalize(input.value) && list.firstElementChild && !list.querySelector('a')?.place)
      list.prepend(item);
    else list.append(item);
  }
}

function closeResults() {
  clearTimeout(timer);
  request?.abort();
  submitted = undefined;
  searchVersion++;
  panel.hidden = true;
}

async function search() {
  clearTimeout(timer);
  request?.abort();
  submitted = undefined;
  const text=input.value.trim();
  const query = normalize(text);
  const version = ++searchVersion;
  list.replaceChildren();
  panel.hidden = !query;
  if (!query) return;
  status.textContent = 'Finding places…';

  try {
    const countries = await getCatalog().catch(()=>[]);
    if (version !== searchVersion) return;
    const matches = countries.filter(country =>
      [country.name, country.article, country.id].some(value => normalize(value).includes(query))
    ).sort((a, b) => Number(normalize(b.name).startsWith(query)) - Number(normalize(a.name).startsWith(query)) ||
      a.name.localeCompare(b.name)).slice(0, 8);
    status.textContent = matches.length ? 'Choose a country or place.' : 'Enter at least three characters.';
    list.replaceChildren(...matches.map(country => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = 'globe.html?' + new URLSearchParams({country: country.id});
      const name = document.createElement('strong');
      name.textContent = country.name;
      const region = document.createElement('span');
      region.textContent = country.region;
      link.append(name, region);
      item.append(link);
      return item;
    }));
    if (query.length < 3 || matches.some(c=>normalize(c.name)===query || normalize(c.id)===query)) {
      if(submitted===version && !rows[0]?.alternative)list.querySelector('a')?.click();
      return;
    }
    status.textContent='Finding places…';
    timer=setTimeout(async()=>{
      request=new AbortController();
      try {
        const rows=await places(text,request.signal);
        if(version!==searchVersion)return;
        addPlaces(rows);
        status.textContent=list.children.length ? 'Choose a result · Esri / GeoNames / © OpenStreetMap contributors' : 'No places found. Try adding the state or country.';
        if(submitted===version && !rows[0]?.alternative)list.querySelector('a')?.click();
      } catch {
        if(version===searchVersion)status.textContent='Place search unavailable. Please retry.';
      }
    },cache.has(query)?0:350);
  } catch {
    if (version === searchVersion) status.textContent = 'Country search is unavailable. Try again in a moment.';
  }
}

input.labels[0].firstChild.textContent='Find a country or place ';
input.placeholder='Muzaffarpur, Japan, Taj Mahal…';
form.querySelector('button')?.setAttribute('aria-label','Search places');
input.addEventListener('input', search);
input.addEventListener('focus', search);
form.addEventListener('submit', event => {
  event.preventDefault();
  const first = panel.hidden ? null : list.querySelector('a');
  if (first) first.click();
  else if (!panel.hidden && status.textContent==='Finding places…') submitted=searchVersion;
  else search();
});
form.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) {
    event.preventDefault();
    input.focus();
    closeResults();
  } else if (event.key === 'ArrowDown' && event.target === input && !panel.hidden) {
    const first = list.querySelector('a');
    if (first) {
      event.preventDefault();
      first.focus();
    }
  }
});
form.addEventListener('focusout', event => {
  if (event.relatedTarget && !form.contains(event.relatedTarget)) closeResults();
});
document.addEventListener('pointerdown', event => {
  if (!form.contains(event.target)) closeResults();
});

form.addEventListener('click',event=>{if(event.target.closest('a'))closeResults();});
