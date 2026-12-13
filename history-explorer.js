import {formatYear} from './history-boundaries.js';
import {places,polities,routes} from './history-explorer-data.js';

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
  const entries = [...places,...routes];
  const shapes = entries.map(([name,position],index) => {
    const shape = index < places.length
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
    if (index < places.length) map.setView(position,5);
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
    const polity = polities[Number(picker.value)];
    chapters.replaceChildren(...polity.chapters.map(([year,title],index) => {
      const button = node('button',formatYear(year) + ' · ' + title);
      button.type = 'button';
      button.addEventListener('click',() => renderChapter(polity,index,true));
      return button;
    }));
    renderChapter(polity,0,updateMap);
  }

  picker.replaceChildren(...polities.map(({name},index) => new Option(name,String(index))));
  picker.addEventListener('change',() => chooseStory(true));
  chooseStory(false);
}

function mountEmpireComparison() {
  const first = get('empire-first');
  const second = get('empire-second');
  for (const picker of [first,second]) {
    picker.replaceChildren(...polities.map(({name},index) => new Option(name,String(index))));
    picker.addEventListener('change',render);
  }
  second.value = '1';

  function render() {
    const pair = [polities[first.value],polities[second.value]];
    const table = node('table');
    const heading = table.createTHead().insertRow();
    for (const name of ['Fact',...pair.map(polity => polity.name)]) {
      const cell = node('th',name);
      cell.scope = 'col';
      heading.append(cell);
    }
    const body = table.createTBody();
    const fields = [
      ['Period','period'],['Capital or seats','capital'],['Administration','government'],
      ['Trade','trade'],['Territorial reach','territory'],['Source','source'],
    ];
    for (const [label,key] of fields) {
      const row = body.insertRow();
      const field = node('th',label);
      field.scope = 'row';
      row.append(field);
      for (const polity of pair) {
        row.insertCell().append(key === 'source' ? link(polity[key]) : polity[key]);
      }
    }
    get('empire-table').replaceChildren(table);
  }

  get('evidence').replaceChildren(...polities.map(polity => {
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
  mountEmpireComparison();
  if (map) {
    mountNetwork(L,map);
    mountYearComparison(L,atlasData);
  } else {
    get('network').hidden = true;
    get('before-after').hidden = true;
  }
}
