const mauryaMilestones = new Map([
  [-350,'Before the Mauryan Empire'],
  [-322,'Around this year, Chandragupta Maurya established the empire.'],
  [-300,'An early Mauryan extent, near the end of Chandragupta’s reign.'],
  [-250,'Ashoka ruled one of the largest empires in South Asian history.'],
  [-200,'A later Mauryan extent, after Ashoka’s reign.'],
  [-185,'Around this year, the last Mauryan ruler was overthrown.'],
  [-184,'After the fall of Mauryan rule.'],
]);
const formatYear = year => year < 0 ? -year + ' BCE' : year + ' CE';

function sampleYears(start,end) {
  const step = Math.max(1,Math.ceil((end - start) / 14));
  const years = new Set([start,end]);
  for (let year = start + step; year < end; year += step) years.add(year);
  for (const year of mauryaMilestones.keys()) {
    if (year >= start && year <= end) years.add(year);
  }
  years.delete(0);
  return [...years].sort((a,b) => a-b);
}

export function mountBoundaryPlayback(showYear,focusMaurya) {
  const get = name => document.getElementById('history-playback-' + name);
  const container = document.getElementById('history-playback');
  const slider = get('slider');
  const play = get('play');
  const status = get('status');
  const yearLabel = get('year');
  let years = [];
  let index = 0;
  let run = 0;
  let selection = 0;
  let playing = false;
  let timer;
  let seekTimer;
  let maurya = false;

  function pause() {
    run++;
    playing = false;
    clearTimeout(timer);
    play.textContent = 'Play';
  }

  function stop() {
    pause();
    selection++;
    clearTimeout(seekTimer);
  }

  async function showFrame(next) {
    const version = ++selection;
    index = next;
    const year = years[index];
    slider.value = String(index);
    yearLabel.textContent = formatYear(year);
    slider.setAttribute('aria-valuetext',formatYear(year));
    status.textContent = 'Loading ' + formatYear(year) + '…';
    const drawn = await showYear(year);
    if (version !== selection) return false;
    status.textContent = drawn
      ? (mauryaMilestones.get(year) && maurya ? mauryaMilestones.get(year) + ' · ' : '') +
        'Frame ' + (index + 1) + ' of ' + years.length
      : 'Boundary snapshot unavailable for ' + formatYear(year) + '.';
    return drawn;
  }

  async function advance(next,version) {
    await showFrame(next);
    if (version !== run || !playing) return;
    if (next === years.length - 1) return pause();
    timer = setTimeout(() => advance(next + 1,version),850);
  }

  function load(start,end,featured = false) {
    stop();
    maurya = featured;
    if (start < -4500 || end > 2024 || start >= end) {
      years = [];
      play.disabled = slider.disabled = true;
      yearLabel.textContent = '';
      status.textContent = 'Choose an earlier start year and a later end year within 4500 BCE–2024 CE.';
      return;
    }
    years = featured ? [...mauryaMilestones.keys(),end] : sampleYears(start,end);
    slider.max = String(years.length - 1);
    slider.disabled = play.disabled = false;
    if (featured) focusMaurya();
    showFrame(0);
  }

  get('form').addEventListener('submit',event => {
    event.preventDefault();
    load(Number(get('start').value) * Number(get('start-era').value),
      Number(get('end').value) * Number(get('end-era').value));
  });
  get('maurya').addEventListener('click',() => {
    get('start').value = '350';
    get('end').value = '175';
    get('start-era').value = get('end-era').value = '-1';
    load(-350,-175,true);
  });
  slider.addEventListener('input',() => {
    stop();
    seekTimer = setTimeout(() => showFrame(Number(slider.value)),100);
  });
  play.addEventListener('click',() => {
    if (playing) return pause();
    clearTimeout(seekTimer);
    playing = true;
    play.textContent = 'Pause';
    const next = Number(slider.value);
    advance(next === years.length - 1 ? 0 : next,++run);
  });
  container.addEventListener('toggle',() => { if (!container.open) stop(); });
  return {stop};
}
