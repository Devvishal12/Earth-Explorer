import {topics} from './topics.js';
import {getPlaceData} from './place-data.js';
import {isArticleBlocked} from './site-blocks.js';
import {articleData, articlePlainText} from './articles.js';

const earth = document.getElementById('dashboard-earth');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const coordinates = document.getElementById('dashboard-coordinates');
const tooltip = document.getElementById('dashboard-country-tooltip');
const autoButton = document.getElementById('dashboard-auto');
const resetButton = document.getElementById('dashboard-reset');
const form = document.getElementById('country-search');
const input = document.getElementById('country-query');
const results = document.getElementById('country-matches');
const preview = document.getElementById('destination-preview');
const title = document.getElementById('destination-title');
const status = document.getElementById('destination-status');
let catalog;
let countries = [];
let selection = 0;
let returnFocus;
let activeCountry;

function getCountries() {
  catalog ??= getPlaceData('countries.json').then(data => (countries = data)).catch(error => {
    catalog = undefined;
    throw error;
  });
  return catalog;
}

function insideRing(longitude, latitude, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i];
    const [a, b] = ring[j];
    if ((y > latitude) !== (b > latitude) && longitude < (a - x) * (latitude - y) / (b - y) + x) inside = !inside;
  }
  return inside;
}

function countryAt([longitude, latitude]) {
  return countries.find(country => country.polygons.some(([[west, south, east, north], [outer, ...holes]]) =>
    longitude >= west && longitude <= east && latitude >= south && latitude <= north &&
    insideRing(longitude, latitude, outer) && !holes.some(ring => insideRing(longitude, latitude, ring))));
}

function countryDetail(country) {
  return [country.region, country.capital?.join(', ')].filter(Boolean).join(' · ');
}

function closePreview(restoreFocus = true) {
  selection++;
  preview.hidden = true;
  if (restoreFocus) returnFocus?.focus({preventScroll:true});
}

async function showDestination(country, source) {
  if (!country) return;
  const pending = ++selection;
  activeCountry = country;
  returnFocus = results.contains(source) ? input : source;
  preview.hidden = true;
  document.getElementById('country-results').hidden = true;
  input.value = country.name;
  status.textContent = `Centering on ${country.name}.`;
  const globe = await globeReady;
  if (pending !== selection) return;
  await globe?.flyTo(country.center);
  if (pending !== selection) return;
  title.textContent = country.name;
  document.getElementById('destination-detail').textContent = countryDetail(country);
  document.getElementById('destination-profile').href = 'globe.html?' + new URLSearchParams({country:country.id});
  preview.hidden = false;
  title.focus({preventScroll:true});
  preview.scrollIntoView({block:'nearest',behavior:'instant'});
  status.textContent = `${country.name} preview opened.`;
}

async function chooseDestination(id, source) {
  try {
    const data = await getCountries();
    const eligible = id ? data : data.filter(country => country.id !== activeCountry?.id && country.capital?.length);
    showDestination(id ? eligible.find(country => country.id === id) : eligible[Math.floor(Math.random() * eligible.length)], source);
  } catch {
    status.textContent = 'Country details are unavailable. Please try again.';
  }
}

function resultId(link) {
  return new URL(link.href).searchParams.get('country');
}

new MutationObserver(async () => {
  if (!results.firstElementChild) return;
  await getCountries().catch(() => {});
  for (const link of results.querySelectorAll('a')) {
    const country = countries.find(item => item.id === resultId(link));
    if (country) link.querySelector('span').textContent = countryDetail(country);
  }
}).observe(results, {childList:true});

results.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  chooseDestination(resultId(link), link);
});
form.addEventListener('submit', event => {
  const first = results.querySelector('a');
  if (!first || document.getElementById('country-results').hidden) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  chooseDestination(resultId(first), input);
}, {capture:true});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && preview.contains(document.activeElement) && !preview.hidden) closePreview();
  const editing = event.target.closest?.('input, textarea, select, [contenteditable=true]');
  if (event.defaultPrevented || editing || document.querySelector('dialog[open]')) return;
  if ((event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) ||
      (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey))) {
    event.preventDefault();
    input.focus();
  }
});
document.querySelectorAll('[data-destination]').forEach(button =>
  button.addEventListener('click', () => chooseDestination(button.dataset.destination, button)));
document.getElementById('random-destination').addEventListener('click', event => chooseDestination(null, event.currentTarget));
document.getElementById('destination-close').addEventListener('click', () => closePreview());

