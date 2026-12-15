import {mountEmpireMap} from './history-empire-map.js';
import {empireReadingURL} from './history-reading.js';
import {formatYear} from './history-boundaries.js';
import {places,polities,routes} from './history-explorer-data.js';
import {isPlaceBlocked} from './site-blocks.js';

const visiblePlaces = places.filter(([name]) => !isPlaceBlocked(name));
const visibleRoutes = routes.filter(([name]) => !isPlaceBlocked(name));
const visiblePolities = polities.filter(polity => !isPlaceBlocked(polity.name));

const get = id => document.getElementById('history-' + id);

function node(tag,content) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  return element;
}

function link([title,url]) {
  const element = node('a',title);
  element.href = url;
  return element;
}

export function addRelief(L,map) {
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}',{
    attribution:'Modern relief © Esri',
    maxNativeZoom:13,
  }).addTo(map);
}

function mountNetwork(L,map) {
  const picker = get('network-select');
  const toggle = get('network-layer');
  const detail = get('network-detail');
  const layer = L.layerGroup();
  const entries = [...visiblePlaces,...visibleRoutes];
  const shapes = entries.map(([name,position],index) => {
    const shape = index < visiblePlaces.length
      ? L.circleMarker(position,{radius:6,color:'#153038',weight:1.5,fillColor:'#83ead7',fillOpacity:1})
      : L.polyline(position,{color:'#82ecdd',weight:4,dashArray:'7 6'});
    picker.add(new Option(name,String(index)));
    return shape.bindTooltip(node('span',name)).on('click',() => show(index,false)).addTo(layer);
  });

  function show(index,center) {
    const [name,position,summary,source] = entries[index];
    picker.value = String(index);
    detail.replaceChildren(node('h3',name),node('p',summary),link(source));
    detail.hidden = false;
    if (!center) return;
    toggle.checked = true;
    layer.addTo(map);
    if (index < visiblePlaces.length) map.setView(position,5);
    else map.fitBounds(shapes[index].getBounds(),{padding:[22,22],maxZoom:5});
  }

  toggle.addEventListener('change',() => {
    if (toggle.checked) layer.addTo(map);
    else layer.remove();
  });
  picker.addEventListener('change',() => {
    if (picker.value) show(Number(picker.value),true);
    else detail.hidden = true;
  });
}

function mountStories(map,selectBoundaryYear) {
  const picker = get('story-select');
  const chapters = get('story-chapters');
  const detail = get('story-detail');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');

  function renderChapter(polity,active,updateMap) {
    const [year,title,center,zoom,summary] = polity.chapters[active];
    const date = node('p',formatYear(year));
    date.className = 'history-note';
    detail.replaceChildren(date,node('h3',title),node('p',summary),link(polity.source));
    for (const [index,button] of Array.from(chapters.children).entries()) {
      button.setAttribute('aria-pressed',String(index === active));
    }
    if (updateMap) {
      selectBoundaryYear(year);
      map?.setView(center,zoom,{animate:!motion.matches});
    }
  }

  function chooseStory(updateMap) {
    const polity = visiblePolities[Number(picker.value)];
    chapters.replaceChildren(...polity.chapters.map(([year,title],index) => {
      const button = node('button',formatYear(year) + ' · ' + title);
      button.type = 'button';
      button.addEventListener('click',() => renderChapter(polity,index,true));
      return button;
    }));
    renderChapter(polity,0,updateMap);
  }

  picker.replaceChildren(...visiblePolities.map(({name},index) => new Option(name,String(index))));
  picker.addEventListener('change',() => chooseStory(true));
  chooseStory(false);
}

