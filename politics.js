import {getPlaceData,findPlaceCountry} from './place-data.js';
import {query} from './city-data.js';

const picker = document.getElementById('politics-country');
const comparePicker = document.getElementById('politics-compare-country');
const comparison = document.getElementById('politics-comparison');
const comparisonRows = comparison.querySelector('table').rows;
const governmentFilter = document.getElementById('politics-government-filter');
const legend = document.getElementById('politics-legend');
const reset = document.getElementById('politics-reset');
const status = document.getElementById('politics-status');
const panel = document.getElementById('politics-facts');
const heading = document.getElementById('politics-country-name');
const government = document.getElementById('politics-government');
const legislature = document.getElementById('politics-legislature');
const elections = document.getElementById('politics-elections');
const leaderCells = ['state','government'].map(role => document.getElementById('politics-' + role + '-leader'));
const electionDates = ['last','next'].map(when => document.getElementById('politics-' + when + '-election'));
const slider = document.getElementById('politics-slider');
const prevCard = document.getElementById('politics-prev-card');
const nextCard = document.getElementById('politics-next-card');
const cardPosition = document.getElementById('politics-card-position');
const stateCard = document.getElementById('politics-india-states');
const statePicker = document.getElementById('politics-india-state');
const stateLeaders = document.getElementById('politics-india-leaders');
const stateElection = document.getElementById('politics-india-election');
const source = document.getElementById('politics-source');
const animated = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const archive = 'https://github.com/factbook/factbook.json/blob/144d6977b2b01ac1cbd220de754c0a005616760b/';
const wikidata = 'https://www.wikidata.org';
const baseStyle = {color:'#a2b3c0',weight:1,fillOpacity:.9,dashArray:null};
const selectedStyle = {color:'#fff3ce',weight:2.5,fillOpacity:1};
const categories = {
  republic:['Republics','#329b98'],
  monarchy:['Monarchies','#d38a48'],
  communist:['Communist party-led states','#b76093'],
  transition:['Military or transitional governments','#a58ad0'],
  other:['Other forms or territories','#799555'],
  missing:['No government data','#596476'],
};
const missing = 'Not listed in the source.';
const world = [[-60,-180],[84,180]];
const visibleCards = () => [...slider.children].filter(card => !card.hidden);

function currentCardIndex() {
  return Math.round(slider.scrollLeft / (slider.clientWidth || 1));
}

function syncCardNavigation() {
  const cards = visibleCards();
  const index = Math.min(currentCardIndex(),cards.length-1);
  const text = (index + 1) + ' / ' + cards.length + ' · ' + cards[index].getAttribute('aria-label');
  if (cardPosition.value !== text) cardPosition.value = text;
  prevCard.disabled = index === 0;
  nextCard.disabled = index === cards.length-1;
}

function goToCard(index) {
  const destination = Math.max(0,Math.min(visibleCards().length-1,index));
  slider.scrollTo({left:slider.clientWidth * destination,behavior:animated ? 'smooth' : 'auto'});
}

