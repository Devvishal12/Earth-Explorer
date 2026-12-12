const oldestAge = 200;
const ageStep = 5;
const milestones = [
  [200, 'As Pangaea began to break apart, rifting developed between what would become North America and northwest Africa.'],
  [175, 'The Central Atlantic widened while much of the southern supercontinent Gondwana was still connected.'],
  [140, 'Rifting between South America and Africa began opening the South Atlantic, while other Gondwanan fragments separated.'],
  [100, 'The South Atlantic continued to widen. India moved north as ocean basins between the southern continents opened.'],
  [65, 'India was rapidly approaching Eurasia across the shrinking Tethys Ocean.'],
  [50, 'India and Eurasia began colliding around this interval. The collision contributed to the uplift of the Himalayas.'],
  [35, 'Ocean gateways around Antarctica opened or deepened, while Antarctica entered a major phase of glaciation near the Eocene–Oligocene transition.'],
  [10, 'As ocean basins continued to change, many continent outlines approached their modern positions.'],
  [0, 'Present-day configuration. Switch back to the World Atlas to inspect modern tectonic plates, earthquakes and volcanoes.'],
];

async function loadFrames() {
  const response = await fetch('assets/atlas-continental-drift.json.gz', {signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error('Continental reconstructions unavailable');
  // Static servers may serve the archive directly or add a Content-Encoding header.
  if (response.headers.get('content-encoding') === 'gzip') return response.json();
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

export function addContinentalDrift(map) {
  const control = name => document.getElementById('geo-drift-' + name);
  const toggle = control('toggle');
  const timeline = document.getElementById('geo-drift');
  const present = document.getElementById('geo-present-map');
  const reset = document.getElementById('geo-reset');
  const slider = control('time');
  const play = control('play');
  const status = control('status');
  const jumps = [...control('jumps').querySelectorAll('[data-drift-age]')];
  const paths = ['land', 'boundaries', 'subduction'].map(control);
  let frames;
  let pending;
  let timer;

  function stop() {
    clearInterval(timer);
    timer = undefined;
    play.textContent = 'Play';
  }

  function render() {
    const age = oldestAge - Number(slider.value);
    const label = age === 0 ? 'Today' : age + ' million years ago';
    const frame = frames[age / ageStep];
    for (const [index, path] of paths.entries()) path.setAttribute('d', frame[index]);
    control('age').textContent = label;
    slider.setAttribute('aria-valuetext', label);
    control('map-title').textContent = 'Continental outlines and tectonic boundaries · ' + label;
    control('caption').textContent = milestones.findLast(([start]) => start >= age)[1];
    for (const button of jumps) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.driftAge) === age));
    }
  }

  play.addEventListener('click', () => {
    if (timer !== undefined) {
      stop();
      return;
    }
    if (Number(slider.value) === oldestAge) {
      slider.value = '0';
      render();
    }
    play.textContent = 'Pause';
    timer = setInterval(() => {
      slider.value = String(Math.min(oldestAge, Number(slider.value) + ageStep));
      render();
      if (Number(slider.value) === oldestAge) stop();
    }, 280);
  });

  slider.addEventListener('input', () => {
    stop();
    render();
  });
  for (const button of jumps) {
    button.addEventListener('click', () => {
      stop();
      slider.value = String(oldestAge - Number(button.dataset.driftAge));
      render();
    });
  }

  toggle.addEventListener('click', async () => {
    const opening = timeline.hidden;
    timeline.hidden = !opening;
    present.hidden = opening;
    reset.hidden = opening;
    toggle.setAttribute('aria-pressed', String(opening));
    if (!opening) {
      stop();
      map.invalidateSize({pan:false});
      return;
    }
    map.closePopup();
    if (frames) return;
    status.textContent = 'Loading continental reconstructions…';
    try {
      pending ??= loadFrames();
      const data = await pending;
      if (!Array.isArray(data) || data.length !== oldestAge / ageStep + 1) throw new Error('Invalid timeline');
      frames = data;
      slider.disabled = play.disabled = false;
      for (const button of jumps) button.disabled = false;
      status.textContent = '';
      render();
    } catch {
      pending = undefined;
      status.textContent = 'Reconstructions could not load. Close and reopen the timeline to retry.';
    }
  });
}