function mountEmpireComparison(L,atlasData) {
  const updateMap = mountEmpireMap(L,addRelief,atlasData);
  const catalogStatus = get('empire-catalog-status');
  const selected = [37,1];
  const years = [null,null];
  const editorial = new Map(visiblePolities.map(polity => [polity.id,polity]));
  let catalog = visiblePolities;
  let byId = editorial;
  const normalize = value => value.normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase();
  const pickers = ['first','second'].map((side,index) => {
    const input = get('empire-' + side + '-search');
    const picker = get('empire-' + side);
    const status = get('empire-' + side + '-status');
    const form = get('empire-' + side + '-date');
    const yearField = form.elements.year;
    const eraField = form.elements.era;
    eraField.value = index === 0 ? '-1' : '1';
    form.querySelector('[data-play-empire]').addEventListener('click',() => {
      get('playback').dispatchEvent(new CustomEvent('history:play-empire',{detail:selected[index]}));
    });

    form.addEventListener('submit',event => {
      event.preventDefault();
      years[index] = yearField.value ? Number(yearField.value) * Number(eraField.value) : null;
      render();
    });

    function update() {
      const query = normalize(input.value.trim());
      const matches = catalog.filter(empire => [empire.name,...(empire.aliases || [])]
        .some(name => normalize(name).includes(query)));
      const options = matches.map(empire => new Option(empire.label || empire.name,String(empire.id)));
      if (!matches.some(empire => empire.id === selected[index])) {
        const current = byId.get(selected[index]);
        options.unshift(new Option('Selected · ' + (current.label || current.name),String(current.id)));
      }
      picker.replaceChildren(...options);
      picker.value = String(selected[index]);
      status.textContent = matches.length
        ? matches.length + (matches.length === 1 ? ' empire found' : ' empires found')
        : 'No empires match this search.';
    }

    input.addEventListener('input',update);
    picker.addEventListener('change',() => {
      if (selected[index] !== Number(picker.value)) {
        selected[index] = Number(picker.value);
        years[index] = null;
        yearField.value = '';
        const empire = byId.get(selected[index]);
        eraField.value = empire.start < 0 ? '-1' : '1';
      }
      input.value = '';
      update();
      render();
    });
    input.addEventListener('keydown',event => {
      if (event.key !== 'Enter' || !input.value.trim()) return;
      const matches = Array.from(picker.options).filter(option => !option.text.startsWith('Selected · '));
      if (matches.length === 1) {
        picker.value = matches[0].value;
        picker.dispatchEvent(new Event('change'));
      }
    });
    return update;
  });

  function render() {
    const pair = selected.map(id => byId.get(id));
    updateMap(pair.map((empire,index) => ({empire,year:years[index]})));
    const table = node('table');
    const heading = table.createTHead().insertRow();
    for (const name of ['Fact',...pair.map(polity => polity.label || polity.name)]) {
      const cell = node('th',name);
      cell.scope = 'col';
      heading.append(cell);
    }
    const body = table.createTBody();
    const fields = [
      ['Period','period'],['Capital or seats','capital'],['Administration','government'],
      ['Trade','trade'],['Territory and changes','territory'],['Source','source'],
    ];
    for (const [label,key] of fields) {
      const row = body.insertRow();
      const field = node('th',label);
      field.scope = 'row';
      row.append(field);
      for (const polity of pair) {
        row.insertCell().append(key === 'source' ? link(polity[key]) : polity[key] || 'Not listed in the catalog');
      }
    }
    const sources = body.insertRow();
    const sourcesLabel = node('th','Further reading');
    sourcesLabel.scope = 'row';
    sources.append(sourcesLabel);
    for (const polity of pair) {
      const source = node('a',polity.name + ' sources');
      source.href = empireReadingURL(polity.id);
      sources.insertCell().append(source);
    }
    get('empire-table').replaceChildren(table);
  }

  let loaded = false;
  let loading = false;
  get('empire-comparison').addEventListener('toggle',async event => {
    if (!event.target.open || loaded || loading) return;
    loading = true;
    catalogStatus.textContent = 'Loading the empire catalog…';
    try {
      const response = await fetch('./assets/history-empires.json',{signal:AbortSignal.timeout(9000)});
      if (!response.ok) throw new Error('Empire catalog unavailable');
      const records = await response.json();
      const nameCounts = new Map();
      for (const {name} of records) nameCounts.set(name,(nameCounts.get(name) || 0) + 1);
      catalog = records.map(empire => {
        const period = formatYear(empire.start) + '–' + formatYear(empire.end);
        return {
          period,
          source:['AtlasPI record','https://atlaspi.it/v1/entities/' + empire.id],
          ...empire,...editorial.get(empire.id),
          label:nameCounts.get(empire.name) > 1 ? empire.name + ' · ' + period + ' · record ' + empire.id : empire.name,
        };
      });
      byId = new Map(catalog.map(empire => [empire.id,empire]));
      pickers.forEach(update => update());
      render();
      loaded = true;
      catalogStatus.textContent = catalog.length + ' empires from the History Atlas. Record details vary by empire.';
    } catch {
      catalogStatus.textContent = 'Full catalog unavailable. Close and reopen Compare empires to retry.';
    } finally {
      loading = false;
    }
  });

  get('evidence').replaceChildren(...visiblePolities.map(polity => {
    const card = node('article');
    card.className = 'history-detail';
    const sources = node('ul');
    for (const source of [polity.source,...polity.evidence]) {
      const item = node('li');
      item.append(link(source));
      sources.append(item);
    }
    card.append(node('h4',polity.name),sources);
    return card;
  }));
  pickers.forEach(update => update());
  render();
}