slider.addEventListener('scroll',syncCardNavigation,{passive:true});
prevCard.addEventListener('click',() => goToCard(currentCardIndex()-1));
nextCard.addEventListener('click',() => goToCard(currentCardIndex()+1));
slider.addEventListener('keydown',event => {
  if (event.target !== slider || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  goToCard(currentCardIndex() + (event.key === 'ArrowRight' ? 1 : -1));
});

function governmentCategory(id, description) {
  if (!description) return 'missing';
  if (/communist/i.test(description)) return 'communist';
  if (/^formerly\b|military regime|^in transition/i.test(description)) return 'transition';
  if (/\brepublic\b/i.test(description) || ['ARM','MHL','RUS'].includes(id)) return 'republic';
  if (/monarch(?:y|ies)|co-principality/i.test(description)) return 'monarchy';
  return 'other';
}

function countryFeature(country) {
  return {
    type:'Feature', id:country.id,
    properties:{name:country.name},
    geometry:{type:'MultiPolygon',coordinates:country.polygons.map(([,polygon]) => polygon)},
  };
}

function appendSource(cell, title, url) {
  if (!url) return;
  const link = document.createElement('a');
  link.href = url;
  link.textContent = title;
  cell.append(document.createElement('br'),link);
}

function currentOfficeholders(claims, property, today) {
  const dates = (claim,key) => (claim.qualifiers?.[key] || [])
    .map(snak => snak.datavalue?.value?.time?.slice(1,11)).filter(Boolean);
  const candidates = (claims?.[property] || []).filter(claim =>
    claim.rank !== 'deprecated' &&
    dates(claim,'P580').every(date => date <= today) &&
    dates(claim,'P582').every(date => date > today) &&
    claim.mainsnak?.datavalue?.value?.id);
  const preferred = candidates.filter(claim => claim.rank === 'preferred');
  const ranked = preferred.length ? preferred : candidates;
  const latest = ranked.flatMap(claim => dates(claim,'P580')).sort().at(-1);
  const selected = latest && !preferred.length
    ? ranked.filter(claim => dates(claim,'P580').includes(latest))
    : ranked;
  return [...new Set(selected.map(claim => claim.mainsnak.datavalue.value.id))];
}

async function renderLeaders(country, cells, cancellation) {
  const officeProperties = ['P35','P6'];
  const titleProperties = ['P1906','P1313'];
  const signal = AbortSignal.any([cancellation,AbortSignal.timeout(12000)]);
  let entity;
  cells.forEach(cell => { cell.textContent = 'Checking officeholders…'; });
  try {
    const result = await query(wikidata,{
      action:'wbgetentities', sites:'enwiki', titles:country.article.replaceAll('_',' '), redirects:'yes', props:'claims',
    },signal);
    entity = Object.values(result.entities || {}).find(item => item.claims);
    const today = new Date().toISOString().slice(0,10);
    const groups = officeProperties.map(property => currentOfficeholders(entity?.claims,property,today));
    const titles = titleProperties.map(property => currentOfficeholders(entity?.claims,property,today)[0]);
    const ids = [...new Set([...groups.flat(),...titles.filter(Boolean)])];
    const people = ids.length ? await query(wikidata,{
      action:'wbgetentities',ids:ids.join('|'),props:'labels',languages:'en',languagefallback:'1',
    },signal) : {};
    if (cancellation.aborted) return;
    cells.forEach((cell,index) => {
      const names = groups[index].map(id => people.entities?.[id]?.labels?.en?.value).filter(Boolean);
      const title = people.entities?.[titles[index]]?.labels?.en?.value;
      cell.textContent = names.length
        ? (title ? title + ' · ' : '') + names.join(' and ')
        : 'Current officeholder not listed.';
      appendSource(cell,'Wikidata',entity && wikidata + '/wiki/' + entity.id + '#' + officeProperties[index]);
    });
  } catch {
    if (cancellation.aborted) return;
    cells.forEach((cell,index) => {
      cell.textContent = 'Current officeholder could not be verified.';
      if (entity) appendSource(cell,'Wikidata',wikidata + '/wiki/' + entity.id + '#' + officeProperties[index]);
    });
  }
}

function hasFutureDate(text) {
  const year = /\b(20\d{2})\b/.exec(text || '');
  if (!year) return false;
  const end = /^\s*\d{4}\s*$/.test(text) ? Date.UTC(Number(year[1]),11,31) : Date.parse(text);
  if (!Number.isFinite(end)) return Number(year[1]) > new Date().getFullYear();
  const date = /^\s*[a-z]+\s+\d{4}\s*$/i.test(text)
    ? new Date(new Date(end).getFullYear(),new Date(end).getMonth()+1,0).getTime()
    : end;
  return date >= new Date().setHours(0,0,0,0);
}

function recordedElection(record) {
  const archived = record?.archive;
  const ipu = record?.ipu;
  const endDate = value => Date.parse(value?.split(/\s+(?:-|–|to)\s+/i).at(-1));
  return ipu?.date && !(endDate(archived?.date) > endDate(ipu.date)) ? ipu : archived;
}

function renderSeatChart(cell, election, scale, compared) {
  const parties = election?.parties || [];
  if (!parties.length) return;
  const chart = document.createElement('div');
  chart.className = compared ? 'election-bars compared' : 'election-bars';
  if (election.voteNote) {
    const note = document.createElement('small');
    note.textContent = election.voteNote;
    chart.append(note);
  }
  function seatList(rows) {
    const list = document.createElement('ul');
    list.className = 'seat-list';
    for (const [party,seats,votes] of rows) {
      const item = document.createElement('li');
      const caption = document.createElement('div');
      caption.className = 'seat-caption';
      const name = document.createElement('strong');
      name.textContent = party;
      const value = document.createElement('span');
      value.textContent = seats + (seats === 1 ? ' seat' : ' seats') +
        (votes == null ? '' : ' · ' + votes.toLocaleString('en',{maximumFractionDigits:2}) + '% of votes');
      caption.append(name,value);
      const track = document.createElement('span');
      track.className = 'seat-track';
      track.setAttribute('aria-hidden','true');
      const bar = document.createElement('i');
      bar.style.width = seats / scale * 100 + '%';
      track.append(bar);
      item.append(caption,track);
      list.append(item);
    }
    return list;
  }
  chart.append(seatList(parties.slice(0,6)));
  if (parties.length > 6) {
    const more = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Show all ' + parties.length + ' listed results';
    more.append(summary,seatList(parties.slice(6)));
    chart.append(more);
  }
  appendSource(chart,'Party results and vote share',election.voteSource);
  cell.append(chart);
}

function mountStatePolitics(indiaRecords, regionalPolitics, directory) {
  const mapNode = document.getElementById('politics-india-map');
  const mapStatus = document.getElementById('politics-india-map-status');
  const filter = document.getElementById('politics-india-ruling-filter');
  const stateLegend = document.getElementById('politics-india-legend');
  const ruling = document.getElementById('politics-state-ruling');
  const rulingLabel = document.getElementById('politics-regional-ruling-label');
  const filterLabel = document.getElementById('politics-regional-filter-label');
  const chief = document.getElementById('politics-chief-minister');
  const governor = document.getElementById('politics-governor');
  const result = document.getElementById('politics-state-election');
  const leadersTitle = document.getElementById('politics-india-leaders-title');
  const electionTitle = document.getElementById('politics-india-election-title');
  const cardTitle = document.getElementById('politics-regions-title');
  const chiefLabel = document.getElementById('politics-regional-leader-label');
  const governorLabel = document.getElementById('politics-regional-governor-label');
  const electionLabel = document.getElementById('politics-regional-election-label');
  const stateLayers = new Map();
  const indiaGroups = {
    nda:['NDA and affiliated state alliances','#d48640'],
    india:['INDIA and affiliated state alliances','#389d9a'],
    aap:['AAP','#699bed'],
    zpm:['ZPM','#809a54'],
    tvk:['TVK-led','#bc608a'],
  };
  let groups;
  let records;
  let states = {};
  let regionCountry;
  let countryCode;
  let countryRequest;
  let resizeObserver;
  const groupFor = id => states[id]?.ruling?.group || 'unknown';
  const styleForState = id => ({color:'#b2c6d0',weight:1,fillColor:groups[groupFor(id)][1],fillOpacity:.85});
  function renderLegend() {
    filter.replaceChildren(new Option('All states and regions',''));
    stateLegend.replaceChildren();
    for (const [key,[name,color]] of Object.entries(groups)) {
      filter.add(new Option(name,key));
      const item = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'politics-swatch';
      swatch.style.setProperty('--category-color',color);
      swatch.setAttribute('aria-hidden','true');
      item.append(swatch,name);
      stateLegend.append(item);
    }
  }
  let selectedLayer;
  let loaded;
  let map;
  function applyStateFilter() {
    const previous = statePicker.value;
    const visible = Object.entries(states).filter(([id]) => !filter.value || groupFor(id) === filter.value);
    const ids = new Set(visible.map(([id]) => id));
    statePicker.replaceChildren(new Option('Choose a state or region',''),...visible.map(([id,state]) => new Option(state.name,id)));
    statePicker.disabled = !visible.length;
    if (map) {
      for (const [id,layer] of stateLayers) {
        if (ids.has(id)) layer.addTo(map);
        else layer.remove();
      }
      mapStatus.textContent = visible.length ? visible.length + ' regions shown. Select a region to open its details.' :
        'No regions match this filter.';
    }
    selectState(ids.has(previous) ? previous : '',false);
  }
  function selectState(id, navigate = true) {
    const state = states[id];
    statePicker.value = state ? id : '';
    stateLeaders.hidden = stateElection.hidden = !state || stateCard.hidden;
    if (selectedLayer) selectedLayer.setStyle(styleForState(selectedLayer.feature.id));
    selectedLayer = stateLayers.get(id);
    selectedLayer?.setStyle({color:'#fff3ce',weight:2.5,fillOpacity:1}).bringToFront();
    syncCardNavigation();
    if (!state) return;
    leadersTitle.textContent = state.name + ' · Leaders';
    electionTitle.textContent = state.name + (countryCode === 'IN' ? ' · Vidhan Sabha' : ' · Elections');
    ruling.textContent = state.ruling?.label || 'Unknown';
    if (state.ruling) appendSource(ruling,'Government alignment · ' + records.checked,state.ruling.source || records.cmSource);
    chief.textContent = state.cm || 'Unknown';
    governor.textContent = state.governor || 'Unknown';
    if (state.cm) appendSource(chief,'Officeholder source · ' + records.checked,state.leaderSource || records.cmSource);
    if (state.governor) appendSource(governor,'Governor directory · ' + records.checked,records.governorSource);
    const election = state.election;
    result.textContent = election?.parties?.length
      ? election.year + ' general election · ' + election.parties.reduce((sum,[,seats]) => sum + seats,0) + ' seats reported'
      : 'Unknown';
    appendSource(result,'Election results source',election?.source);
    const scale = Math.max(1,...(election?.parties || []).map(([,seats]) => seats));
    renderSeatChart(result,election,scale,false);
    if (navigate) {
      goToCard(visibleCards().indexOf(stateLeaders));
      slider.focus({preventScroll:true});
    }
  }
  statePicker.addEventListener('change',() => selectState(statePicker.value));
  filter.addEventListener('change',applyStateFilter);

  async function loadMap() {
    const L = window.L;
    const request = countryRequest;
    mapStatus.textContent = 'Loading regional boundaries…';
    try {
      const boundaries = await getPlaceData('state-boundaries/' + countryCode + '.json',request.signal);
      if (request.signal.aborted) return;
      if (countryCode !== 'IN') {
        states = Object.fromEntries(boundaries.map(([id,name]) => [id,{name,...records.states?.[id]}]));
      }
      const idsByName = new Map(Object.entries(states).map(([id,{name}]) => [name,id]));
      const features = boundaries.flatMap(([boundaryId,name,,polygons]) => {
        const id = countryCode === 'IN' ? idsByName.get(name) : boundaryId;
        return id && polygons.length ? [{type:'Feature',id,properties:{name},geometry:{type:'MultiPolygon',coordinates:polygons}}] : [];
      });
      applyStateFilter();
      if (!L || !features.length) {
        mapStatus.textContent = 'Regional map unavailable. Use the region list where available.';
        return;
      }
      mapNode.hidden = false;
      map = L.map(mapNode,{scrollWheelZoom:false,zoomSnap:.25,maxZoom:8});
      const outline = L.geoJSON(countryFeature(regionCountry),{
        interactive:false,style:{color:'#72929e',weight:1,fillColor:'#273d58',fillOpacity:.75},
      }).addTo(map);
      L.geoJSON(features,{
        style:feature => styleForState(feature.id),
        onEachFeature(feature,layer) {
          stateLayers.set(feature.id,layer);
          const label = document.createElement('span');
          label.textContent = feature.properties.name + ' · ' + (states[feature.id].ruling?.label || 'Unknown');
          layer.bindTooltip(label,{sticky:true});
          layer.on('click',() => selectState(feature.id));
          layer.on('add',() => {
            const path = layer.getElement();
            path.setAttribute('role','button');
            path.setAttribute('aria-label',feature.properties.name);
            path.setAttribute('tabindex','0');
            path.onkeydown = event => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              selectState(feature.id);
            };
          });
        },
      }).addTo(map);
      const bounds = outline.getBounds();
      const fit = () => {
        if (request.signal.aborted || !mapNode.clientWidth || !bounds.isValid()) return;
        map.invalidateSize({pan:false});
        map.fitBounds(bounds,{padding:[12,12],animate:false});
      };
      resizeObserver = new ResizeObserver(fit);
      resizeObserver.observe(mapNode);
      fit();
      map.attributionControl.setPrefix(false).addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a>');
      applyStateFilter();
    } catch {
      if (request.signal.aborted) return;
      mapNode.hidden = true;
      mapStatus.textContent = 'Regional boundaries unavailable for this country.';
    }
  }
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !loaded) {
      loaded = true;
      loadMap();
    }
  },{root:slider,threshold:.45});
  return country => {
    if (regionCountry?.id === country?.id) return;
    regionCountry = country;
    countryRequest?.abort();
    resizeObserver?.disconnect();
    map?.remove();
    map = undefined;
    mapNode.hidden = true;
    stateLayers.clear();
    selectedLayer = undefined;
    statePicker.value = '';
    loaded = false;
    observer.unobserve(stateCard);
    countryCode = country && findPlaceCountry(directory,country.id)?.[0];
    stateCard.hidden = !countryCode;
    stateLeaders.hidden = stateElection.hidden = true;
    if (!countryCode) return;
    countryRequest = new AbortController();
    records = (countryCode === 'IN' ? indiaRecords : regionalPolitics[countryCode]) || {};
    states = countryCode === 'IN' ? records.states || {} : {};
    groups = {...(countryCode === 'IN' ? indiaGroups : records.groups),unknown:['Unknown','#596476']};
    const isIndia = countryCode === 'IN';
    cardTitle.textContent = isIndia ? 'Indian states' : country.name + ' · States and regions';
    stateCard.setAttribute('aria-label',isIndia ? 'Indian states' : 'States and regions');
    chiefLabel.textContent = isIndia ? 'Chief minister' : records.leaderTitle || 'Regional leader';
    rulingLabel.textContent = filterLabel.textContent = records.rulingTitle || 'Ruling party or alliance';
    governorLabel.hidden = governor.hidden = !isIndia;
    electionLabel.textContent = isIndia ? 'Latest Vidhan Sabha general election' : 'Latest regional election';
    mapStatus.textContent = 'Regional map loads when this card opens.';
    renderLegend();
    applyStateFilter();
    observer.observe(stateCard);
  };
}

