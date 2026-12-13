import {formatYear} from './history-boundaries.js';

const colors = ['#39a7fc','#ffad55'];
const radians = Math.PI / 180;
const number = new Intl.NumberFormat('en',{maximumSignificantDigits:3});

function ringArea(ring) {
  let sum = 0;
  for (const [index,[lon,lat]] of ring.entries()) {
    const [nextLon,nextLat] = ring[(index + 1) % ring.length];
    const delta = ((nextLon - lon + 540) % 360) - 180;
    sum += delta * radians * (Math.sin(lat * radians) + Math.sin(nextLat * radians));
  }
  return Math.abs(sum) * 6371.0088 ** 2 / 2;
}

function mappedArea({type,coordinates}) {
  const polygons = type === 'Polygon' ? [coordinates] : coordinates;
  return polygons.reduce((sum,[outline,...holes]) =>
    sum + ringArea(outline) - holes.reduce((total,hole) => total + ringArea(hole),0),0);
}

export function mountEmpireMap(L,addRelief,atlasData) {
  const panel = document.getElementById('history-empire-map-panel');
  if (!L) {
    panel.hidden = true;
    return () => {};
  }
  const details = document.getElementById('history-empire-comparison');
  const legend = document.getElementById('history-empire-map-legend');
  const retry = document.getElementById('history-empire-map-retry');
  const cache = new Map();
  let pair;
  let map;
  let layer;
  let active;
  let displayed;

  async function boundary(id,signal) {
    if (cache.has(id)) return cache.get(id);
    const response = await fetch('https://atlaspi.it/v1/entities/' + id,{signal});
    if (!response.ok) throw new Error('AtlasPI unavailable');
    const record = await response.json();
    cache.set(id,record);
    return record;
  }

  function show() {
    if (!pair || !details.open) return;
    if (!map) {
      map = L.map(document.getElementById('history-empire-map'),{
        minZoom:0,maxZoom:9,scrollWheelZoom:false,
      }).setView([24,22],2);
      addRelief(L,map);
      layer = L.featureGroup().addTo(map);
    }
    map.invalidateSize();
    const key = pair.map(({empire,year}) => empire.id + ':' + (year ?? '')).join(',');
    if (displayed === key) return;
    displayed = key;

    active?.abort();
    const request = new AbortController();
    active = request;
    const signal = AbortSignal.any([request.signal,AbortSignal.timeout(12000)]);
    layer.clearLayers();
    retry.hidden = true;

    const entries = pair.map(({empire,year},index) => {
      const entry = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'history-empire-swatch';
      swatch.style.borderColor = colors[index];
      if (index) swatch.style.borderStyle = 'dashed';
      swatch.setAttribute('aria-hidden','true');
      const name = document.createElement('strong');
      name.textContent = (empire.label || empire.name) + (year ? ' · ' + formatYear(year) : '');
      const note = document.createElement('span');
      note.textContent = 'Loading boundary…';
      entry.append(swatch,name,note);
      return [entry,note];
    });
    legend.replaceChildren(...entries.map(([entry]) => entry));

    const snapshots = new Map();
    const records = new Map();
    pair.forEach(async ({empire,year},index) => {
      const [,note] = entries[index];
      if (year && (year < -4500 || year > 2024)) {
        note.textContent = 'The atlas covers 4500 BCE to 2024 CE.';
        return;
      }
      if (year && (year < empire.start || year > empire.end)) {
        note.textContent = 'Outside the empire’s recorded period (' +
          formatYear(empire.start) + '–' + formatYear(empire.end) + ').';
        return;
      }
      try {
        if (!records.has(empire.id)) records.set(empire.id,boundary(empire.id,signal));
        if (year && !snapshots.has(year)) snapshots.set(year,atlasData.loadYear(year,signal));
        const [record,snapshot] = await Promise.all([records.get(empire.id),snapshots.get(year)]);
        if (request.signal.aborted) return;
        const feature = snapshot?.features.find(item => item.id === empire.id);
        if (year && !feature) {
          note.textContent = 'No mapped boundary for this empire in this year.';
          return;
        }
        const geometry = feature?.geometry ?? record.boundary_geojson;
        const dated = feature?.properties.extentYear;
        if (!['Polygon','MultiPolygon'].includes(geometry?.type) ||
          (!dated && record.boundary_source === 'approximate_circle')) {
          note.textContent = 'Historical outline unavailable in AtlasPI.';
          return;
        }
        const label = document.createElement('span');
        label.textContent = entries[index][0].querySelector('strong').textContent;
        L.geoJSON(geometry,{style:{
          color:colors[index],fillColor:colors[index],weight:3,fillOpacity:.22,
          dashArray:index ? '8 5' : undefined,
        }}).bindTooltip(label,{sticky:true}).addTo(layer);
        const bounds = layer.getBounds();
        if (bounds.isValid()) map.fitBounds(bounds,{padding:[18,18],maxZoom:6,animate:false});
        const reference = dated || record.boundary_reference_year || record.boundary_aourednik_year;
        const dating = reference === year && year
          ? 'Dated reconstruction for ' + formatYear(year)
          : reference ? 'Outline reference year ' + formatYear(reference)
          : year ? 'Catalog outline; no separately dated boundary'
          : 'Reference year unavailable';
        const area = mappedArea(geometry);
        note.textContent = dating + (area > 0 ? ' · approx. ' + number.format(area) + ' km² mapped' : '');
      } catch {
        if (request.signal.aborted) return;
        note.textContent = 'Boundary could not be loaded.';
        retry.hidden = false;
      }
    });
  }

  details.addEventListener('toggle',show);
  retry.addEventListener('click',() => {
    displayed = undefined;
    show();
  });

  return selection => {
    pair = selection;
    show();
  };
}
