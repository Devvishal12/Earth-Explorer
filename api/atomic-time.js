// Serves the globe clock with an authoritative UTC time.
//
// The response keeps the NIST internet-time XML shape that globe-clock.js
// expects: a <timestamp> element carrying time2 (the moment the upstream time
// was received) and time3 (the moment this response was produced), both in
// microseconds since the epoch.
const jsonSources = [
  {url:'https://timeapi.io/api/Time/current/zone?timeZone=UTC', pick:body => body?.dateTime},
  {url:'https://worldtimeapi.org/api/timezone/Etc/UTC', pick:body => body?.utc_datetime},
];
const headerSources = [
  'https://timeapi.io/api/Time/current/zone?timeZone=UTC',
  'https://www.nist.gov/time',
];

async function fromJson(source) {
  const response = await fetch(source.url, {signal:AbortSignal.timeout(4000)});
  if (!response.ok) throw new Error('Time source unavailable');
  const value = source.pick(await response.json());
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new Error('Invalid time payload');
  return ms;
}

async function fromHeader(url) {
  const response = await fetch(url, {method:'HEAD', signal:AbortSignal.timeout(4000)});
  if (!response.ok) throw new Error('Time source unavailable');
  const ms = Date.parse(response.headers.get('date') ?? '');
  if (!Number.isFinite(ms)) throw new Error('Invalid time header');
  return ms;
}

async function upstreamTime() {
  const attempts = [
    ...jsonSources.map(source => () => fromJson(source)),
    ...headerSources.map(url => () => fromHeader(url)),
  ];
  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch {
      // try the next source
    }
  }
  return null;
}

module.exports = async function atomicTime(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({error:'Use GET'});
  }
  const upstream = await upstreamTime();
  const received = upstream ?? Date.now();
  const sent = Math.max(Date.now(), received);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  return res.status(200).send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<timestamp time2="${received * 1000}" time3="${sent * 1000}"/>`
  );
};
