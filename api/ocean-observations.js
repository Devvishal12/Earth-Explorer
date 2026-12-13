const ndbc = 'https://www.ndbc.noaa.gov';
const oisst = 'https://coastwatch.pfeg.noaa.gov/erddap/griddap/ncdcOisst21Agg_LonPM180';
let buoyFeed;
let buoyFeedExpires = 0;

async function read(url) {
  const response = await fetch(url, {signal:AbortSignal.timeout(6500)});
  if (!response.ok) throw new Error('Observation feed unavailable');
  return response.text();
}

function buoyRows() {
  if (Date.now() >= buoyFeedExpires) {
    buoyFeedExpires = Date.now() + 300_000;
    buoyFeed = Promise.all([
      read(ndbc + '/activestations.xml'),
      read(ndbc + '/data/latest_obs/latest_obs.txt'),
    ]).then(([stations, latest]) => {
      const ids = new Set([...stations.matchAll(/<station\b[^>]*>/g)]
        .map(([tag]) => /\btype="buoy"/.test(tag) ? tag.match(/\bid="([^"]+)"/)?.[1] : null)
        .filter(Boolean));
      return latest.trim().split(/\r?\n/).slice(2).map(line => line.trim().split(/\s+/))
        .filter(row => row.length >= 19 && ids.has(row[0]));
    }).catch(error => {
      buoyFeedExpires = 0;
      throw error;
    });
  }
  return buoyFeed;
}

function distanceKm(lat, lon, otherLat, otherLon) {
  const rad = Math.PI / 180;
  const a = Math.sin((otherLat - lat) * rad / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(otherLat * rad) * Math.sin((otherLon - lon) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

async function nearbyBuoy(lat, lon) {
  let best = null;
  const cutoff = Date.now() - 12 * 60 * 60 * 1000;
  for (const row of await buoyRows()) {
    const [id, latitude, longitude, year, month, day, hour, minute] = row;
    const time = `${year}-${month}-${day}T${hour}:${minute}:00Z`;
    if (!(Date.parse(time) >= cutoff)) continue;
    const distance = distanceKm(lat, lon, Number(latitude), Number(longitude));
    if (!Number.isFinite(distance) || distance > 250 || (best && distance >= best.distance)) continue;
    const fields = {wind:Number(row[9]), wave:Number(row[11]), temperature:Number(row[18])};
    const values = Object.fromEntries(Object.entries(fields).filter(([, value]) => Number.isFinite(value) && value !== 99 && value !== 999));
    if (!Object.keys(values).length) continue;
    const direction = Number(row[8]);
    if (Number.isFinite(direction) && direction >= 0 && direction <= 360) values.direction = direction;
    best = {id, distance, time, values};
  }
  return best;
}

async function satelliteTemperature(lat, lon) {
  if (Math.abs(lat) >= 90) return null;
  const query = encodeURIComponent(`sst[(last)][(0)][(${lat})][(${lon})]`);
  const [, , row] = (await read(`${oisst}.csv?${query}`)).trim().split(/\r?\n/);
  const [time, , , , field] = (row ?? '').split(',');
  const value = field?.trim() ? Number(field) : NaN;
  return Number.isFinite(value) && Number.isFinite(Date.parse(time)) ? {time, value} : null;
}

module.exports = async function oceanObservations(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({error:'Use GET'});
  }
  const {lat:rawLat, lon:rawLon} = req.query;
  const lat = Number(rawLat);
  const lon = Number(rawLon);
  if (typeof rawLat !== 'string' || typeof rawLon !== 'string' || !rawLat.trim() || !rawLon.trim() ||
      !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return res.status(400).json({error:'Invalid coordinates'});
  }

  const [satellite, buoy] = await Promise.allSettled([satelliteTemperature(lat, lon), nearbyBuoy(lat, lon)]);
  if (satellite.status === 'fulfilled' && buoy.status === 'fulfilled') {
    res.setHeader('Cache-Control', 's-maxage=120');
  }
  return res.status(200).json({
    satellite:satellite.status === 'fulfilled' ? satellite.value : null,
    buoy:buoy.status === 'fulfilled' ? buoy.value : null,
    buoyUnavailable:buoy.status === 'rejected',
  });
};