const articleSearch = document.getElementById('earth-search');
const topicCards = [...document.querySelectorAll('#earth-cards .tile')].map(card => {
  const slug = card.getAttribute('href').replace('.html', '');
  const topic = topics[slug];
  const copy = card.querySelector('.tile-copy');
  const metadata = document.createElement('p');
  const entries = topic.entries.map(articleData).filter(entry => !isArticleBlocked(entry.title));
  const words = entries.map(articlePlainText).join(' ').split(/\s+/).filter(Boolean).length;
  metadata.className = 'atlas-card-meta';
  metadata.textContent = `${topic.title} · ${Math.max(1, Math.ceil(words / 200))} min read`;
  copy.prepend(metadata);
  return {card, terms:[topic.title, topic.summary, ...entries.flatMap(entry => [entry.title, entry.group, entry.description])].join(' ').toLowerCase()};
});
articleSearch.addEventListener('input', () => {
  const terms = articleSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  for (const {card, terms:content} of topicCards) card.hidden = !terms.every(term => content.includes(term));
});

const header = document.querySelector('.atlas-masthead');
function updateStickyHeader() {
  header.classList.toggle('atlas-scrolled', window.scrollY > 4);
}
window.addEventListener('scroll', updateStickyHeader, {passive:true});
updateStickyHeader();

