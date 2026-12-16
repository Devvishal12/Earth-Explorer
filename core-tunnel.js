import * as THREE from './vendor/three.module.min.js';
const R = Math.PI / 180;
const fmtCoord = (lat, lon) => `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`;
const solarTime = (lon, ms) => {
  const mins = Math.round((((ms / 60000 + lon * 4) % 1440) + 1440) % 1440) % 1440;
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
};
const pointAt = (lon, lat, r = 1) => new THREE.Vector3(
  r * Math.cos(lat * R) * Math.sin(lon * R), r * Math.sin(lat * R), r * Math.cos(lat * R) * Math.cos(lon * R),
);
export function createCoreTunnel({globe, utcNow, host, button}) {
  let active = false, down, group, first, second, flipped = false, card, status, pulses = [];
  const disposeGroup = () => {
    if (!group) return;
    globe.removeOverlay(group);
    group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    group = undefined; pulses = [];
  };
  const closeCard = () => { card?.remove(); card = status = undefined; };
  function buildBeam() {
    disposeGroup();
    const a = pointAt(first.lon, first.lat, 1.002), b = pointAt(second.lon, second.lat, 1.002);
    const dir = b.clone().sub(a), len = dir.length(), mid = a.clone().add(b).multiplyScalar(.5);
    group = new THREE.Group();
    for (const [radius, opacity] of [[.009, .9], [.03, .22]]) {
      const mat = new THREE.MeshBasicMaterial({color: '#7bf3ff', transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false}); pulses.push([mat, opacity * .65, opacity, 0]);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 12, 1, true), mat);
      mesh.position.copy(mid);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      mesh.renderOrder = 10;
      group.add(mesh);
    }
    for (const [p, color] of [[a, '#ffe08a'], [b, '#7bf3ff']]) {
      for (const radius of [.022, .045]) {
        const halo = radius >= .03, opacity = halo ? .25 : 1;
        const mat = new THREE.MeshBasicMaterial({color, transparent: true, opacity, blending: halo ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, depthTest: false, toneMapped: false}); pulses.push([mat, opacity * (halo ? .3 : .8), halo ? opacity * 1.8 : 1, halo ? 1.7 : .7]);
        const pin = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), mat);
        pin.position.copy(p);
        pin.renderOrder = 11;
        group.add(pin);
      }
    }
    globe.addOverlay(group, time => {
      for (const [mat, lo, hi, phase] of pulses) mat.opacity = lo + (hi - lo) * (.5 + .5 * Math.sin(time * .0032 + phase));
    });
  }
  function renderCard() {
    const o = flipped ? second : first, t = flipped ? first : second, ms = utcNow();
    closeCard();
    card = document.createElement('aside');
    card.className = 'core-tunnel-card';
    card.setAttribute('aria-label', 'Core tunnel comparison');
    card.innerHTML = `<div class="core-tunnel-head"><span class="kicker">Core Tunnel · Antipode Portal</span><button type="button" data-close aria-label="Close core tunnel">×</button></div>
      <div class="core-tunnel-grid">
        <section><p>Origin</p><strong>${fmtCoord(o.lat, o.lon)}</strong><span>Solar time ${solarTime(o.lon, ms)}</span></section>
        <section><p>Antipode</p><strong>${fmtCoord(t.lat, t.lon)}</strong><span>Solar time ${solarTime(t.lon, ms)}</span></section>
      </div>
      <div class="core-tunnel-actions"><button type="button" data-flip>Flip to Other Side</button><button type="button" data-share>Share</button></div>
      <p class="core-tunnel-status" role="status"></p>`;
    status = card.querySelector('.core-tunnel-status');
    card.addEventListener('click', onClick);
    (host.closest('.globe-stage') || host.parentElement).append(card);
  }
  const pick = point => {
    first = {lat: point[1], lon: point[0]};
    second = {lat: -first.lat, lon: first.lon > 0 ? first.lon - 180 : first.lon + 180};
    flipped = false;
    buildBeam();
    renderCard();
  };
  async function share() {
    const o = flipped ? second : first, t = flipped ? first : second;
    const text = `Core Tunnel: Origin ${fmtCoord(o.lat, o.lon)} → Antipode ${fmtCoord(t.lat, t.lon)}`;
    const url = `${location.origin}${location.pathname}#tunnel=${o.lat.toFixed(4)},${o.lon.toFixed(4)}`;
    try {
      if (navigator.share) { await navigator.share({title: 'Earth Explorer — Core Tunnel', text, url}); return; }
      await navigator.clipboard.writeText(`${text} ${url}`);
      if (status) status.textContent = 'Link copied.';
    } catch { if (status) status.textContent = 'Share not available.'; }
  }
  function onClick(event) {
    const btn = event.target.closest('button');
    if (!btn) return;
    if ('close' in btn.dataset) setActive(false);
    else if ('flip' in btn.dataset) {
      flipped = !flipped;
      const o = flipped ? second : first;
      renderCard();
      globe.fly([o.lon, o.lat], 3.2, 650);
    } else if ('share' in btn.dataset) share();
  }
  function setActive(on) {
    if (on === active) return;
    active = on;
    button.textContent = `Core Tunnel: ${on ? 'On' : 'Off'}`;
    button.setAttribute('aria-pressed', String(on));
    if (on) { globe.setTranslucent(true); return; }
    disposeGroup();
    closeCard();
    first = second = undefined;
    flipped = false;
    globe.setTranslucent(false);
  }
  const onDown = event => { if (event.isPrimary && event.button === 0) down = [event.clientX, event.clientY]; };
  const onUp = event => {
    if (!active || !down || !event.isPrimary) return;
    const moved = Math.hypot(event.clientX - down[0], event.clientY - down[1]);
    down = undefined;
    if (moved > 6) return;
    const point = globe.pointAt(event.clientX, event.clientY);
    if (point) pick(point);
  };
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointerup', onUp);
  return {
    setActive,
    get active() { return active; },
    destroy() { host.removeEventListener('pointerdown', onDown); host.removeEventListener('pointerup', onUp); setActive(false); },
  };
}
