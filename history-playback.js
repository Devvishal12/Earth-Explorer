import {formatYear} from './history-boundaries.js';
import {mauryaReigns,mauryaSuccessionSource,mughalReigns} from './history-rulers.js';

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
    for (const year of [ruler.reign_start,ruler.reign_end]) {
      if (Number.isInteger(year) && year >= start && year <= end) years.add(year);
    }
  }
  years.delete(0);
  return [...years].sort((a,b) => a-b);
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
  const rulerSource = get('ruler-source');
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
      return;
    }
    rulerName.textContent = ruler.name;
    const year = value => Number.isInteger(value) ? formatYear(value) : 'Unknown';
    reign.textContent = (ruler.approximate ? 'Approx. reign · ' : 'Reign · ') +
      year(ruler.reign_start) + '–' + year(ruler.reign_end);
    rulerSource.href = ruler.source || api + '/rulers/' + ruler.id;
    rulerSource.hidden = false;
  }

  function showHistory(year) {
    const change = history.find(item => item.year <= year);
    get('history').textContent = year < empire.start || year > empire.end
      ? 'Outside this empire’s recorded period.'
      : change ? formatYear(change.year) + ' · ' + change.description
      : 'No dated history entry is available at or before this frame.';
    const active = reigns.findLastIndex(ruler => ruler.reign_start <= year && ruler.reign_end >= year &&
      Number.isInteger(ruler.reign_start) && Number.isInteger(ruler.reign_end));
    get('ruler-title').textContent = 'Ruler at this point';
    rulers.value = active < 0 ? '' : String(active);
    pickRuler();
  }

  async function loadHistory(request,year) {
    const signal = AbortSignal.any([request.signal,AbortSignal.timeout(10000)]);
    try {
      const record = await json(api + '/entities/' + empire.id,signal);
      if (request.signal.aborted) return;
      history = (record.territory_changes || []).filter(item => item.description).sort((a,b) => b.year-a.year);
      showHistory(timeline[current] ?? year);
    } catch {
      if (!request.signal.aborted) get('history').textContent = 'Empire history could not be loaded.';
    }
  }

  async function loadRulers(request) {
    let roster;
    let failed = false;
    if (empire.id !== 37 && empire.id !== 12) {
      try {
        roster = await json(api + '/rulers/by-entity/' + empire.id,
          AbortSignal.any([request.signal,AbortSignal.timeout(9000)]));
      } catch {
        failed = true;
      }
    }
    if (request.signal.aborted) return;
    const indexed = (roster?.rulers || []).filter(ruler => ruler.status !== 'deprecated').map(ruler => ({
      ...ruler,
      name:ruler.name_variants?.find(name => name.lang === 'en' && !name.context?.startsWith('pre-'))?.name ||
        ruler.name_regnal || ruler.name_original,
      approximate:ruler.status !== 'confirmed',
    }));
    reigns = empire.id === 37
      ? mauryaReigns.map(ruler => ({
        ...ruler,approximate:true,source:mauryaSuccessionSource,
      }))
      : empire.id === 12 ? mughalReigns
      : indexed.sort((a,b) => (a.reign_start ?? Infinity) - (b.reign_start ?? Infinity));
    rulers.replaceChildren(new Option('Choose a ruler',''),...reigns.map((ruler,index) => new Option(ruler.name,String(index))));
    rulers.disabled = !reigns.length;
    coverage.textContent = empire.id === 37
      ? 'Traditional succession. Sources differ on later rulers and reign dates.'
      : empire.id === 12 ? 'Mughal succession with reigns shown by year; some claims overlap.'
      : failed ? 'Ruler records could not be loaded.'
      : reigns.length ? reigns.length + ' AtlasPI ruler records. Coverage may be incomplete.'
      : 'AtlasPI has no ruler records for this empire.';
  }

  function frame(index) {
    const year = timeline[index];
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
    status.textContent = 'Loading ' + formatYear(timeline[index]) + '…';
    const feature = await next;
    if (version !== ticket) return;
    current = index;
    const year = timeline[index];
    slider.value = String(index);
    get('year').textContent = formatYear(year);
    slider.setAttribute('aria-valuetext',formatYear(year));
    draw(feature);
    showHistory(year);
    status.textContent = empire.name + ' · ' + formatYear(year) + ' · ' +
      (feature ? 'Frame ' + (index + 1) + ' of ' + timeline.length :
        feature === null ? 'No outline for this year' : 'Boundary data unavailable for this frame');
  }

  async function advance(index,run) {
    await showFrame(index);
    if (!playing || run !== playRun) return;
    if (index >= timeline.length - 1) return pause();
    const year = timeline[index];
    const succession = reigns.some(ruler => ruler.reign_start === year);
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
    rulerName.textContent = 'Loading rulers…';
    reign.textContent = '';
    rulerSource.hidden = true;
    get('cards').hidden = false;
    get('source').href = api + '/entities/' + empire.id;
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
