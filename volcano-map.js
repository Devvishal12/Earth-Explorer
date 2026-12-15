import {getPlaceData, normalizePlaceName} from './place-data.js';
import {isPlaceBlocked} from './site-blocks.js';

export function addVolcanoLayer(L, map) {
  const toggle = document.getElementById('geo-volcanoes');
  const control = name => document.getElementById('geo-volcano-' + name);
  const controls = control('controls');
  const status = control('status');
  const search = control('search');
  const pane = map.createPane('volcanoes');
  pane.style.zIndex = '460';
  const renderer = L.canvas({pane:'volcanoes', tolerance:3});
  const markers = L.layerGroup();
  const popup = L.popup({maxWidth:320, className:'geo-plate-popup'});
  const byLabel = new Map();
  let request;

  function showVolcano(volcano) {
    const content = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = volcano.name;
    const location = document.createElement('p');
    location.textContent = [volcano.country, volcano.region].filter(Boolean).join(' · ');
    const facts = document.createElement('dl');
    facts.className = 'geo-plate-facts';
    const rows = [
      ['Type', volcano.type || 'Unrecorded'],
      ['Last known eruption', volcano.last || 'Unknown'],
      ['Tectonic setting', volcano.setting || 'Unrecorded'],
    ];
    if (volcano.boundary) {
      const [first, second, km] = volcano.boundary;
      const label = volcano.setting === 'Subduction zone' ? 'Convergent' : 'Divergent';
      rows.push(['Nearby boundary', first + ' / ' + second + ' · ' + label + ' · ~' + km + ' km']);
    }
    if (volcano.hotspot) rows.push(['Hotspot', volcano.hotspot]);
    if (!volcano.boundary && !volcano.hotspot) rows.push(['Boundary or hotspot', 'No match in the atlas data']);
    for (const [label, value] of rows) {
      const term = document.createElement('dt');
      const definition = document.createElement('dd');
      term.textContent = label;
      definition.textContent = value;
      facts.append(term, definition);
    }
    const source = document.createElement('a');
    source.href = 'https://volcano.si.edu/volcano.cfm?' + new URLSearchParams({vn:volcano.id});
    source.textContent = 'Smithsonian volcano profile';
    content.append(heading, location, facts, source);
    const {x:width, y:height} = map.getSize();
    popup.options.maxWidth = Math.min(320, width - 72);
    popup.options.maxHeight = Math.min(270, Math.floor(height * .43));
    popup.setLatLng([volcano.lat, volcano.lng]).setContent(content).openOn(map);
  }

  function build({volcanoes}) {
    const sorted = [...volcanoes].filter(volcano => !isPlaceBlocked(volcano.name)).sort((a, b) => a.name.localeCompare(b.name));
    const options = [];
    const labelCounts = new Map();
    for (const {name, country} of sorted) {
      const key = name + ' — ' + country;
      labelCounts.set(key, (labelCounts.get(key) || 0) + 1);
    }
    for (const volcano of sorted) {
      const label = volcano.name + ' — ' + volcano.country;
      const distinctLabel = labelCounts.get(label) > 1 ? label + ' (' + volcano.id + ')' : label;
      options.push(new Option(distinctLabel));
      byLabel.set(normalizePlaceName(distinctLabel), volcano);
      const tooltip = document.createElement('span');
      tooltip.textContent = volcano.name;
      L.circleMarker([volcano.lat, volcano.lng], {
        renderer, radius:4.5, color:'#282042', weight:1.25,
        fillColor:'#ca9bff', fillOpacity:.96, bubblingMouseEvents:false,
      }).bindTooltip(tooltip).on('click', () => showVolcano(volcano)).addTo(markers);
    }
    control('list').replaceChildren(...options);
    control('find').disabled = search.disabled = false;
  }

  control('form').addEventListener('submit', event => {
    event.preventDefault();
    const query = normalizePlaceName(search.value);
    const matches = query ? [...byLabel.values()].filter(volcano => normalizePlaceName(volcano.name).includes(query)) : [];
    const exact = matches.filter(item => normalizePlaceName(item.name) === query);
    const volcano = byLabel.get(query) || (exact.length === 1 ? exact[0] : null) ||
      (matches.length === 1 ? matches[0] : null);
    if (!volcano) {
      status.textContent = matches.length ? 'Choose a volcano from the suggestions.' : 'No volcano matched that search.';
      return;
    }
    status.textContent = volcano.name + ' selected.';
    map.setView([volcano.lat, volcano.lng], Math.max(5, map.getZoom()), {animate:false});
    showVolcano(volcano);
    map.getContainer().scrollIntoView({block:'nearest'});
  });

  toggle.addEventListener('change', async () => {
    controls.hidden = !toggle.checked;
    if (!toggle.checked) {
      popup.remove();
      markers.remove();
      renderer.remove();
      return;
    }
    status.textContent = 'Loading volcano catalog…';
    try {
      request ??= getPlaceData('atlas-volcanoes.json').then(build);
      await request;
      if (!toggle.checked) return;
      markers.addTo(map);
      status.textContent = new Intl.NumberFormat('en').format(markers.getLayers().length) +
        ' volcanoes. Select a marker or search by name.';
    } catch {
      request = undefined;
      status.textContent = 'Volcano catalog unavailable. Toggle the layer to retry.';
    }
  });
}