function renderElectionDates(record, path, [last,next], scale, compared) {
  const archived = record?.archive;
  const ipu = record?.ipu;
  const previous = recordedElection(record);
  last.textContent = [previous?.date,previous?.parties?.length ? '' : previous?.result].filter(Boolean).join(' · ') ||
    (previous?.parties?.length ? 'Party results' : 'Election result not listed.');
  const sourceFor = (cell, entry) => {
    if (entry?.url) appendSource(cell,'IPU Parline',entry.url);
    else if (path && entry) appendSource(cell,'World Factbook archive',archive + path);
  };
  sourceFor(last,previous);
  const alignment = previous?.alignment;
  const list = document.createElement('ul');
  list.className = 'politics-alignment';
  for (const [role,bloc] of [
    ['Ruling party or coalition',alignment?.government],
    ['Opposition total',alignment?.oppositionLabel ? null : alignment?.opposition],
    ...(alignment?.oppositionLabel ? [[alignment.oppositionLabel,alignment.opposition]] : []),
    ['Other elected seats',alignment?.other],
  ]) {
    if (role === 'Other elected seats' && !bloc) continue;
    const item = document.createElement('li');
    item.textContent = bloc
      ? role + ' · ' + bloc[0] + ' · ' + bloc[1] + (bloc[1] === 1 ? ' seat' : ' seats')
      : role + ' · Unknown';
    list.append(item);
  }
  last.append(list);
  appendSource(last,'Government and opposition sources',alignment?.source);
  for (const [label,url] of alignment?.additionalSources || []) appendSource(last,label,url);
  renderSeatChart(last,previous,scale,compared);
  const expected = previous === ipu && ipu?.next ? ipu : archived;
  next.textContent = hasFutureDate(expected?.next)
    ? expected.next + ' · Expected'
    : 'No upcoming date verified in the available sources.';
  sourceFor(next,expected);
}