function mountYearComparison(L,atlasData) {
  const panel = get('before-after');
  const form = get('compare-years');
  const status = get('year-comparison-status');
  const selected = get('compare-selection');
  const sides = ['before','after'];
  const colors = {shared:'#80cfff',gone:'#ff94b0',new:'#7ae2a6',unknown:'#d9c6ff'};
  let maps;
  let layers;
  let controller;
  let pairedPaths = [];

  function setupMaps() {
    maps = sides.map(side => {
      const map = L.map(get(side + '-map'),{minZoom:2,maxZoom:9,scrollWheelZoom:false}).setView([25,77],4);
      addRelief(L,map);
      return map;
    });
    layers = maps.map(map => L.layerGroup().addTo(map));
    let syncing = false;
    for (const [index,map] of maps.entries()) {
      map.on('moveend',() => {
        const other = maps[1-index];
        if (syncing || (other.getZoom() === map.getZoom() && other.getCenter().equals(map.getCenter()))) return;
        syncing = true;
        other.setView(map.getCenter(),map.getZoom(),{animate:false});
        syncing = false;
      });
    }
  }

  function inspect(feature) {
    for (const paths of pairedPaths) {
      for (const [id,path] of paths) {
        path.setStyle({weight:id === feature.id ? 3 : 1.1,fillOpacity:id === feature.id ? .58 : .3});
        if (id === feature.id) path.bringToFront();
      }
    }
    const appearances = pairedPaths.map(paths => paths.has(feature.id));
    selected.textContent = atlasData.name(feature) + ' · ' + (appearances.every(Boolean)
      ? 'Mapped in both snapshots.' : 'Mapped only in the ' + (appearances[0] ? 'earlier' : 'later') + ' snapshot of the available data.');
  }

  async function load(years) {
    controller?.abort();
    const request = new AbortController();
    controller = request;
    layers.forEach(layer => layer.clearLayers());
    pairedPaths = [new Map(),new Map()];
    selected.textContent = '';
    sides.forEach((side,index) => { get(side + '-title').textContent = formatYear(years[index]); });
    if (years.some(year => year < -4500 || year > 2024) || years[0] >= years[1]) {
      status.textContent = 'Choose two years in chronological order from 4500 BCE to 2024 CE.';
      return;
    }
    status.textContent = 'Loading both boundary snapshots…';
    const signal = AbortSignal.any([request.signal,AbortSignal.timeout(15000)]);
    const results = await Promise.allSettled(years.map(year => atlasData.loadYear(year,signal)));
    if (request.signal.aborted) return;
    const collections = results.map(result => result.value?.features);
    const ids = collections.map(features => features && new Set(features.map(feature => feature.id)));
    const labels = collections.map((features,index) => {
      if (!features) return formatYear(years[index]) + ' unavailable';
      const other = ids[1-index];
      for (const feature of features) {
        const color = !other ? colors.unknown : other.has(feature.id) ? colors.shared : index ? colors.new : colors.gone;
        const path = L.geoJSON(feature,{style:{color,weight:1.1,fillOpacity:.3}})
          .bindTooltip(node('span',atlasData.name(feature)),{sticky:true})
          .on('click',() => inspect(feature)).addTo(layers[index]);
        pairedPaths[index].set(feature.id,path);
      }
      return formatYear(years[index]) + ' · ' + features.length + ' mapped polities';
    });
    status.textContent = labels.join(' | ') + (collections.every(Boolean) ? '' : '. Use Compare years to retry.');
  }

  function readYears() {
    const fields = new FormData(form);
    return sides.map(side => Number(fields.get(side)) * Number(fields.get(side + 'Era')));
  }

  panel.addEventListener('toggle',() => {
    if (!panel.open) return;
    if (!maps) {
      setupMaps();
      load(readYears());
    } else maps.forEach(map => map.invalidateSize());
  });
  form.addEventListener('submit',event => {
    event.preventDefault();
    load(readYears());
  });
  for (const button of form.querySelectorAll('[data-history-years]')) {
    button.addEventListener('click',() => {
      button.dataset.historyYears.split(',').map(Number).forEach((year,index) => {
        form.elements[sides[index]].value = Math.abs(year);
        form.elements[sides[index] + 'Era'].value = Math.sign(year);
      });
      maps.forEach(map => map.setView([25,77],4,{animate:false}));
      load(readYears());
    });
  }
}

export function mountHistoryExplorer(L,map,atlasData,selectBoundaryYear) {
  mountStories(map,selectBoundaryYear);
  mountEmpireComparison(L,atlasData);
  if (map) {
    mountNetwork(L,map);
    mountYearComparison(L,atlasData);
  } else {
    get('network').hidden = true;
    get('before-after').hidden = true;
  }
}
