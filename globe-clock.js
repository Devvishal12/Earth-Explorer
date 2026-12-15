const dayMs = 86_400_000;
const syncPeriodMs = 5 * 60_000;

export function rotationDegrees(elapsedMs) {
  return (elapsedMs / dayMs) * 360;
}

function solarCoordinates(utcMs, apparent) {
  const year = new Date(utcMs).getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1);
  const yearLength = Date.UTC(year + 1, 0, 1) - yearStart;
  // Seasonal solar declination from NOAA's fractional-year approximation.
  const angle = 2 * Math.PI * (utcMs - yearStart - dayMs / 2) / yearLength;
  const declination = .006918 - .399912 * Math.cos(angle) + .070257 * Math.sin(angle) -
    .006758 * Math.cos(2 * angle) + .000907 * Math.sin(2 * angle) -
    .002697 * Math.cos(3 * angle) + .00148 * Math.sin(3 * angle);
  const equationMinutes = 229.18 * (
    .000075 + .001868 * Math.cos(angle) - .032077 * Math.sin(angle) -
    .014615 * Math.cos(2 * angle) - .040849 * Math.sin(2 * angle)
  );
  const longitude = 180 - rotationDegrees(utcMs % dayMs) - (apparent ? equationMinutes / 4 : 0);
  return {
    lon:((longitude + 540) % 360) - 180,
    lat:declination * 180 / Math.PI,
  };
}

export function solarViewAt(utcMs) {
  return solarCoordinates(utcMs,false);
}

export function sunPositionAt(utcMs) {
  return solarCoordinates(utcMs,true);
}

export function mountGlobeClock() {
  const clock = document.getElementById('globe-ist');
  const syncButton = document.getElementById('globe-clock-sync');
  const status = document.getElementById('globe-clock-status');
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Asia/Kolkata', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23',
  });
  let anchor = {utc:Date.now(), at:performance.now()};
  let synced = false;
  let syncing = false;
  let lastSecond;
  const now = () => anchor.utc + performance.now() - anchor.at;

  function tick() {
    const ms = now();
    const second = Math.floor(ms / 1000);
    if (second === lastSecond) return;
    lastSecond = second;
    clock.dateTime = new Date(ms).toISOString();
    clock.textContent = formatter.format(ms);
  }

  async function sync() {
    if (syncing) return;
    syncing = true;
    syncButton.disabled = true;
    if (!synced) status.textContent = 'Syncing with atomic time…';
    const start = performance.now();
    try {
      const response = await fetch('api/atomic-time?disablecache=' + Date.now(), {
        cache:'no-store', signal:AbortSignal.timeout(7000),
      });
      if (!response.ok) throw new Error('Atomic time unavailable');
      const xml = new DOMParser().parseFromString(await response.text(), 'text/xml');
      const end = performance.now();
      const sample = xml.documentElement;
      const received = Number(sample.getAttribute('time2')) / 1000;
      const sent = Number(sample.getAttribute('time3')) / 1000;
      const processing = sent - received;
      if (sample.localName !== 'timestamp' || !Number.isFinite(sent) || sent < Date.UTC(2000, 0, 1) ||
          sent >= Date.UTC(2100, 0, 1) || !Number.isFinite(processing) || processing < 0 || processing > end - start + 10) {
        throw new Error('Invalid atomic time');
      }
      const transit = Math.max(0, end - start - processing) / 2;
      anchor = {utc:sent + transit, at:end};
      synced = true;
      status.textContent = 'Synced with atomic time · ~±' + Math.ceil(transit) + ' ms network delay';
    } catch {
      status.textContent = synced ? 'Using last sync · refresh unavailable' : 'Using device time · atomic time sync unavailable';
    } finally {
      syncing = false;
      syncButton.disabled = false;
      tick();
    }
  }

  syncButton.addEventListener('click', sync);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    tick();
    if (performance.now() - anchor.at >= syncPeriodMs) sync();
  });
  tick();
  setInterval(tick, 200);
  setInterval(() => { if (!document.hidden) sync(); }, syncPeriodMs);
  sync();
  return {now};
}
