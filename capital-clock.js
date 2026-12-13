import {getPlaceData} from './place-data.js';

export function mountCapitalClock(now) {
  const section = document.querySelector('#capital-clock');
  const output = section.querySelector('dl');
  const status = section.querySelector('p');
  let catalog;
  let entries = [];
  let lastSecond;

  function tick() {
    if (section.hidden || document.hidden || !entries.length) return;
    const ms = now();
    const second = Math.floor(ms / 1000);
    if (lastSecond === second) return;
    lastSecond = second;
    const dateTime = new Date(ms).toISOString();
    for (const {time, offset, formatter} of entries) {
      const parts = formatter.formatToParts(ms);
      time.dateTime = dateTime;
      time.textContent = parts.filter(part => part.type !== 'timeZoneName').map(part => part.value).join('').trim();
      offset.textContent = parts.find(part => part.type === 'timeZoneName').value.replace('GMT','UTC');
    }
  }

  setInterval(tick, 250);
  document.addEventListener('visibilitychange', tick);

  return async function showCapitalTime(country, signal) {
    section.hidden = !country;
    entries = [];
    lastSecond = undefined;
    output.replaceChildren();
    if (!country) return;
    status.textContent = 'Loading local time…';
    try {
      catalog ??= getPlaceData('capital-timezones.json').catch(error => {
        catalog = undefined;
        throw error;
      });
      const records = (await catalog)[country.id] || [];
      if (signal.aborted) return;
      for (const [capital, zone] of records) {
        const formatter = new Intl.DateTimeFormat('en-GB', {
          timeZone:zone, hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23', timeZoneName:'longOffset',
        });
        const row = document.createElement('div');
        const label = document.createElement('dt');
        const detail = document.createElement('dd');
        const time = document.createElement('time');
        const offset = document.createElement('span');
        const zoneName = document.createElement('small');
        label.textContent = capital;
        zoneName.textContent = zone;
        detail.append(time,offset,zoneName);
        row.append(label,detail);
        output.append(row);
        entries.push({time,offset,formatter});
      }
      status.textContent = entries.length ? '' : 'Capital time is unavailable for this territory.';
      tick();
    } catch {
      if (!signal.aborted) status.textContent = 'Capital time could not be loaded.';
    }
  };
}