function renderFacts(country, profile, [name,government,legislature,elections,source]) {
  name.textContent = country.name;
  const [form, parliament, methods, path] = profile || [];
  government.textContent = form || missing;
  legislature.textContent = parliament || missing;
  elections.textContent = missing;
  if (methods?.length) {
    const list = document.createElement('ul');
    for (const [chamber,method] of methods) {
      const item = document.createElement('li');
      item.textContent = chamber ? chamber + ' · ' + method : method;
      list.append(item);
    }
    elections.replaceChildren(list);
  }
  if (path) {
    const link = document.createElement('a');
    link.href = archive + path;
    link.textContent = 'World Factbook archive';
    source.replaceChildren(link);
  } else {
    source.textContent = 'No archived political profile is available for this selection.';
  }
}

async function mountPolitics() {
  const [countries, profiles, electionRecords, statePolitics, regionalPolitics, directory] = await Promise.all([
    getPlaceData('countries.json'),
    getPlaceData('politics-profiles.json').catch(() => null),
    getPlaceData('politics-elections.json').catch(() => ({})),
    getPlaceData('india-state-politics.json').catch(() => null),
    getPlaceData('regional-politics.json').catch(() => ({})),
    getPlaceData('place-catalog.json').catch(() => []),
  ]);
  const setRegionalCountry = mountStatePolitics(statePolitics,regionalPolitics,directory);
  countries.sort((a,b) => a.name.localeCompare(b.name));
  const countryById = new Map(countries.map(country => [country.id,country]));
  const categoryById = new Map(countries.map(({id}) => [id,governmentCategory(id,profiles?.[id]?.[0])]));
  const styleFor = id => ({...baseStyle,fillColor:categories[categoryById.get(id)][1]});
  for (const [key,[label,color]] of Object.entries(categories)) {
    governmentFilter.append(new Option(label,key));
    const item = document.createElement('li');
    const swatch = document.createElement('span');
    swatch.className = 'politics-swatch';
    swatch.style.setProperty('--category-color',color);
    swatch.setAttribute('aria-hidden','true');
    item.append(swatch,label);
    legend.append(item);
  }
  governmentFilter.disabled = !profiles;
  picker.disabled = false;

  let map;
  let active;
  let compared;
  let comparisonRequest;
  const layers = new Map();
  function select(id) {
    comparisonRequest?.abort();
    if (active) active.setStyle(styleFor(active.feature.id));
    if (compared) compared.setStyle(styleFor(compared.feature.id));
    active = layers.get(id);
    const country = countryById.get(id);
    picker.value = country ? id : '';
    if (!country || comparePicker.value === id) comparePicker.value = '';
    for (const option of comparePicker.options) option.disabled = Boolean(country && option.value === id);
    comparePicker.disabled = !country;
    const second = countryById.get(comparePicker.value);
    compared = layers.get(comparePicker.value);
    comparison.hidden = !second;
    panel.hidden = !country || Boolean(second);
    setRegionalCountry(second ? undefined : country);
    if (!panel.hidden) {
      slider.scrollLeft = 0;
      syncCardNavigation();
    }
    comparison.parentElement.classList.toggle('politics-comparing',Boolean(second));
    map?.invalidateSize({pan:false});
    if (!country) {
      if (map) map.fitBounds(world,{animate:animated});
      return;
    }
    comparisonRequest = new AbortController();
    if (second) {
      const pair = [country,second];
      const scale = Math.max(1,...pair.flatMap(entry =>
        (recordedElection(electionRecords[entry.id])?.parties || []).map(([,seats]) => seats)));
      pair.forEach((entry, index) => {
        const fields = Array.from(comparisonRows,row => row.cells[index+1]);
        renderFacts(entry,profiles?.[entry.id],fields);
        renderLeaders(entry,fields.slice(5,7),comparisonRequest.signal);
        renderElectionDates(electionRecords[entry.id],profiles?.[entry.id]?.[3],fields.slice(7,9),scale,Boolean(index));
      });
    } else {
      renderFacts(country,profiles?.[id],[heading,government,legislature,elections,source]);
      renderLeaders(country,leaderCells,comparisonRequest.signal);
      const scale = Math.max(1,...(recordedElection(electionRecords[id])?.parties || []).map(([,seats]) => seats));
      renderElectionDates(electionRecords[id],profiles?.[id]?.[3],electionDates,scale,false);
    }
    if (!active) return;
    active.setStyle({...styleFor(id),...selectedStyle}).bringToFront();
    let bounds = active.getBounds();
    if (compared) {
      compared.setStyle({...styleFor(second.id),...selectedStyle,color:'#63c7fc',dashArray:'5 4'}).bringToFront();
      if (bounds.isValid()) bounds = L.latLngBounds(bounds.getSouthWest(),bounds.getNorthEast()).extend(compared.getBounds());
      else bounds = compared.getBounds();
    }
    if (bounds.isValid() && bounds.getEast()-bounds.getWest() < 175) {
      map.fitBounds(bounds,{maxZoom:7,padding:[22,22],animate:animated});
    } else if (second) {
      map.fitBounds(world,{animate:animated});
    } else {
      map.setView([country.center[1],country.center[0]],2,{animate:animated});
    }
  }

  const L = window.L;
  if (L) {
    map = L.map('politics-map',{scrollWheelZoom:false,minZoom:0,maxZoom:8,zoomSnap:.25}).fitBounds(world);
    L.geoJSON(countries.map(countryFeature),{
      style:feature => styleFor(feature.id),
      onEachFeature(feature,layer) {
        layers.set(feature.id,layer);
        const label = document.createElement('span');
        label.textContent = feature.properties.name;
        layer.bindTooltip(label,{sticky:true});
        layer.on({
          click:() => select(feature.id),
          mouseover:() => { if (layer !== active && layer !== compared) layer.setStyle({fillOpacity:1}); },
          mouseout:() => { if (layer !== active && layer !== compared) layer.setStyle(styleFor(feature.id)); },
        });
      },
    }).addTo(map);
    map.attributionControl.setPrefix(false).addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a>');
  } else {
    document.getElementById('politics-map').hidden = true;
  }
  function applyFilter() {
    const category = governmentFilter.value;
    const previous = picker.value;
    const previousComparison = comparePicker.value;
    const visible = countries.filter(({id}) => !category || categoryById.get(id) === category);
    const visibleIds = new Set(visible.map(({id}) => id));
    for (const [id,layer] of layers) {
      if (visibleIds.has(id)) layer.addTo(map);
      else layer.remove();
    }
    picker.replaceChildren(new Option('Choose a country or territory',''),
      ...visible.map(({id,name}) => new Option(name,id)));
    comparePicker.replaceChildren(new Option('Choose a second country',''),
      ...visible.map(({id,name}) => new Option(name,id)));
    if (visibleIds.has(previousComparison)) comparePicker.value = previousComparison;
    select(visibleIds.has(previous) ? previous : '');
    status.textContent = !profiles ? 'The political profiles could not load. Refresh the page to try again.' :
      visible.length + ' countries and territories shown. ' +
      (map ? 'Click the map or choose from the list.' : 'Choose from the list.');
  }
  applyFilter();
  reset.disabled = false;
  governmentFilter.addEventListener('change',applyFilter);
  picker.addEventListener('change',() => select(picker.value));
  comparePicker.addEventListener('change',() => select(picker.value));
  reset.addEventListener('click',() => {
    governmentFilter.value = '';
    picker.value = '';
    applyFilter();
  });
  const requested = new URLSearchParams(location.search).get('country');
  if (countryById.has(requested)) select(requested);
}

mountPolitics().catch(() => {
  status.textContent = 'The country atlas could not load. Refresh the page to try again.';
});
