const noaaEndpoint = 'https://nowcoast.noaa.gov/geoserver/observations/satellite/ows';
const nasaEndpoint = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi';
const noaaLayer = 'global_longwave_imagery_mosaic';
const nasaLayers = [
  'GOES-East_ABI_Band13_Clean_Infrared',
  'GOES-West_ABI_Band13_Clean_Infrared',
  'Himawari_AHI_Band13_Clean_Infrared',
];
const hour = 3_600_000;

async function fetchWms(endpoint, version, parameters) {
  const url = endpoint + '?' + new URLSearchParams({
    service:'WMS', version, ...parameters,
  });
  const response = await fetch(url, {signal:AbortSignal.timeout(18000)});
  if (!response.ok) throw new Error('Satellite imagery unavailable');
  return response;
}

async function capabilities(endpoint) {
  const response = await fetchWms(endpoint,'1.3.0',{request:'GetCapabilities'});
  const doc = new DOMParser().parseFromString(await response.text(), 'text/xml');
  return new Map([...doc.getElementsByTagNameNS('*','Layer')].flatMap(layer => {
    const children = [...layer.children];
    const name = children.find(child => child.localName === 'Name')?.textContent;
    const time = children.find(child => child.localName === 'Dimension' && child.getAttribute('name') === 'time');
    return name && time ? [[name,time]] : [];
  }));
}

export async function noaaFrames() {
  const dimension = (await capabilities(noaaEndpoint)).get(noaaLayer);
  const latest = Date.parse(dimension?.getAttribute('default'));
  if (!Number.isFinite(latest)) throw new Error('Missing NOAA frame time');
  const times = new Set([latest]);
  for (const entry of dimension.textContent.split(',')) {
    const time = Date.parse(entry.trim());
    if (Number.isFinite(time)) times.add(time);
  }
  return [...times].sort((a,b) => a-b).map(time => ({time, source:'noaa'}));
}

export async function nasaFrames(from,until) {
  const layers = await capabilities(nasaEndpoint);
  const ranges = nasaLayers.map(name => {
    const dimension = layers.get(name);
    return (dimension?.textContent || '').split(',').flatMap(entry => {
      const [first,last,interval] = entry.trim().split('/');
      const start = Date.parse(first);
      const end = last ? Date.parse(last) : start;
      const step = Number(interval?.match(/^PT(\d+)M$/)?.[1]) * 60_000;
      if (!Number.isFinite(start) || !Number.isFinite(end) || end < from || start > until ||
          (last && !(step > 0))) return [];
      return [{start,end,step}];
    });
  });
  const frames = [];
  for (let boundary = Math.floor(until / hour) * hour; boundary + hour > from; boundary -= hour) {
    const end = Math.min(boundary + hour - 1, until);
    for (let time = Math.floor(end / 600_000) * 600_000; time >= Math.max(boundary,from); time -= 600_000) {
      if (ranges.every(layer => layer.some(({start,end,step}) =>
        time >= start && time <= end && (time === start || (time - start) % step === 0)
      ))) {
        frames.unshift({time,source:'nasa'});
        break;
      }
    }
  }
  return frames;
}

export async function cloudMap(frame, highResolution = false) {
  const nasa = frame.source === 'nasa';
  const response = await fetchWms(nasa ? nasaEndpoint : noaaEndpoint, nasa ? '1.1.1' : '1.3.0', {
    request:'GetMap', layers:nasa ? nasaLayers.join(',') : noaaLayer, styles:'',
    ...(nasa ? {srs:'EPSG:4326'} : {crs:'CRS:84'}),
    bbox:'-180,-90,180,90',
    width:highResolution ? '1536' : '960', height:highResolution ? '768' : '480',
    format:'image/png', transparent:'true', time:new Date(frame.time).toISOString().replace(".000Z","Z"),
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
      const [red,green,blue] = [channels[offset],channels[offset + 1],channels[offset + 2]];
      const intensity = nasa ? Math.max(red,green,blue) : red;
      const coldness = Math.max(0, Math.min(1, (intensity - 129) / 113));
      const opacity = 255 * coverage * coldness ** 1.4 * (channels[offset + 3] / 255);
      channels[offset] = channels[offset + 1] = channels[offset + 2] = opacity;
      channels[offset + 3] = 255;
    }
  }
  context.putImageData(pixels,0,0);
  return canvas;
}
