import {cloudMap, nasaFrames, noaaFrames} from './cloud-archive.js';

const refreshMs = 15 * 60_000;
const hour = 3_600_000;
const formatIST = new Intl.DateTimeFormat('en-GB', {
  timeZone:'Asia/Kolkata', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit',
});
const timestamp = frame => formatIST.format(frame.time) + ' IST';
const frameKey = frame => frame.source + ':' + frame.time;

export function mountGlobeClouds(globe, now) {
  const get = id => document.getElementById('globe-cloud-' + id);
  const toggle = get('toggle');
  const status = get('status');
  const timelineToggle = get('timeline-toggle');
  const timeline = get('timeline');
  const frameTime = get('frame');
  const slider = get('slider');
  const play = get('play');
  const live = get('live');
  const note = get('timeline-note');
  let enabled = Boolean(globe);
  let livePending;
  let liveFrame;
  let liveTexture;
  let recentFrames = [];
  let failed = false;
  let lastCheck = 0;
  let frames = [];
  let displayed;
  let historyOpen = false;
  let generation = 0;
  let selection = 0;
  let playing = false;
  let timer;
  let scrubbing;
  const cache = new Map();
  const pendingTextures = new Map();

  function showStatus() {
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.disabled = !globe;
    timelineToggle.disabled = !globe;
    if (!globe) status.textContent = 'Cloud layer unavailable';
    else if (!enabled) status.textContent = 'Clouds off';
    else if (historyOpen) status.textContent = 'Viewing satellite history';
    else if (liveFrame) {
      status.textContent = (failed ? 'Last NOAA image · refresh unavailable · ' : 'NOAA infrared · ') + timestamp(liveFrame);
    } else {
      status.textContent = failed ? 'NOAA clouds unavailable · turn on again to retry' : 'Loading NOAA clouds…';
    }
  }

  async function refresh() {
    if (!enabled || livePending) return livePending;
    lastCheck = performance.now();
    livePending = (async () => {
      try {
        recentFrames = await noaaFrames();
        const latest = recentFrames.at(-1);
        if (!liveFrame || latest.time > liveFrame.time) {
          liveTexture = await cloudMap(latest,true);
          liveFrame = latest;
          if (!historyOpen) {
            globe.setCloudTexture(liveTexture);
            globe.setCloudVisibility(enabled);
          }
        }
        failed = false;
      } catch {
        failed = true;
      } finally {
        livePending = undefined;
        showStatus();
      }
    })();
    return livePending;
  }

  function cachedTexture(frame) {
    const key = frameKey(frame);
    if (liveFrame && liveTexture && frameKey(liveFrame) === key) return Promise.resolve(liveTexture);
    if (cache.has(key)) {
      const texture = cache.get(key);
      cache.delete(key);
      cache.set(key,texture);
      return Promise.resolve(texture);
    }
    if (pendingTextures.has(key)) return pendingTextures.get(key);
    const request = cloudMap(frame).then(texture => {
      cache.set(key,texture);
      if (cache.size > 8) cache.delete(cache.keys().next().value);
      return texture;
    }).finally(() => pendingTextures.delete(key));
    pendingTextures.set(key,request);
    return request;
  }

  async function showFrame(index) {
    const frame = frames[index];
    if (!historyOpen || !frame) return;
    const request = ++selection;
    slider.value = String(index);
    frameTime.textContent = 'Loading ' + timestamp(frame) + '…';
    slider.setAttribute('aria-valuetext', timestamp(frame));
    try {
      const texture = await cachedTexture(frame);
      if (!historyOpen || request !== selection) return;
      globe.setCloudTexture(texture);
      displayed = frame;
      globe.setCloudVisibility(enabled);
      frameTime.textContent = timestamp(frame) + (frame.source === 'noaa' ? ' · NOAA' : ' · NASA archive');
      if (playing && frames[index + 1]) cachedTexture(frames[index + 1]).catch(() => {});
    } catch {
      if (!historyOpen || request !== selection) return;
      frameTime.textContent = timestamp(frame) + ' unavailable' +
        (displayed ? ' · showing ' + timestamp(displayed) : '');
    }
  }

  function pause() {
    playing = false;
    clearTimeout(timer);
    play.textContent = 'Play';
    play.setAttribute('aria-pressed','false');
  }

  async function advance(index) {
    if (!playing) return;
    const playback = selection + 1;
    await showFrame(index);
    if (!playing || playback !== selection) return;
    if (index >= frames.length - 1) {
      pause();
      return;
    }
    timer = setTimeout(() => advance(index + 1), 650);
  }

  function backToLive() {
    generation++;
    selection++;
    pause();
    clearTimeout(scrubbing);
    historyOpen = false;
    globe.setCloudHistory(false);
    timeline.hidden = true;
    timelineToggle.setAttribute('aria-expanded','false');
    if (liveTexture) globe.setCloudTexture(liveTexture);
    globe.setCloudVisibility(enabled && Boolean(liveTexture));
    showStatus();
    refresh();
  }

  async function openTimeline() {
    if (historyOpen) return backToLive();
    const session = ++generation;
    historyOpen = true;
    globe.setCloudHistory(true);
    timeline.hidden = false;
    timelineToggle.setAttribute('aria-expanded','true');
    enabled = true;
    globe.setCloudVisibility(Boolean(liveTexture));
    displayed = liveFrame;
    slider.disabled = play.disabled = true;
    frameTime.textContent = 'Loading the past 24 hours…';
    note.textContent = '';
    showStatus();
    const until = now();
    const from = until - 24 * hour;
    const results = await Promise.allSettled([nasaFrames(from,until), noaaFrames()]);
    if (!historyOpen || session !== generation) return;
    const history = new Map();
    for (const frame of [...(results[0].value || []), ...(results[1].value || recentFrames)]) {
      if (frame.time < from || frame.time > until) continue;
      history.set(Math.floor(frame.time / hour),frame);
    }
    frames = [...history.values()].sort((a,b) => a.time-b.time);
    if (!frames.length) {
      frameTime.textContent = 'No satellite frames available. Reopen the time-lapse to retry.';
      return;
    }
    slider.max = String(frames.length - 1);
    slider.disabled = play.disabled = frames.length < 2;
    note.textContent = frames.length + ' frames in the past 24 hours. Older NASA frames have limited regional coverage.';
    showFrame(frames.length - 1);
  }

  toggle.addEventListener('click', () => {
    enabled = !enabled;
    if (!enabled && historyOpen) return backToLive();
    globe.setCloudVisibility(enabled && Boolean(liveTexture));
    if (enabled && !liveFrame) failed = false;
    showStatus();
    if (enabled) refresh();
  });
  timelineToggle.addEventListener('click', openTimeline);
  live.addEventListener('click', backToLive);
  slider.addEventListener('input', () => {
    const index = Number(slider.value);
    selection++;
    pause();
    clearTimeout(scrubbing);
    scrubbing = setTimeout(() => showFrame(index), 100);
  });
  play.addEventListener('click', () => {
    if (playing) return pause();
    clearTimeout(scrubbing);
    playing = true;
    play.textContent = 'Pause';
    play.setAttribute('aria-pressed','true');
    const index = Number(slider.value);
    advance(index >= frames.length - 1 ? 0 : index);
  });
  showStatus();
  if (!globe) return;
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, refreshMs);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else if (performance.now() - lastCheck >= refreshMs) refresh();
  });
}
