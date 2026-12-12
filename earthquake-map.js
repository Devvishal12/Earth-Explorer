const feedURL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson';
const day = 86_400_000;
const isoDate = time => new Date(time).toISOString().slice(0, 10);
const utc = new Intl.DateTimeFormat('en', {
  timeZone:'UTC', dateStyle:'medium', timeStyle:'short',
});
const formatUTC = time => utc.format(time) + ' UTC';

function readEvents(features) {
  const events = new Map();
  for (const feature of features) {
    if (feature?.geometry?.type !== 'Point' || !Array.isArray(feature.geometry.coordinates)) continue;
    const [lng, lat, depth] = feature.geometry.coordinates;
    const {type, mag, time, place, url} = feature.properties || {};
    if (type !== 'earthquake' || !feature.id || ![lng, lat, mag, time].every(Number.isFinite) ||
        Math.abs(lat) > 90 || Math.abs(lng) > 180 || !Number.isFinite(new Date(time).getTime())) continue;
    events.set(feature.id, {id:feature.id, lng, lat, depth, mag, time, place, url});
  }
  return [...events.values()].sort((a, b) => a.time - b.time);
}

export function addEarthquakeLayer(L, map) {
  const toggle = document.getElementById('geo-earthquakes');
  const control = name => document.getElementById('geo-quake-' + name);
  const refresh = control('refresh');
  const start = control('start');
  const end = control('end');
  const slider = control('time');
  const cutoff = control('cutoff');
  const status = control('status');
  const pane = map.createPane('earthquakes');
  pane.style.zIndex = '450';
  const renderer = L.canvas({pane:'earthquakes', tolerance:4});
  const layers = L.layerGroup();
  const popup = L.popup({maxWidth:310, className:'geo-plate-popup'});
  const number = new Intl.NumberFormat('en');
  let events = [];
  let generated;
  let loadedAt = 0;
  let busy = false;
  let stale = false;
  let activeId;
  let zoneLookup;
  let frame;

  function showEvent(event, point) {
    activeId = event.id;
    const content = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = event.place || 'Location unavailable';
    const facts = document.createElement('dl');
    facts.className = 'geo-plate-facts';
    let localTime;
    for (const [label, value] of [
      ['Magnitude', 'M ' + event.mag.toFixed(1)],
      ['Depth', Number.isFinite(event.depth) ? event.depth.toFixed(1) + ' km' : 'Unavailable'],
      ['Local time', 'Finding time zone…'],
      ['UTC time', formatUTC(event.time)],
    ]) {
      const term = document.createElement('dt');
      const definition = document.createElement('dd');
      term.textContent = label;
      definition.textContent = value;
      facts.append(term, definition);
      if (label === 'Local time') localTime = definition;
    }
    content.append(title, facts);
    if (typeof event.url === 'string' && event.url.startsWith('https://earthquake.usgs.gov/')) {
      const source = document.createElement('a');
      source.href = event.url;
      source.textContent = 'USGS event details';
      content.append(source);
    }
    popup.setLatLng(point).setContent(content).openOn(map);

    zoneLookup ??= import('./vendor/tz-lookup.js').then(module => module.default);
    zoneLookup.then(lookup => {
      const zone = lookup(event.lat, event.lng);
      const local = new Intl.DateTimeFormat('en', {
        timeZone:zone, year:'numeric', month:'short', day:'numeric',
        hour:'numeric', minute:'2-digit', timeZoneName:'short',
      });
      localTime.textContent = local.format(event.time) + ' · ' + zone;
    }).catch(() => {
      zoneLookup = undefined;
      localTime.textContent = 'Time zone unavailable';
    });
  }

  function render() {
    if (!toggle.checked || !loadedAt || slider.disabled) return;
    const first = Date.parse(start.value);
    const endExclusive = Date.parse(end.value) + day;
    const last = Math.min(first + Number(slider.value) * 1000, endExclusive - 1, generated);
    cutoff.textContent = formatUTC(last);
    slider.setAttribute('aria-valuetext', cutoff.textContent);
    let count = 0;
    for (const event of events) {
      const visible = event.time >= first && event.time < endExclusive && event.time <= last;
      if (visible) {
        count++;
        if (!event.marker) {
          const radius = Math.max(3, Math.min(11, 3 + (event.mag - 2.5) * 1.7));
          event.marker = L.circleMarker([event.lat, event.lng], {
            renderer, radius, color:'#372044', weight:1.2,
            fillColor:event.mag >= 6 ? '#ff6070' : event.mag >= 4.5 ? '#ffae62' : '#f7d886',
            fillOpacity:.88, bubblingMouseEvents:false,
          }).on('click', click => showEvent(event, click.latlng));
        }
        if (!layers.hasLayer(event.marker)) layers.addLayer(event.marker);
      } else if (event.marker && layers.hasLayer(event.marker)) {
        if (activeId === event.id) popup.remove();
        layers.removeLayer(event.marker);
      }
    }
    const summary = count === 0 ? 'No earthquakes in this time window.' :
      number.format(count) + (count === 1 ? ' earthquake shown.' : ' earthquakes shown.');
    status.textContent = (stale ? 'Refresh failed. Showing cached data. ' : '') +
      summary + ' Feed updated ' + formatUTC(generated) + '.';
  }

  function setTimeline() {
    const first = Date.parse(start.value);
    const last = Math.min(Date.parse(end.value) + day - 1, generated);
    const valid = Number.isFinite(first) && Number.isFinite(last) && first <= last &&
      start.validity.valid && end.validity.valid;
    slider.disabled = !valid;
    if (!valid) {
      popup.remove();
      layers.clearLayers();
      cutoff.textContent = '';
      status.textContent = 'Select a valid start and end date within the feed window.';
      return;
    }
    slider.max = String(Math.ceil((last - first) / 1000));
    slider.value = slider.max;
    render();
  }

  async function loadFeed() {
    if (busy) return;
    busy = true;
    refresh.disabled = true;
    status.textContent = 'Loading recent earthquakes from USGS…';
    try {
      const response = await fetch(feedURL, {signal:AbortSignal.timeout(15000)});
      if (!response.ok) throw new Error('USGS response failed');
      const data = await response.json();
      const time = data?.metadata?.generated;
      if (!Array.isArray(data.features) || !Number.isFinite(time) || !Number.isFinite(new Date(time).getTime())) {
        throw new Error('Invalid USGS feed');
      }
      const nextEvents = readEvents(data.features);
      const minimum = isoDate(time - 30 * day);
      const maximum = isoDate(time);
      const followLatest = !loadedAt || end.value === end.max;
      popup.remove();
      layers.clearLayers();
      events = nextEvents;
      generated = time;
      for (const field of [start, end]) {
        field.min = minimum;
        field.max = maximum;
        field.disabled = false;
      }
      if (!loadedAt || !start.value) start.value = isoDate(time - 6 * day);
      start.value = start.value < minimum ? minimum : start.value > maximum ? maximum : start.value;
      end.value = followLatest || !end.value || end.value > maximum ? maximum :
        end.value < minimum ? minimum : end.value;
      loadedAt = Date.now();
      stale = false;
      setTimeline();
    } catch {
      stale = Boolean(loadedAt);
      if (stale && !slider.disabled) render();
      else status.textContent = 'USGS earthquakes are temporarily unavailable. Use Refresh USGS feed to retry.';
    } finally {
      busy = false;
      refresh.disabled = false;
    }
  }

  popup.on('remove', () => { activeId = undefined; });
  start.addEventListener('change', setTimeline);
  end.addEventListener('change', setTimeline);
  slider.addEventListener('input', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  });
  refresh.addEventListener('click', loadFeed);
  toggle.addEventListener('change', () => {
    control('controls').hidden = !toggle.checked;
    if (!toggle.checked) {
      popup.remove();
      layers.remove();
      renderer.remove();
      return;
    }
    layers.addTo(map);
    if (Date.now() - loadedAt > 60_000) loadFeed();
    else render();
  });
}
