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

export function mountEmpireMap(L,addRelief) {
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
    const key = pair.map(empire => empire.id).join(',');
    if (displayed === key) return;
    displayed = key;

    active?.abort();
    const request = new AbortController();
    active = request;
    const signal = AbortSignal.any([request.signal,AbortSignal.timeout(12000)]);
    layer.clearLayers();
    retry.hidden = true;

    const entries = pair.map((empire,index) => {
      const entry = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'history-empire-swatch';
      swatch.style.borderColor = colors[index];
      if (index) swatch.style.borderStyle = 'dashed';
      swatch.setAttribute('aria-hidden','true');
      const name = document.createElement('strong');
      name.textContent = empire.label || empire.name;
      const note = document.createElement('span');
      note.textContent = 'Loading boundary…';
      entry.append(swatch,name,note);
      return [entry,note];
    });
    legend.replaceChildren(...entries.map(([entry]) => entry));

    pair.forEach(async (empire,index) => {
      const [,note] = entries[index];
      try {
        const record = await boundary(empire.id,signal);
        if (request.signal.aborted) return;
        const geometry = record.boundary_geojson;
        if (!['Polygon','MultiPolygon'].includes(geometry?.type) || record.boundary_source === 'approximate_circle') {
          note.textContent = 'Historical outline unavailable in AtlasPI.';
          return;
        }
        const label = document.createElement('span');
        label.textContent = empire.label || empire.name;
        L.geoJSON(geometry,{style:{
          color:colors[index],fillColor:colors[index],weight:3,fillOpacity:.22,
          dashArray:index ? '8 5' : undefined,
        }}).bindTooltip(label,{sticky:true}).addTo(layer);
        const bounds = layer.getBounds();
        if (bounds.isValid()) map.fitBounds(bounds,{padding:[18,18],maxZoom:6,animate:false});
        const year = record.boundary_reference_year || record.boundary_aourednik_year;
        const area = mappedArea(geometry);
        note.textContent = (year ? 'Reference year ' + formatYear(year) : 'Reference year unavailable') +
          (area > 0 ? ' · approx. ' + number.format(area) + ' km² mapped' : '');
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
