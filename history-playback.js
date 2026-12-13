import {formatYear} from './history-boundaries.js';
import {empireReadingURL} from './history-reading.js';
import {curatedRulers} from './history-rulers.js';

const api = 'https://atlaspi.it/v1';
const mauryaYears = [-322,-300,-250,-200,-185];
const maurya = {id:37,name:'Maurya Empire',start:-322,end:-185};

function sampleYears(start,end,empire,reigns) {
  const step = Math.max(1,Math.ceil((end - start) / 10));
  const years = new Set([start,end]);
  for (let year = start + step; year < end; year += step) years.add(year);
  for (const year of [empire.start,empire.end,...(empire.id === 37 ? mauryaYears : [])]) {
    if (year >= start && year <= end) years.add(year);
  }
  for (const ruler of reigns) {
    for (const year of [ruler.reign_start,ruler.reign_end,ruler.attestedYear]) {
      if (Number.isInteger(year) && year >= start && year <= end) years.add(year);
    }
  }
  years.delete(0);
  const reignMilestones = new Map();
  for (const [index,ruler] of reigns.entries()) {
    const milestones = new Set([ruler.reign_start ?? ruler.reign_end,ruler.attestedYear]);
    for (const year of milestones) {
      if (!years.has(year)) continue;
      if (!reignMilestones.has(year)) reignMilestones.set(year,[]);
      reignMilestones.get(year).push({year,rulerIndex:index});
    }
  }
  return [...years].sort((a,b) => a-b).flatMap(year => reignMilestones.get(year) || [{year}]);
}

async function json(url,signal) {
  const response = await fetch(url,{signal});
  if (!response.ok) throw new Error('History source unavailable');
  return response.json();
}

