const endpoint = 'https://nowcoast.noaa.gov/geoserver/observations/satellite/ows';
const layerName = 'global_longwave_imagery_mosaic';
const refreshMs = 15 * 60_000;
const formatIST = new Intl.DateTimeFormat('en-GB', {
  timeZone:'Asia/Kolkata', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit',
});

function wms(parameters) {
  return endpoint + '?' + new URLSearchParams({service:'WMS', version:'1.3.0', ...parameters});
}

async function fetchWms(parameters) {
  const response = await fetch(wms(parameters), {signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error('NOAA satellite imagery unavailable');
  return response;
}

async function latestFrame() {
  const response = await fetchWms({request:'GetCapabilities'});
  const doc = new DOMParser().parseFromString(await response.text(), 'text/xml');
  const layer = [...doc.getElementsByTagNameNS('*','Layer')].find(item =>
    [...item.children].some(child => child.localName === 'Name' && child.textContent === layerName)
  );
  const time = [...(layer?.children || [])].find(child =>
    child.localName === 'Dimension' && child.getAttribute('name') === 'time'
  )?.getAttribute('default');
  const timestamp = Date.parse(time);
  if (!Number.isFinite(timestamp)) throw new Error('Missing satellite acquisition time');
  return new Date(timestamp);
}

async function cloudMap(acquiredAt) {
  const response = await fetchWms({
    request:'GetMap', layers:layerName, styles:'', crs:'CRS:84', bbox:'-180,-90,180,90',
    width:'1536', height:'768', format:'image/png', transparent:'true', time:acquiredAt.toISOString(),
  });
  const image = await createImageBitmap(await response.blob());
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', {willReadFrequently:true});
  try {
    context.drawImage(image,0,0);
  } finally {
    image.close();
  }
  const {width,height} = canvas;
  const pixels = context.getImageData(0,0,width,height);
  const channels = pixels.data;
  // Cold cloud tops appear bright in the IR image. Suppress warm backgrounds
  // and fade the edges of the geostationary mosaic at high latitudes.
  for (let y = 0; y < height; y++) {
    const latitude = Math.abs(90 - (y + .5) * 180 / height);
    const coverage = Math.max(0, Math.min(1, (73 - latitude) / 12));
    for (let offset = y * width * 4; offset < (y + 1) * width * 4; offset += 4) {
      const coldness = Math.max(0, Math.min(1, (channels[offset] - 129) / 113));
      const opacity = 255 * coverage * coldness ** 1.4 * (channels[offset + 3] / 255);
      channels[offset] = channels[offset + 1] = channels[offset + 2] = opacity;
      channels[offset + 3] = 255;
    }
  }
  context.putImageData(pixels,0,0);
  return canvas;
}

export function mountGlobeClouds(globe) {
  const toggle = document.getElementById('globe-cloud-toggle');
  const status = document.getElementById('globe-cloud-status');
  let enabled = Boolean(globe);
  let pending = false;
  let acquiredAt;
  let failed = false;
  let lastCheck = 0;

  function showStatus() {
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.disabled = !globe;
    if (!globe) status.textContent = 'Cloud layer unavailable';
    else if (!enabled) status.textContent = 'Clouds off';
    else if (acquiredAt) {
      status.textContent = (failed ? 'Last NOAA image · refresh unavailable · ' : 'NOAA infrared · ') +
        formatIST.format(acquiredAt) + ' IST';
    } else {
      status.textContent = failed ? 'NOAA clouds unavailable · turn on again to retry' : 'Loading NOAA clouds…';
    }
  }

  async function refresh() {
    if (!enabled || pending) return;
    pending = true;
    lastCheck = performance.now();
    try {
      const latest = await latestFrame();
      if (!acquiredAt || latest > acquiredAt) {
        globe.setCloudTexture(await cloudMap(latest));
        acquiredAt = latest;
      }
      failed = false;
    } catch {
      failed = true;
    } finally {
      pending = false;
      showStatus();
    }
  }

  toggle.addEventListener('click', () => {
    enabled = !enabled;
    globe.setCloudVisibility(enabled);
    if (enabled && !acquiredAt) failed = false;
    showStatus();
    if (enabled) refresh();
  });
  showStatus();
  if (!globe) return;
  globe.setCloudVisibility(enabled);
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, refreshMs);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && performance.now() - lastCheck >= refreshMs) refresh();
  });
}