async function startEarth() {
  const THREE = await import('./vendor/three.module.min.js');
  const renderer = new THREE.WebGLRenderer({alpha:true, antialias:true, powerPreference:'low-power'});
  const texture = await new THREE.TextureLoader().loadAsync('assets/globe-day-preview.webp').catch(error => {
    renderer.dispose();
    throw error;
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(37, 1, .1, 30);
  camera.position.z = 3.9;
  const tilt = new THREE.Group();
  tilt.rotation.z = -.23;
  scene.add(tilt);

  const sphere = new THREE.SphereGeometry(1, 80, 52);
  sphere.rotateY(-Math.PI / 2);
  const planet = new THREE.Mesh(
    sphere,
    new THREE.MeshStandardMaterial({map:texture, roughness:1}),
  );
  const initialYaw = Math.PI / 2 - 1.15;
  planet.rotation.y = initialYaw;
  tilt.add(planet);
  scene.add(new THREE.AmbientLight(0xb6d5fb, .62));
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.6);
  sun.position.set(-3, 2, 3);
  scene.add(sun);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.018, 64, 48),
    new THREE.ShaderMaterial({
      transparent:true,
      depthWrite:false,
      blending:THREE.AdditiveBlending,
      vertexShader:`
        varying vec3 normalView;
        varying vec3 viewPosition;
        void main() {
          vec4 positionView = modelViewMatrix * vec4(position, 1.0);
          normalView = normalize(normalMatrix * normal);
          viewPosition = -positionView.xyz;
          gl_Position = projectionMatrix * positionView;
        }
      `,
      fragmentShader:`
        varying vec3 normalView;
        varying vec3 viewPosition;
        void main() {
          float rim = pow(1.0 - clamp(dot(normalize(normalView), normalize(viewPosition)), 0.0, 1.0), 3.5);
          gl_FragColor = vec4(0.22, 0.65, 1.0, rim * 0.55);
        }
      `,
    }),
  );
  scene.add(atmosphere);

  let visible = false;
  let contextLost = false;
  let frame = 0;
  let lastTime = 0;
  let yaw = initialYaw;
  let pitch = 0;
  let distance = 3.9;
  let autoRotate = !reducedMotion.matches;
  let pointer;
  let hovering;
  let flight;
  let dirty = true;
  let lastCoordinates = 0;
  const clamp = THREE.MathUtils.clamp;
  const radians = Math.PI / 180;
  const ray = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const globeSurface = new THREE.Sphere(new THREE.Vector3(), 1);
  const hit = new THREE.Vector3();

  function pointAt(x = 0, y = 0) {
    cursor.set(x, y);
    ray.setFromCamera(cursor, camera);
    const point = ray.ray.intersectSphere(globeSurface, hit);
    if (!point) return null;
    planet.worldToLocal(point);
    return [Math.atan2(point.x, point.z) / radians, Math.asin(clamp(point.y, -1, 1)) / radians];
  }

  function renderCoordinates() {
    const point = hovering ? pointAt(hovering.x, hovering.y) : null;
    const [lon, lat] = point ?? pointAt();
    const label = (value, positive, negative) => `${Math.abs(value).toFixed(2)}° ${value < 0 ? negative : positive}`;
    coordinates.textContent = `${label(lat,'N','S')}, ${label(lon,'E','W')}`;
    const country = point && countryAt(point);
    tooltip.hidden = !country;
    if (country) tooltip.textContent = country.name;
    earth.classList.toggle('dashboard-land-hover', Boolean(country));
  }

  function resize() {
    if (!earth.clientWidth || !earth.clientHeight || contextLost) return;
    camera.aspect = earth.clientWidth / earth.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(earth.clientWidth, earth.clientHeight, false);
    renderer.render(scene, camera);
    renderCoordinates();
  }

  function tick(time) {
    frame = 0;
    const delta = lastTime ? Math.min(time - lastTime, 50) : 16;
    lastTime = time;
    if (flight) {
      const fraction = reducedMotion.matches ? 1 : clamp((time - flight.start) / 240, 0, 1);
      const ease = fraction * fraction * (3 - 2 * fraction);
      planet.rotation.y = THREE.MathUtils.lerp(flight.yaw, yaw, ease);
      planet.rotation.x = THREE.MathUtils.lerp(flight.pitch, pitch, ease);
      camera.position.z = THREE.MathUtils.lerp(flight.distance, distance, ease);
      if (fraction === 1) stopFlight();
      dirty = true;
    } else {
      if (autoRotate && !pointer && !reducedMotion.matches) yaw += delta * .000075;
      const factor = reducedMotion.matches ? 1 : 1 - Math.exp(-delta / 48);
      planet.rotation.y = THREE.MathUtils.lerp(planet.rotation.y, yaw, factor);
      planet.rotation.x = THREE.MathUtils.lerp(planet.rotation.x, pitch, factor);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, distance, factor);
    }
    if (dirty || autoRotate || isMoving()) {
      renderer.render(scene, camera);
      if (time - lastCoordinates > 45) {
        renderCoordinates();
        dirty = false;
        lastCoordinates = time;
      }
    }
    updateMotion();
  }

  function isMoving() {
    return Math.abs(planet.rotation.y - yaw) + Math.abs(planet.rotation.x - pitch) +
      Math.abs(camera.position.z - distance) > .00025;
  }

  function updateMotion() {
    const running = visible && !document.hidden && !contextLost &&
      (dirty || flight || isMoving() || (autoRotate && !reducedMotion.matches));
    if (running && !frame) frame = requestAnimationFrame(tick);
    if (!running && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
    }
  }

  function setAutoRotate(enabled) {
    autoRotate = enabled && !reducedMotion.matches;
    autoButton.disabled = reducedMotion.matches;
    autoButton.title = reducedMotion.matches ? 'Disabled by your reduced-motion preference' : '';
    autoButton.setAttribute('aria-pressed', String(autoRotate));
    autoButton.textContent = `Auto-rotate · ${autoRotate ? 'On' : 'Off'}`;
    updateMotion();
  }

  function stopFlight() {
    const current = flight;
    flight = undefined;
    current?.resolve();
  }

  function flyToView(nextYaw, nextPitch, nextDistance) {
    stopFlight();
    const currentYaw = planet.rotation.y;
    yaw = currentYaw + THREE.MathUtils.euclideanModulo(nextYaw - currentYaw + Math.PI, 2 * Math.PI) - Math.PI;
    pitch = nextPitch;
    distance = nextDistance;
    if (reducedMotion.matches || !visible || contextLost) {
      planet.rotation.set(pitch, yaw, 0);
      camera.position.z = distance;
      resize();
      return Promise.resolve();
    }
    return new Promise(resolve => {
      flight = {yaw:currentYaw,pitch:planet.rotation.x,distance:camera.position.z,start:performance.now(),resolve};
      updateMotion();
    });
  }

  function pointerPosition(event) {
    const {left, top, width, height} = earth.getBoundingClientRect();
    return {x:2 * (event.clientX - left) / width - 1, y:1 - 2 * (event.clientY - top) / height};
  }

  earth.addEventListener('pointerdown', event => {
    const {x,y} = pointerPosition(event);
    if (!event.isPrimary || event.button !== 0 || !pointAt(x,y)) return;
    closePreview(false);
    stopFlight();
    earth.focus({preventScroll:true});
    earth.setPointerCapture(event.pointerId);
    pointer = {id:event.pointerId,x:event.clientX,y:event.clientY,travel:0,dx:0,dy:0,time:event.timeStamp};
    hovering = null;
    tooltip.hidden = true;
  });
  earth.addEventListener('pointermove', event => {
    if (pointer?.id === event.pointerId) {
      pointer.dx = event.clientX - pointer.x;
      pointer.dy = event.clientY - pointer.y;
      pointer.travel += Math.hypot(pointer.dx,pointer.dy);
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.time = event.timeStamp;
      if (pointer.travel > 5) {
        yaw += pointer.dx * .007;
        pitch = clamp(pitch + pointer.dy * .007, -1.53, 1.53);
      }
    } else if (event.pointerType === 'mouse') {
      hovering = pointerPosition(event);
      tooltip.style.left = `${clamp(event.offsetX + 11, 6, earth.clientWidth - 145)}px`;
      tooltip.style.top = `${Math.max(6,event.offsetY - 30)}px`;
    }
    dirty = true;
    updateMotion();
  });
  earth.addEventListener('pointerenter', () => {
    getCountries().then(() => { dirty = true; updateMotion(); }).catch(() => {});
  });
  earth.addEventListener('pointerleave', () => {
    hovering = null;
    tooltip.hidden = true;
    dirty = true;
    updateMotion();
  });

  function finishPointer(event) {
    if (pointer?.id !== event.pointerId) return;
    const ended = pointer;
    pointer = undefined;
    if (event.type === 'pointerup' && ended.travel <= 5) {
      const {x,y} = pointerPosition(event);
      const point = pointAt(x,y);
      if (point) getCountries().then(() => showDestination(countryAt(point), earth)).catch(() => {});
    } else if (!reducedMotion.matches && event.timeStamp - ended.time < 85) {
      yaw += clamp(ended.dx * .017, -.3, .3);
      pitch = clamp(pitch + clamp(ended.dy * .017, -.3, .3), -1.53, 1.53);
    }
    updateMotion();
  }
  earth.addEventListener('pointerup', finishPointer);
  earth.addEventListener('pointercancel', finishPointer);
  earth.addEventListener('lostpointercapture', finishPointer);
  earth.addEventListener('wheel', event => {
    const {x,y} = pointerPosition(event);
    if (event.ctrlKey || !pointAt(x,y)) return;
    const next = clamp(distance + Math.sign(event.deltaY) * .18, 2.35, 6);
    if (next === distance) return;
    event.preventDefault();
    stopFlight();
    distance = next;
    updateMotion();
  }, {passive:false});

  earth.addEventListener('keydown', event => {
    const moves = {ArrowLeft:[-.13,0,0],ArrowRight:[.13,0,0],ArrowUp:[0,-.13,0],ArrowDown:[0,.13,0],'+':[0,0,-.23],'-':[0,0,.23], '=':[0,0,-.23]};
    if (event.key === 'Enter') {
      event.preventDefault();
      const point = pointAt();
      if (point) getCountries().then(() => showDestination(countryAt(point), earth)).catch(() => {});
    }
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    stopFlight();
    yaw += move[0];
    pitch = clamp(pitch + move[1], -1.53, 1.53);
    distance = clamp(distance + move[2], 2.35, 6);
    updateMotion();
  });

  earth.append(renderer.domElement);
  earth.tabIndex = 0;
  coordinates.hidden = false;
  autoButton.parentElement.hidden = false;
  autoButton.addEventListener('click', () => setAutoRotate(!autoRotate));
  resetButton.addEventListener('click', () => {
    closePreview(false);
    flyToView(initialYaw,0,3.9);
  });
  resize();
  earth.closest('.hero-visual').classList.add('earth-rendered');
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(earth);
  const viewObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible && flight) {
      planet.rotation.set(pitch,yaw,0);
      camera.position.z = distance;
      stopFlight();
      resize();
    }
    updateMotion();
  });
  viewObserver.observe(earth);

  document.addEventListener('visibilitychange', updateMotion);
  reducedMotion.addEventListener('change', () => setAutoRotate(!reducedMotion.matches));
  renderer.domElement.addEventListener('webglcontextlost', () => {
    contextLost = true;
    earth.closest('.hero-visual').classList.remove('earth-rendered');
    earth.replaceChildren();
    earth.removeAttribute('tabindex');
    coordinates.hidden = autoButton.parentElement.hidden = true;
    tooltip.hidden = true;
    stopFlight();
    sizeObserver.disconnect();
    viewObserver.disconnect();
    updateMotion();
  });
  setAutoRotate(autoRotate);
  return {flyTo([lon,lat]) {
    setAutoRotate(false);
    return flyToView(-lon * radians, lat * radians, 2.66);
  }};
}

const globeReady = startEarth().catch(() => null);