export function mountBoundaryPlayback(L,map,atlasData,setFocus) {
  const get = name => document.getElementById('history-playback-' + name);
  const container = document.getElementById('history-playback');
  const slider = get('slider');
  const play = get('play');
  const status = get('status');
  const empirePicker = get('empire');
  const rulers = get('rulers');
  const reign = get('reign');
  const rulerName = get('ruler-name');
  const coverage = get('coverage');
  const rosterSource = get('roster-source');
  const references = get('roster-references');
  const rulerSource = get('ruler-source');
  const attestation = get('ruler-attestation');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const catalog = new Map([[37,maurya]]);
  const layer = L.layerGroup().addTo(map);
  const frames = new Map();
  let empire = maurya;
  let timeline = [];
  let current = 0;
  let ticket = 0;
  let playRun = 0;
  let pendingEmpire;
  let openEmpire;
  let playing = false;
  let timer;
  let seekTimer;
  let session;
  let focused = false;
  let centered = false;
  let outline;
  let history = [];
  let reigns = [];
  const rosterRequests = new Map();

  function applyDefaultYears(item) {
    for (const field of ['start','end']) {
      get(field).value = String(Math.abs(item[field]));
      get(field + '-era').value = String(Math.sign(item[field]));
    }
  }

  function clear() {
    pause();
    ++ticket;
    session?.abort();
    layer.clearLayers();
    outline = undefined;
    frames.clear();
    timeline = [];
    play.disabled = slider.disabled = true;
    get('year').textContent = '';
    get('cards').hidden = true;
    status.textContent = '';
    if (focused) setFocus(false);
    focused = false;
  }

  function pause() {
    ++playRun;
    playing = false;
    clearTimeout(timer);
    clearTimeout(seekTimer);
    play.textContent = 'Play';
  }

  function pickRuler() {
    const value = rulers.value;
    const ruler = value === '' ? undefined : reigns[Number(value)];
    if (!ruler) {
      rulerName.textContent = 'Ruler uncertain';
      reign.textContent = 'No ruler is identified for this year in the available records.';
      rulerSource.hidden = true;
      attestation.hidden = true;
      return;
    }
    rulerName.textContent = ruler.name;
    const year = value => Number.isInteger(value) ? formatYear(value) : 'Unknown';
    const hasDates = Number.isInteger(ruler.reign_start) || Number.isInteger(ruler.reign_end);
    reign.textContent = !hasDates
      ? 'Reign dates · Unknown'
      : (ruler.approximate ? 'Approx. reign · ' : 'Reign · ') +
        year(ruler.reign_start) + '–' + year(ruler.reign_end);
    attestation.hidden = !ruler.attestation;
    if (ruler.attestation) attestation.textContent = ruler.attestation;
    const source = ruler.source || (ruler.id ? api + '/rulers/' + ruler.id : undefined);
    rulerSource.hidden = !source;
    if (source) {
      const publisher = ruler.sourceTitle || (source.startsWith(api) ? 'AtlasPI ruler record'
        : source.startsWith('https://en.wikipedia.org/') ? 'Wikipedia succession table'
        : new URL(source).hostname.replace(/^www\./,''));
      rulerSource.href = source;
      const label = hasDates ? 'Reign dates source: ' : ruler.attestedYear ? 'Attestation source: ' : 'Ruler source: ';
      rulerSource.textContent = label + publisher;
    }
  }

  function updateHistoryText(year) {
    const change = history.find(item => item.year <= year);
    get('history').textContent = year < empire.start || year > empire.end
      ? 'Outside this empire’s recorded period.'
      : change ? formatYear(change.year) + ' · ' + change.description
      : 'No dated history entry is available at or before this frame.';
  }

  function showHistory(year,rulerIndex) {
    updateHistoryText(year);
    const active = rulerIndex ?? reigns.findLastIndex(ruler => ruler.reign_start <= year && ruler.reign_end >= year &&
      Number.isInteger(ruler.reign_start) && Number.isInteger(ruler.reign_end));
    get('ruler-title').textContent = reigns[active]?.attestedYear === year
      ? 'Leader documented at this point' : 'Ruler at this point';
    rulers.value = active < 0 ? '' : String(active);
    pickRuler();
  }

  async function loadHistory(request,year) {
    const signal = AbortSignal.any([request.signal,AbortSignal.timeout(10000)]);
    try {
      const record = await json(api + '/entities/' + empire.id,signal);
      if (request.signal.aborted) return;
      history = (record.territory_changes || []).filter(item => item.description).sort((a,b) => b.year-a.year);
      updateHistoryText(timeline[current]?.year ?? year);
    } catch {
      if (!request.signal.aborted) get('history').textContent = 'Empire history could not be loaded.';
    }
  }

  function rosterData(file) {
    if (!rosterRequests.has(file)) {
      rosterRequests.set(file,json('./assets/' + file,AbortSignal.timeout(8000)).catch(error => {
        rosterRequests.delete(file);
        throw error;
      }));
    }
    return rosterRequests.get(file);
  }

  async function loadRulers(request) {
    const id = empire.id;
    let roster = curatedRulers(id);
    try {
      const researched = (await rosterData('history-researched-rulers.json'))[id];
      if (researched) {
        roster = {
          coverage:researched.coverage,
          source:researched.source,
          references:researched.references,
          reigns:researched.reigns.map(([name,reign_start,reign_end,evidence]) => ({
            name,reign_start,reign_end,
            source:evidence?.url || researched.source,
            sourceTitle:evidence?.label || researched.sourceTitle,
            attestedYear:evidence?.attestedYear,
            attestation:evidence?.attestation,
            approximate:evidence?.approximate ?? researched.approximate,
          })),
        };
      }
      if (!roster) {
        const index = await rosterData('history-atlas-rulers.json');
        const reigns = (index[id] || []).toSorted((a,b) => (a.reign_start ?? Infinity) - (b.reign_start ?? Infinity));
        roster = {
          reigns,
          coverage:reigns.length ? reigns.length + ' AtlasPI ruler records. Coverage may be incomplete.'
            : 'No dated ruler records are available for this empire.',
          source:api + '/rulers/by-entity/' + id,
        };
      }
    } catch {
      roster ??= {reigns:[],coverage:'Ruler records could not be loaded.'};
    }
    if (request.signal.aborted) return;
    reigns = roster.reigns;
    rulers.replaceChildren(new Option('Choose a ruler',''),...reigns.map((ruler,index) => new Option(ruler.name,String(index))));
    rulers.disabled = !reigns.length;
    coverage.textContent = roster.coverage;
    rosterSource.hidden = !roster.source;
    if (roster.source) rosterSource.href = roster.source;
    references.replaceChildren(...(roster.references || []).map(({label,url}) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.textContent = label;
      link.href = url;
      item.append(link);
      return item;
    }));
    references.hidden = !references.children.length;
  }

  function frame(index) {
    const {year} = timeline[index];
    if (year < empire.start || year > empire.end) return Promise.resolve(null);
    if (!frames.has(year)) {
      const request = session;
      const signal = AbortSignal.any([request.signal,AbortSignal.timeout(10000)]);
      const id = empire.id;
      frames.set(year,atlasData.loadYear(year,signal)
        .then(snapshot => snapshot.features.find(feature => feature.id === id) ?? null)
        .catch(() => {
          if (session === request) frames.delete(year);
          return undefined;
        }));
    }
    return frames.get(year);
  }

  function draw(feature) {
    const previous = outline;
    outline = feature ? L.geoJSON(feature,{style:{color:'#ffbc69',weight:2.5,fillOpacity:.35},interactive:false}).addTo(layer) : undefined;
    if (outline && !centered) {
      const bounds = outline.getBounds();
      if (bounds.isValid()) map.fitBounds(bounds,{padding:[30,30],maxZoom:5,animate:false});
      centered = true;
    }
    if (reducedMotion.matches) {
      if (previous) layer.removeLayer(previous);
      return;
    }
    outline?.eachLayer(path => path.getElement()?.animate([{opacity:0},{opacity:1}],{duration:420,easing:'ease-out'}));
    if (previous) {
      previous.eachLayer(path => path.getElement()?.animate([{opacity:1},{opacity:0}],{duration:420,fill:'forwards'}));
      setTimeout(() => layer.removeLayer(previous),420);
    }
  }

  async function showFrame(index) {
    const version = ++ticket;
    const next = frame(index);
    if (index + 1 < timeline.length) frame(index + 1);
    status.textContent = 'Loading ' + formatYear(timeline[index].year) + '…';
    const feature = await next;
    if (version !== ticket) return;
    current = index;
    const {year,rulerIndex} = timeline[index];
    slider.value = String(index);
    get('year').textContent = formatYear(year);
    slider.setAttribute('aria-valuetext',formatYear(year) + (rulerIndex === undefined ? '' : ' · ' + reigns[rulerIndex].name));
    draw(feature);
    showHistory(year,rulerIndex);
    status.textContent = empire.name + ' · ' + formatYear(year) + ' · ' +
      (feature ? 'Frame ' + (index + 1) + ' of ' + timeline.length :
        feature === null ? 'No outline for this year' : 'Boundary data unavailable for this frame');
  }

  async function advance(index,run) {
    await showFrame(index);
    if (!playing || run !== playRun) return;
    if (index >= timeline.length - 1) return pause();
    const succession = timeline[index].rulerIndex !== undefined;
    timer = setTimeout(() => advance(index + 1,run),succession ? 1550 : 720);
  }

  async function load(autoplay = false) {
    clear();
    const start = Number(get('start').value) * Number(get('start-era').value);
    const end = Number(get('end').value) * Number(get('end-era').value);
    if (start < -4500 || end > 2024 || start >= end) {
      status.textContent = 'Choose an earlier start and later end within 4500 BCE–2024 CE.';
      return;
    }
    empire = catalog.get(Number(empirePicker.value)) || maurya;
    current = 0;
    centered = false;
    focused = true;
    setFocus(true);
    history = [];
    reigns = [];
    rulers.replaceChildren(new Option('Loading rulers…',''));
    rulers.disabled = true;
    coverage.textContent = '';
    rosterSource.hidden = true;
    references.hidden = true;
    rulerName.textContent = 'Loading rulers…';
    reign.textContent = '';
    rulerSource.hidden = true;
    attestation.hidden = true;
    get('cards').hidden = false;
    get('source').href = api + '/entities/' + empire.id;
    get('reading').href = empireReadingURL(empire.id);
    get('history').textContent = 'Loading ' + empire.name + ' history…';
    slider.value = '0';
    const request = new AbortController();
    session = request;
    status.textContent = 'Preparing ' + empire.name + ' timeline…';
    loadHistory(request,start);
    await loadRulers(request);
    if (request.signal.aborted) return;
    timeline = sampleYears(start,end,empire,reigns);
    slider.max = String(timeline.length - 1);
    slider.disabled = play.disabled = false;
    if (autoplay) startPlayback(0);
    else showFrame(0);
  }

  function chooseEmpire(id) {
    if (!catalogReady) pendingEmpire = id;
    if (!catalog.has(id) || Number(empirePicker.value) === id) return;
    empirePicker.value = String(id);
    applyDefaultYears(catalog.get(id));
  }

  let catalogReady = false;
  container.addEventListener('toggle',async () => {
    if (!container.open) return clear();
    if (catalogReady) {
      if (!focused) loadFullPeriod(false);
      return;
    }
    try {
      const rows = await json('./assets/history-empires.json',AbortSignal.timeout(8000));
      for (const item of rows) catalog.set(item.id,item);
      const previous = empirePicker.value;
      empirePicker.replaceChildren(...rows.map(item => new Option(item.name,String(item.id))));
      empirePicker.value = previous;
      catalogReady = true;
      if (openEmpire) startFromComparison(openEmpire);
      else {
        if (pendingEmpire) chooseEmpire(pendingEmpire);
        if (container.open && !focused) loadFullPeriod(false);
      }
    } catch {
      if (!focused) status.textContent = 'Full empire catalog unavailable. Reopen the panel to retry.';
    }
  });
  function startFromComparison(id) {
    container.open = true;
    container.scrollIntoView({block:'start',behavior:reducedMotion.matches ? 'instant' : 'smooth'});
    if (!catalog.has(id)) {
      openEmpire = id;
      return;
    }
    openEmpire = undefined;
    empirePicker.value = String(id);
    loadFullPeriod(true);
  }

  container.addEventListener('history:play-empire',event => startFromComparison(event.detail));
  function loadFullPeriod(autoplay) {
    applyDefaultYears(catalog.get(Number(empirePicker.value)));
    load(autoplay);
  }

  empirePicker.addEventListener('change',() => loadFullPeriod(true));
  get('form').addEventListener('submit',event => { event.preventDefault(); load(); });
  get('full-period').addEventListener('click',() => loadFullPeriod(true));
  get('maurya').addEventListener('click',() => {
    empirePicker.value = '37';
    loadFullPeriod(true);
  });
  rulers.addEventListener('change',() => {
    pause();
    ++ticket;
    get('ruler-title').textContent = 'Selected ruler';
    pickRuler();
  });
  slider.addEventListener('input',() => {
    pause();
    ++ticket;
    const index = Number(slider.value);
    seekTimer = setTimeout(() => showFrame(index),100);
  });
  function startPlayback(index) {
    clearTimeout(seekTimer);
    playing = true;
    play.textContent = 'Pause';
    advance(index,++playRun);
  }

  play.addEventListener('click',() => {
    if (playing) return pause();
    const index = Number(slider.value);
    startPlayback(index === timeline.length - 1 ? 0 : index);
  });
  if (location.hash === '#history-playback') container.open = true;
  return {stop:clear,chooseEmpire};
}
