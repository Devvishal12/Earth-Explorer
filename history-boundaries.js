import {polities} from './history-explorer-data.js';
import {mountBoundaryPlayback} from './history-playback.js';

import {showEmpireReading} from './history-reading.js';

const atlas = 'https://atlaspi.it';
const types = new Set([
  'empire','kingdom','sultanate','dynasty','khanate','caliphate','republic','city-state',
  'confederation','state','duchy','principality','shogunate','federation',
]);
const colors = ['#ffbc69','#82d8ff','#fc9ba8','#baacff','#91e2aa','#f2d181'];
const latinName = value => typeof value === 'string' && value.trim() &&
  /^\p{Script=Latin}+$/u.test(value.replace(/[^\p{Letter}]/gu,''));

function englishName(feature,names) {
  const original = feature.properties.name_original;
  return names[feature.id] || (latinName(original) ? original : 'Polity #' + feature.id);
}
export const formatYear = year => year < 0 ? -year + ' BCE' : year + ' CE';

function element(tag,value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function sourceLink(title,url) {
  const link = element('a',title);
  link.href = url;
  return link;
}

async function readJSON(url,signal) {
  const response = await fetch(url,{signal});
  if (!response.ok) throw new Error('Historical source unavailable');
  return response.json();
}

function isPolity(feature) {
  return Number.isInteger(feature.id) && ['Polygon','MultiPolygon'].includes(feature.geometry?.type)
    && types.has(feature.properties?.entity_type);
}

export function createHistoryData() {
  const cache = new Map();
  let mauryaExtents;
  let names = {};
  const namesReady = readJSON('./assets/history-polity-names.json',AbortSignal.timeout(8000))
    .then(data => { names = data; }).catch(() => {});

  async function loadYear(year,signal) {
    if (cache.has(year)) return cache.get(year);
    const url = year === -250 ? './assets/history-250-bce.geojson' : atlas + '/v1/export/geojson?year=' + year;
    const [collection] = await Promise.all([readJSON(url,signal),namesReady]);
    if (!Array.isArray(collection.features)) throw new Error('Invalid boundary data');
    if (year === -300 || year === -200) {
      mauryaExtents ??= readJSON('./assets/history-maurya-extents.json',AbortSignal.timeout(8000))
        .catch(() => { mauryaExtents = undefined; return {}; });
      const geometry = (await mauryaExtents)[year];
      const maurya = collection.features.find(feature => feature.id === 37);
      if (geometry && maurya) {
        maurya.properties.catalogGeometry = maurya.geometry;
        maurya.geometry = geometry;
        maurya.properties.extentYear = year;
      }
    }
    collection.features = collection.features.filter(isPolity);
    cache.set(year,collection);
    if (cache.size > 24) cache.delete(cache.keys().next().value);
    return collection;
  }

  return {loadYear, name: feature => englishName(feature,names), hasName: id => Boolean(names[id])};
}

export function mountHistoricalBoundaries(L,map,atlasData,markerLayer) {
  const form = document.getElementById('history-boundary-form');
  const yearField = document.getElementById('history-boundary-year');
  const eraField = document.getElementById('history-boundary-era');
  const status = document.getElementById('history-boundary-status');
  const picker = document.getElementById('history-boundary-picker');
  const select = document.getElementById('history-boundary-select');
  const detail = document.getElementById('history-polity');
  if (!map) {
    form.hidden = true;
    document.getElementById('history-playback').hidden = true;
    return () => {};
  }

  map.createPane('history-territories').style.zIndex = '390';
  const layer = L.layerGroup().addTo(map);
  const references = L.layerGroup();
  const referenceToggle = document.getElementById('history-reference-outlines');
  referenceToggle.querySelector('input').addEventListener('change',event => {
    if (event.target.checked) references.addTo(map);
    else references.remove();
  });
  const {loadYear,name} = atlasData;
  const paths = new Map();
  let requested;
  let chosenPath;
  let mapRequest;
  let profileRequest;
  let pending;

  function resetProfile() {
    profileRequest?.abort();
    profileRequest = undefined;
    chosenPath = undefined;
    detail.hidden = true;
    picker.hidden = true;
    paths.clear();
  }

  async function inspect(feature,path,zoom) {
    profileRequest?.abort();
    const request = new AbortController();
    profileRequest = request;
    if (chosenPath) chosenPath.setStyle({weight:1.2,fillOpacity:.28});
    chosenPath = path;
    path.setStyle({weight:2.5,fillOpacity:.52}).bringToFront();
    select.value = String(feature.id);
    const bounds = path.getBounds();
    if (zoom && bounds.isValid() && bounds.getEast()-bounds.getWest() < 170) {
      map.fitBounds(bounds,{padding:[35,35],maxZoom:6,animate:false});
    }

    const data = feature.properties;
    playback.chooseEmpire(feature.id);
    const initialName = name(feature);
    const heading = element('h3',initialName);
    const dates = element('p',[
      data.entity_type.replaceAll('_',' '), formatYear(data.year_start) + '–' + formatYear(data.year_end),
    ].join(' · '));
    const notes = element('p','This outline is an approximation. It may represent an extent from within the polity’s active period.');
    const citation = element('ul','');
    const mapSource = element('li','Boundary data · ');
    mapSource.append(sourceLink('AtlasPI record',atlas + '/v1/entities/' + feature.id));
    citation.append(mapSource);
    if (feature.properties.extentYear) {
      const reference = element('li','Dated geometry · ');
      const age = Math.abs(feature.properties.extentYear);
      reference.append(sourceLink('Historical Basemaps, ' + age + ' BCE',
        'https://github.com/aourednik/historical-basemaps/blob/master/geojson/world_bc' + age + '.geojson'));
      citation.append(reference);
      notes.textContent = 'Approximate reconstruction dated to ' + formatYear(feature.properties.extentYear) + '.';
    }
    const curated = polities.find(polity => polity.id === feature.id);
    if (curated) {
      for (const [label,url] of [curated.source,...curated.evidence]) {
        const entry = element('li','');
        entry.append(sourceLink(label,url));
        citation.append(entry);
      }
    }
    const description = element('p',feature.id === 37
      ? 'Around 250 BCE, Ashoka ruled the Mauryan Empire from Pataliputra. His edicts and monuments, including Sanchi, help historians reconstruct its reach.'
      : curated?.territory || 'Loading capital and bibliography…');
    const reading = element('section','');
    detail.replaceChildren(heading,dates,description,notes,element('h4','Boundary sources'),citation,reading);
    showEmpireReading(reading,feature.id,initialName);
    detail.hidden = false;

    try {
      const info = await readJSON(atlas + '/v1/entities/' + feature.id,
        AbortSignal.any([request.signal,AbortSignal.timeout(9000)]));
      if (request.signal.aborted) return;
      const english = info.name_variants?.find(variant => variant.lang === 'en')?.name;
      if (!atlasData.hasName(feature.id) && latinName(english)) heading.textContent = english;
      if (!curated) {
        description.textContent = info.capital?.name ? 'Recorded capital · ' + info.capital.name : 'Capital unavailable in this record.';
      }
      if (!data.extentYear && Number.isInteger(info.boundary_reference_year) && info.boundary_reference_year !== 0) {
        notes.textContent = 'Approximate extent. Boundary reference year · ' + formatYear(info.boundary_reference_year) + '.';
      }
      const seen = new Set();
      for (const source of (info.sources || []).slice(0,8)) {
        if (!source.citation || seen.has(source.citation)) continue;
        seen.add(source.citation);
        const item = element('li',source.citation);
        if (/^https?:\/\//i.test(source.url || '')) item.replaceChildren(sourceLink(source.citation,source.url));
        citation.append(item);
      }
    } catch {
      if (!request.signal.aborted && !curated) description.textContent = 'Additional details are temporarily unavailable.';
    }
  }

  function draw(collection,year) {
    const {features} = collection;
    const options = [new Option('Choose a polity','')];
    for (const feature of features) {
      const label = name(feature);
      if (feature.properties.catalogGeometry) {
        L.geoJSON(feature.properties.catalogGeometry,{
          pane:'history-territories',
          style:{color:'#ffec9f',weight:2,dashArray:'6 5',fill:false},
          interactive:false,
        }).addTo(references);
      }
      const shape = L.geoJSON(feature,{
        pane:'history-territories',
        style:{color:colors[feature.id % colors.length],weight:1.2,fillOpacity:.28},
      }).bindTooltip(element('span',label),{sticky:true})
        .on('click',() => inspect(feature,shape,false)).addTo(layer);
      paths.set(String(feature.id),{feature,shape});
      options.push(new Option(label,String(feature.id)));
    }
    select.replaceChildren(options[0],...options.slice(1).sort((a,b) => a.text.localeCompare(b.text)));
    picker.hidden = !features.length;
    referenceToggle.hidden = !references.getLayers().length;
    status.textContent = features.length
      ? formatYear(year) + ' · ' + features.length + ' mapped polities'
      : 'No mapped historical boundaries for ' + formatYear(year) + '.';
  }


  function showYear(year) {
    yearField.value = String(Math.abs(year));
    eraField.value = year < 0 ? 'bce' : 'ce';
    if (requested === year && year >= -4500 && year <= 2024) return pending ?? true;
    requested = year;
    mapRequest?.abort();
    pending = undefined;
    resetProfile();
    layer.clearLayers();
    references.clearLayers();
    referenceToggle.hidden = true;
    if (year < -4500 || year > 2024) {
      status.textContent = 'Boundary catalog covers 4500 BCE to 2024 CE. Event markers are still available.';
      return false;
    }

    status.textContent = 'Loading boundaries for ' + formatYear(year) + '…';
    const request = new AbortController();
    mapRequest = request;
    pending = loadYear(year,AbortSignal.any([request.signal,AbortSignal.timeout(12000)]))
      .then(collection => {
        if (request.signal.aborted) return false;
        draw(collection,year);
        return true;
      }).catch(() => {
        if (request.signal.aborted) return false;
        requested = undefined;
        status.textContent = 'Boundary data unavailable for ' + formatYear(year) + '. Use Show boundaries to retry.';
        return false;
      }).finally(() => {
        if (mapRequest === request) pending = undefined;
      });
    return pending;
  }

  const mapNode = map.getContainer();
  const mapHome = mapNode.parentElement;
  const mapNext = mapNode.nextElementSibling;
  const mapSlot = document.getElementById('history-playback-map-slot');
  const playback = mountBoundaryPlayback(L,map,atlasData,focused => {
    if (focused) {
      mapSlot.hidden = false;
      mapSlot.append(mapNode);
      layer.remove();
      references.remove();
      markerLayer.remove();
    } else {
      mapHome.insertBefore(mapNode,mapNext);
      mapSlot.hidden = true;
      layer.addTo(map);
      markerLayer.addTo(map);
      if (referenceToggle.querySelector('input').checked) references.addTo(map);
    }
    referenceToggle.hidden = focused || !references.getLayers().length;
    document.getElementById('historical-atlas').classList.toggle('history-focused',focused);
    map.invalidateSize({pan:false});
  });
  function selectYear(year) {
    playback.stop();
    return showYear(year);
  }

  form.addEventListener('submit',event => {
    event.preventDefault();
    selectYear(Number(yearField.value) * (eraField.value === 'bce' ? -1 : 1));
  });
  form.querySelectorAll('[data-boundary-year]').forEach(button => {
    button.addEventListener('click',() => {
      const year = Number(button.dataset.boundaryYear);
      selectYear(year);
      if (year === -250) map.setView([25,76],4,{animate:false});
    });
  });
  select.addEventListener('change',() => {
    const match = paths.get(select.value);
    if (match) inspect(match.feature,match.shape,true);
  });
  return selectYear;
}
