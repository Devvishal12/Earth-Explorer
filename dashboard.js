import {sunPositionAt} from "./globe-clock.js";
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
  globeReady.then(globe=>globe?.clearTarget(restoreFocus));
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
  await globe?.flyTo(country.center, !country.id);
  if (pending !== selection) return;
  title.textContent = country.name;
  document.getElementById('destination-detail').textContent = countryDetail(country);
  const profile=document.getElementById('destination-profile');
  profile.textContent=country.id?'Open country profile ↗':'Open satellite map ↗';
  profile.href=country.id?'globe.html?'+new URLSearchParams({country:country.id}):country.href;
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
  if(link.place)showDestination({...link.place,href:link.href},link);
  else chooseDestination(resultId(link), link);
});
form.addEventListener('submit', event => {
  const first = results.querySelector('a');
  if (!first || document.getElementById('country-results').hidden) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  first.click();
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

function dashboardColor(name,fallback){
  return getComputedStyle(document.documentElement).getPropertyValue('--'+name).trim() || fallback;
}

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
  camera.position.z = 3.55;
  const tilt = new THREE.Group();
  tilt.rotation.z = -.23;
  scene.add(tilt);

  const sphere = new THREE.SphereGeometry(1, 80, 52);
  sphere.rotateY(-Math.PI / 2);
  const planet = new THREE.Mesh(
    sphere,
    new THREE.MeshStandardMaterial({map:texture, roughness:1}),
  );
  function surfaceRing(color){
    const ring=new THREE.Mesh(new THREE.RingGeometry(.86,1,64),
      new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false}));
    ring.visible=false;
    ring.renderOrder=5;
    planet.add(ring);
    return ring;
  }
  const destinationRing=surfaceRing(0xa6ffea),quakeRing=surfaceRing(0xff925a);
  function mark(ring,point){
    ring.visible=Boolean(point);
    if(point){
      const [lon,lat]=point.map(n=>n*Math.PI/180);
      ring.position.set(Math.sin(lon)*Math.cos(lat),Math.sin(lat),Math.cos(lon)*Math.cos(lat));
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),ring.position);
      ring.position.multiplyScalar(1.012);
      ring.scale.setScalar(.021);
      ring.userData.start=performance.now();
    }
    dirty=true;
    updateMotion();
  }
  function pulse(ring,time,period,extent){
    if(!ring.visible)return;
    const t=reducedMotion.matches?0:Math.max(0,time-ring.userData.start)%period/period;
    ring.scale.setScalar(.021+extent*t);
    ring.material.opacity=.96*(1-t*t);
  }
  const initialYaw = Math.PI / 2 - 1.15;
  planet.rotation.y = initialYaw;
  tilt.add(planet);
  scene.add(new THREE.AmbientLight(0xb6d5fb, .32));
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.6);
  sun.position.set(-3, 2, 2);
  scene.add(sun);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.018, 64, 48),
    new THREE.ShaderMaterial({
      transparent:true,
      depthWrite:false,
      blending:THREE.AdditiveBlending,
      uniforms:{rimColor:{value:new THREE.Vector3()}},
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
        uniform vec3 rimColor;
        varying vec3 normalView;
        varying vec3 viewPosition;
        void main() {
          float rim = pow(1.0 - clamp(dot(normalize(normalView), normalize(viewPosition)), 0.0, 1.0), 3.5);
          gl_FragColor = vec4(rimColor, rim * 0.55);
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
  let distance = 3.55;
  let autoRotate = !reducedMotion.matches;
  let pointer;
  let hovering;
  let flight, cloudLayer;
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
    dirty=true;
    updateMotion();
  }

  function tick(time) {
    frame = 0;
    const delta = lastTime ? Math.min(time - lastTime, 50) : 16;
    lastTime = time;
    if (flight) {
      const fraction = reducedMotion.matches ? 1 : clamp((time - flight.start) / flight.duration, 0, 1);
      const ease = fraction * fraction * (3 - 2 * fraction);
      planet.rotation.y = THREE.MathUtils.lerp(flight.yaw, yaw, ease);
      planet.rotation.x = THREE.MathUtils.lerp(flight.pitch, pitch, ease);
      camera.position.z = THREE.MathUtils.lerp(flight.distance, distance, ease) + flight.lift*Math.sin(Math.PI*ease);
      if (fraction === 1) stopFlight();
      dirty = true;
    } else {
      if (autoRotate && !pointer && !reducedMotion.matches) yaw += delta * .000075;
      const factor = reducedMotion.matches ? 1 : 1 - Math.exp(-delta / 48);
      planet.rotation.y = THREE.MathUtils.lerp(planet.rotation.y, yaw, factor);
      planet.rotation.x = THREE.MathUtils.lerp(planet.rotation.x, pitch, factor);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, distance, factor);
    }
    if(cloudLayer && !reducedMotion.matches){
      cloudLayer.rotation.y=(cloudLayer.rotation.y+delta*.000009)%(2*Math.PI);
    }
    if (dirty || autoRotate || isMoving() || pulsing()) {
      pulse(destinationRing,time,1800,.037);
      pulse(quakeRing,time,2300,.093);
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

  function pulsing(){
    return !reducedMotion.matches && Boolean(cloudLayer || destinationRing.visible || quakeRing.visible);
  }

  function updateMotion() {
    const running = visible && !document.hidden && !contextLost &&
      (dirty || pulsing() || flight || isMoving() || (autoRotate && !reducedMotion.matches));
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

  function flyToView(nextYaw, nextPitch, nextDistance, destination=false) {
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
      const travel=Math.min(1,Math.hypot(yaw-currentYaw,pitch-planet.rotation.x)/Math.PI);
      flight = {duration:destination?580+640*travel:240,lift:destination ? .18+.92*travel:0,yaw:currentYaw,pitch:planet.rotation.x,distance:camera.position.z,start:performance.now(),resolve};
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

  function scrollZoom(){
    const progress=reducedMotion.matches?0:clamp(-earth.getBoundingClientRect().top/earth.clientHeight,0,1);
    if(camera.fov===37-progress*9)return;
    camera.fov=37-progress*9;
    camera.updateProjectionMatrix();
    dirty=true;
    updateMotion();
  }
  window.addEventListener('scroll',scrollZoom,{passive:true});
  const textures=[];
  let textureBusy=false;
  function queueTexture(url,apply){textures.push({url,apply});}
  function scheduleTexture(){
    if(textureBusy || !textures.length || !visible || document.hidden || contextLost || navigator.connection?.saveData)return;
    textureBusy=true;
    const task=textures[0];
    const run=()=>{
      textureBusy=false;
      if(!visible || document.hidden || contextLost)return;
      if(flight || pointer || Math.abs(camera.position.z-distance)>.001 || (!autoRotate && isMoving()))return scheduleTexture();
      if(task.map){
        textures.shift();
        task.apply(task.map);
        scheduleTexture();
        return;
      }
      textureBusy=true;
      new THREE.TextureLoader().load(task.url,map=>{
        textureBusy=false;
        if(contextLost)return map.dispose();
        task.map=map;
        scheduleTexture();
      },undefined,()=>{
        textureBusy=false;
        textures.shift();
        scheduleTexture();
      });
    };
    setTimeout(()=>{
      if(window.requestIdleCallback)window.requestIdleCallback(run,{timeout:700});
      else run();
    },220);
  }
  queueTexture('assets/globe-day.webp',map=>{
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=texture.anisotropy;
    planet.material.map=map;
    texture.dispose();
    dirty=true;
    updateMotion();
  });
  queueTexture('assets/globe-clouds.webp',alphaMap=>{
    const clouds=new THREE.Mesh(sphere,new THREE.MeshLambertMaterial({
      alphaMap,transparent:true,depthWrite:false,opacity:.73
    }));
    clouds.scale.setScalar(1.008);
    cloudLayer=clouds;
    planet.add(clouds);
    dirty=true;
    updateMotion();
  });
  function applyGlobeColors(){
    planet.material.color.set(dashboardColor('globe-tint','#ffffff'));
    sun.color.set(dashboardColor('globe-sun','#fff3dc'));
    const rim=new THREE.Color(dashboardColor('globe-rim','#39a6ff')).convertLinearToSRGB();
    atmosphere.material.uniforms.rimColor.value.set(rim.r,rim.g,rim.b);
    dirty=true;
    updateMotion();
  }
  window.addEventListener('earth-theme-change',applyGlobeColors);
  applyGlobeColors();
  earth.append(renderer.domElement);
  earth.tabIndex = 0;
  coordinates.hidden = false;
  autoButton.parentElement.hidden = false;
  autoButton.addEventListener('click', () => setAutoRotate(!autoRotate));
  resetButton.addEventListener('click', () => {
    closePreview(false);
    flyToView(initialYaw,0,3.55,true);
  });
  resize();
  earth.closest('.hero-visual').classList.add('earth-rendered');
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(earth);
  const viewObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if(visible)scheduleTexture();
    if (!visible && flight) {
      planet.rotation.set(pitch,yaw,0);
      camera.position.z = distance;
      stopFlight();
      resize();
    }
    updateMotion();
  });
  viewObserver.observe(earth);

  document.addEventListener('visibilitychange',()=>{updateMotion();scheduleTexture();});
  reducedMotion.addEventListener('change', () => { dirty=true; setAutoRotate(!reducedMotion.matches); });
  renderer.domElement.addEventListener('webglcontextlost', () => {
    contextLost = true;
    for(const task of textures)task.map?.dispose();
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
  let previousView;
  return {flyTo([lon,lat],place=false) {
    previousView ??= [planet.rotation.y,planet.rotation.x,camera.position.z];
    setAutoRotate(false);
    mark(destinationRing,null);
    const id=selection;
    return flyToView(-lon*radians,lat*radians,place ? 1.58 : 2.66,true).then(()=>{
      if(id===selection&&!contextLost)mark(destinationRing,[lon,lat]);
    });
  },clearTarget(restore){
    mark(destinationRing,null);
    if(restore && previousView && !contextLost)flyToView(...previousView,true);
    previousView=undefined;
  },quake(point){
    mark(quakeRing,point);
  }};
}

const globeReady = startEarth().catch(() => null);

function illuminateSky(){
  const sky=document.querySelector('#sky-field'), ctx=sky.getContext('2d');
  const stars=Array.from({length:740},()=>[Math.random(),Math.random(),Math.random()**4+.25,Math.random()*6]);
  let active=false,shimmer,starColor;
  function draw(t){
    const {width:w,height:h}=sky;
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle=starColor;
    for(const [x,y,r,phase] of stars){
      ctx.globalAlpha=.42+.26*Math.sin(t*.001+phase);
      ctx.beginPath();ctx.arc(x*w,y*h,r,0,2*Math.PI);ctx.fill();
    }

  }
  function refresh(){
    shimmer?.cancel();
    starColor=dashboardColor('sky-stars',document.documentElement.dataset.theme==='dark'?'#e2f6ff':'#556275');
    sky.width=sky.clientWidth;sky.height=sky.clientHeight;
    draw(0);
    if(active&&!reducedMotion.matches){
      const opacity=Number(getComputedStyle(sky).opacity);
      shimmer=sky.animate([{opacity:opacity*.76},{opacity}],{duration:3400,direction:'alternate',iterations:Infinity,easing:'ease-in-out'});
    }
  }
  window.addEventListener('earth-theme-change',refresh);
  new ResizeObserver(refresh).observe(sky);
  new IntersectionObserver(([entry])=>{active=entry.isIntersecting;refresh();}).observe(sky);
  reducedMotion.addEventListener('change',refresh);
}

const reportingCities=[
  ['Delhi',28.61,77.21],['Patna',25.61,85.14],['Mumbai',19.08,72.88],['Tokyo',35.68,139.69],
  ['Singapore',1.35,103.82],['Sydney',-33.87,151.21],['Jakarta',-6.2,106.82],['Dubai',25.2,55.27],
  ['London',51.51,-.13],['Reykjavík',64.15,-21.94],['Paris',48.86,2.35],['Yakutsk',62.03,129.73],
  ['Cairo',30.04,31.24],['Nairobi',-1.29,36.82],['Cape Town',-33.92,18.42],['Lagos',6.52,3.38],
  ['New York',40.71,-74],['Vancouver',49.28,-123.12],['Mexico City',19.43,-99.13],['Anchorage',61.22,-149.9],
  ['Lima',-12.05,-77.04],['Manaus',-3.12,-60.02],['Buenos Aires',-34.6,-58.38],['Santiago',-33.45,-70.67]
];
function reading(id,value,note){
  const card=document.getElementById(id+'-now');
  const metric=card.querySelector('strong');
  if(metric.dataset.value!==value){
    const previous=metric.dataset.value?.match(/-?\d+(?:\.\d+)?/g)||[];
    metric.dataset.value=value;
    metric.replaceChildren();
    let index=0;
    for(const part of value.split(/(-?\d+(?:\.\d+)?)/g)){
      if(!/^-?\d/.test(part)){metric.append(part);continue;}
      const old=previous[index++];
      const slot=document.createElement('span');
      slot.className='live-number';
      slot.textContent=part;
      metric.append(slot);
      if(!reducedMotion.matches&&old!==part){
        if(old){
          const outgoing=document.createElement('span');
          outgoing.setAttribute('aria-hidden','true');
          outgoing.className='live-previous';
          outgoing.textContent=old;
          slot.append(outgoing);
          outgoing.animate([{transform:'translateY(0)',opacity:1},{transform:'translateY(-95%)',opacity:0}],{duration:300,easing:'ease-out'}).onfinish=()=>outgoing.remove();
        }
        const incoming=document.createElement('span');
        incoming.textContent=part;
        slot.firstChild.replaceWith(incoming);
        incoming.animate([{transform:'translateY(90%)',opacity:0},{transform:'translateY(0)',opacity:1}],{duration:380,easing:'cubic-bezier(.2,.7,.2,1)'});
      }
    }
  }
  card.querySelector(':scope > span').textContent=note;
}
const utc=t=>new Date(t).toISOString().slice(11,16)+' UTC';
async function requestData(url){
  const res=await fetch(url,{signal:AbortSignal.timeout(14000)});
  if(!res.ok)throw Error('Data unavailable');
  return res.json();
}
async function quakes(){
  try{
    const feed=await requestData('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson');
    const latest=feed.features.filter(({properties:q})=>Number.isFinite(q.mag)&&q.time>Date.now()-3600000)
      .sort((a,b)=>b.properties.time-a.properties.time)[0];
    const quake=latest?.properties;
    globeReady.then(globe=>globe?.quake(latest?.geometry?.coordinates?.slice(0,2)));
    reading('quake',quake?'M '+quake.mag.toFixed(1)+' · '+quake.place:'No recent reports',quake?'USGS · '+utc(quake.time):'USGS · Past hour');
  }catch{globeReady.then(globe=>globe?.quake(null));reading('quake','Feed unavailable','Open the USGS map ↗');}
}
async function conditions(){
  try{
    const list=await requestData('https://api.open-meteo.com/v1/forecast?latitude='+reportingCities.map(c=>c[1])+'&longitude='+reportingCities.map(c=>c[2])+'&current=temperature_2m,rain,showers&timeformat=unixtime');
    const rows=list.map(({current:c},i)=>({...c,name:reportingCities[i][0],wet:c.rain+c.showers}))
      .filter(c=>Number.isFinite(c.temperature_2m)&&Number.isFinite(c.rain)&&Number.isFinite(c.showers)&&Math.abs(Date.now()-c.time*1000)<3600000)
      .sort((a,b)=>a.temperature_2m-b.temperature_2m);
    if(rows.length<2)throw Error();
    const temp=c=>c.name+' '+Math.round(c.temperature_2m)+'°C';
    const note=rows.length+' cities · '+utc(rows[0].time*1000);
    reading('temp',temp(rows.at(-1))+'\n'+temp(rows[0]),note);
    const rain=rows.sort((a,b)=>b.wet-a.wet)[0];
    reading('rain',rain.wet>0?rain.name+' · '+rain.wet.toFixed(1)+' mm':'No rain reported',note);
  }catch{
    for(const id of ['temp','rain'])reading(id,'Weather unavailable','Open the weather map ↗');
  }
}
function clock(){
  const now=Date.now(),{lon,lat}=sunPositionAt(now);
  document.querySelector('#now-clock').textContent=utc(now);
  const dawn=(lon-90-0.833/Math.cos(lat*Math.PI/180)+540)%360-180;
  reading('dawn',Math.abs(dawn).toFixed(1)+'° '+(dawn<0?'W':'E'),'At the equator · estimated');
}
function rightNow(){
  clock();conditions();quakes();
  for(const [fn,delay] of [[clock,15000],[quakes,300000],[conditions,900000]])setInterval(()=>{if(!document.hidden)fn();},delay);
}

const milestones=[
  ['4.54B yr','4.54 billion years ago','Earth takes shape','Dust and rock orbiting the young Sun collided and grew into a planet. As Earth heated up, dense metal sank toward its center, forming the core.','Early Earth · illustration','geography-earth-history.html','Read Earth’s history'],
  ['200M yr','200 million years ago','Pangaea breaks apart','North America and Africa were once neighbors. As the crust stretched and split, seawater entered the rift that would become the central Atlantic.','Reconstructed coastlines · 200 Ma','geography.html','Trace continental drift'],
  ['66M yr','66 million years ago','The end of the dinosaurs','An asteroid struck near today’s Yucatán Peninsula. Dust and aerosols dimmed sunlight, disrupting food chains. Birds were the only dinosaurs to survive.','Nearest atlas reconstruction · 65 Ma','geography-earth-history.html','Explore mass extinctions'],
  ['250 BCE','Around 250 BCE','Ashoka’s empire','From Pataliputra, near modern Patna, Ashoka ruled much of South Asia. Inscriptions on rocks and pillars carried his ideas across the Mauryan Empire.','Mauryan extent · approximate · modern coastlines','history-historical-atlas.html','Open the historical atlas'],
  ['1947','August 1947','Independence and Partition','British India was partitioned into India and Pakistan. Millions moved across new borders, including families travelling between Lahore and Delhi.','Lahore and Delhi · modern coastlines','history.html','Visit the history atlas'],
  ['Today','Present day','A moving planet','The Atlantic is still widening. At mid-ocean ridges, magma rises and cools into new crust. Follow the plate boundaries that continue to reshape our planet.','Modern coastlines and plate boundaries','globe.html','Open the 3D globe']
];
function timeMachine(){
  const canvas=document.querySelector('#epoch-art'),ctx=canvas.getContext('2d');
  const slider=document.querySelector('#epoch'),play=document.querySelector('#epoch-play');
  const ticks=document.querySelector('#epoch-ticks'),caption=document.querySelector('#epoch-caption');
  let loading,empire,version=0,timer;
  async function drift(){
    const res=await fetch('assets/atlas-continental-drift.json.gz');
    const data=await res.arrayBuffer();
    if(new Uint8Array(data)[0]!==31)return JSON.parse(new TextDecoder().decode(data));
    return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  }
  function drawFormation(){
    const gradient=ctx.createRadialGradient(459,181,3,520,260,207);
    gradient.addColorStop(0,'#fff6cd');gradient.addColorStop(.42,dashboardColor('epoch-lava','#ffad52'));gradient.addColorStop(.8,'#a7381a');gradient.addColorStop(1,'#331721');
    ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(520,260,204,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.translate(520,260);ctx.rotate(-.24);
    for(let i=0;i<1700;i++){
      const angle=i*2.4,radius=235+245*Math.sin(i*54)**2;
      if(Math.sin(angle)<0&&Math.abs(Math.cos(angle)*radius)<200)continue;
      ctx.fillStyle=i%3?'#ed995897':'#ffe7b4cc';
      ctx.fillRect(radius*Math.cos(angle),radius*.25*Math.sin(angle),i%6+1,i%4+1);
    }
    ctx.restore();
  }
  function drawMap(i,frame,outline){
    ctx.save();
    const scale=i===3||i===4?9:2.75;
    ctx.translate(520,260);ctx.scale(scale,scale);
    if(scale===9)ctx.translate(-78,23);
    const dark=document.documentElement.dataset.theme==='dark';
    ctx.fillStyle=dashboardColor('epoch-sea',dark?'#102b40':'#e3ebfb');ctx.fillRect(-180,-90,360,180);
    ctx.lineWidth=.8/scale;ctx.strokeStyle=dashboardColor('epoch-grid',dark?'#325069':'#c1cde6');ctx.beginPath();
    for(let x=-180;x<=180;x+=15){ctx.moveTo(x,-90);ctx.lineTo(x,90);}
    for(let y=-90;y<=90;y+=15){ctx.moveTo(-180,y);ctx.lineTo(180,y);}
    ctx.stroke();
    ctx.fillStyle=dashboardColor('epoch-land',dark?'#84c7b6':'#6586ac');ctx.fill(new Path2D(frame[0]),'evenodd');
    if(i===5){ctx.strokeStyle=dashboardColor('epoch-plates',dark?'#ffbc78':'#a43c14');ctx.lineWidth=1.5/scale;ctx.stroke(new Path2D(frame[1]));}
    if(outline){
      ctx.fillStyle=dashboardColor('epoch-empire','#ffc678');ctx.strokeStyle='#573312';
      for(const polygon of outline.type==="Polygon"?[outline.coordinates]:outline.coordinates){
        ctx.beginPath();
        for(const ring of polygon)ring.forEach(([x,y],j)=>j?ctx.lineTo(x,-y):ctx.moveTo(x,-y));
        ctx.fill('evenodd');ctx.stroke();
      }
    }
    function mark(x,y,name,align){
      ctx.beginPath();ctx.arc(x,-y,7/scale,0,Math.PI*2);ctx.fillStyle=dashboardColor('epoch-pin','#ff8739');ctx.fill();
      ctx.strokeStyle='#fff';ctx.lineWidth=2/scale;ctx.stroke();
      ctx.font='bold '+28/scale+'px sans-serif';ctx.textAlign=align;
      const tx=x+(align==='left'?15:-15)/scale;
      ctx.strokeStyle='#081525';ctx.lineWidth=6/scale;ctx.strokeText(name,tx,-y+9/scale);
      ctx.fillStyle='#fff';ctx.fillText(name,tx,-y+9/scale);
    }
    if(i===3)mark(85.1,25.6,'Pataliputra','left');
    if(i===4){mark(74.34,31.55,'Lahore','right');mark(77.21,28.61,'Delhi','left');}
    ctx.restore();
  }
  const previousArt=canvas.cloneNode(false);
  previousArt.removeAttribute('id');
  previousArt.removeAttribute('role');
  previousArt.setAttribute('aria-hidden','true');
  previousArt.className='epoch-previous';
  canvas.before(previousArt);
  let fade;
  function prepareArt(){
    const old=previousArt.getContext('2d');
    if(!reducedMotion.matches){
      if(!fade)old.clearRect(0,0,1040,520);
      old.globalAlpha=fade?1-Number(getComputedStyle(previousArt).opacity):1;
      old.drawImage(canvas,0,0);
      old.globalAlpha=1;
    }
    fade?.cancel();
    fade=null;
    ctx.clearRect(0,0,1040,520);
  }
  async function show(i){
    const current=++version;
    const [,date,name,copy,description,url,action]=milestones[i];
    slider.value=i;slider.setAttribute('aria-valuetext',date);
    [...ticks.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
    for(const [key,value] of Object.entries({date,name,copy,link:action+' ↗'}))document.querySelector('#epoch-'+key).textContent=value;
    document.querySelector('#epoch-link').href=url;
    canvas.setAttribute('aria-label',description);
    caption.textContent='Loading atlas…';
    try{
      if(i===0){prepareArt();drawFormation();}
      else{
        loading??=drift();
        const frame=(await loading)[i===1?40:i===2?13:0];
        if(i===3)empire??=await requestData('assets/history-250-bce.geojson');
        if(current!==version)return;
        prepareArt();
        drawMap(i,frame,i===3?empire.features.find(f=>Number(f.id)===37).geometry:null);
      }
      caption.textContent=description;
      if(!reducedMotion.matches){
        const timing={duration:320,easing:'cubic-bezier(.22,.65,.25,1)'};
        fade=previousArt.animate([{opacity:1},{opacity:0}],timing);
        fade.onfinish=event=>{if(event.target===fade)fade=null;};
        canvas.getAnimations().forEach(a=>a.cancel());
        canvas.animate([{opacity:0},{opacity:1}],timing);
      }
    }catch{
      loading=null;
      if(current===version){ctx.clearRect(0,0,1040,520);caption.textContent='Map unavailable · Open the atlas below';}
    }
  }
  function pause(){clearInterval(timer);timer=null;play.textContent='▶ Play';play.setAttribute('aria-pressed','false');}
  milestones.forEach(([label],i)=>{
    const b=document.createElement('button');b.type='button';b.textContent=label;
    b.onclick=()=>{pause();show(i);};ticks.append(b);
  });
  slider.oninput=()=>{pause();show(Number(slider.value));};
  play.onclick=()=>{
    if(timer)return pause();
    if(slider.value==='5')show(0);
    play.textContent='Ⅱ Pause';play.setAttribute('aria-pressed','true');
    timer=setInterval(()=>{show(Number(slider.value)+1);if(slider.value==='5')pause();},6500);
  };
  window.addEventListener("earth-theme-change",()=>show(Number(slider.value)));
  show(1);
}
illuminateSky();
rightNow();
const historyObserver=new IntersectionObserver(([entry])=>{
  if(entry.isIntersecting){historyObserver.disconnect();timeMachine();}
},{rootMargin:'600px'});
historyObserver.observe(document.querySelector('#time-machine'));

// Representative story anchors, in latitude / longitude order.
const storyAnchors={
  story:['Varanasi',25.32,82.97],mariana:['Challenger Deep',11.35,142.2],
  pangaea:['Central Atlantic today',0,-25],everest:['Everest',27.99,86.93],
  reef:['Great Barrier Reef',-18.29,147.7],giza:['Giza',29.98,31.14],
  canyon:['Grand Canyon',36.06,-112.14],taj:['Agra',27.18,78.04],
  stonehenge:['Stonehenge',51.18,-1.83],un:['New York',40.75,-73.97],
  nile:['Khartoum',15.61,32.51],amazon:['Manaus',-3.12,-60.02],
  yangtze:['Three Gorges Dam',30.82,111],mississippi:['Lake Itasca',47.24,-95.21],
  chhath:['Patna',25.61,85.14],sama:['Darbhanga',26.15,85.89],
  sonepur:['Sonepur',25.7,85.17],mithila:['Madhubani',26.35,86.07],
  sujani:['Muzaffarpur',26.12,85.39],fuji:['Mount Fuji',35.36,138.73],
  bahamas:['Nassau',25.04,-77.35],wwi:['Sarajevo',43.86,18.41],
  wwii:['Pearl Harbor',21.36,-157.95],petra:['Petra',30.33,35.44],
  rome:['Colosseum',41.89,12.49],athens:['Acropolis',37.97,23.73],
  angkor:['Angkor Wat',13.41,103.87],iguazu:['Iguazú Falls',-25.7,-54.44],
  'dead-sea':['Dead Sea',31.5,35.5],'earth-night':['Tokyo',35.68,139.69]
};
function revealStories(){
  const observer=new IntersectionObserver(entries=>{
    let delay=0;
    for(const entry of entries){
      if(!entry.isIntersecting||entry.intersectionRatio<.12)continue;
      const card=entry.target;
      observer.unobserve(card);
      if(reducedMotion.matches)continue;
      for(const child of card.querySelectorAll('figure,.featured-story-copy')){
        child.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'translateY(0)'}],
          {delay,duration:450,fill:'backwards',easing:'cubic-bezier(.2,.76,.25,1)'});
        delay+=75;
      }
    }
  },{threshold:[0,.12]});
  const coord=(v,pos,neg)=>Math.abs(v).toFixed(2)+'° '+(v<0?neg:pos);
  for(const card of document.querySelectorAll('.featured-story')){
    const anchor=storyAnchors[card.querySelector('h2')?.id.replace(/^featured-|-title$/g,'')];
    if(anchor){
      const [place,lat,lon]=anchor;
      const badge=document.createElement('span');
      badge.className='story-lock';
      badge.textContent=place+' · '+coord(lat,'N','S')+' / '+coord(lon,'E','W');
      card.querySelector('figure')?.append(badge);
      const globeLink=document.createElement('a');
      globeLink.href='globe.html?storyPoint='+encodeURIComponent(lon+','+lat);
      globeLink.textContent='View on globe ↗';
      globeLink.setAttribute('aria-label','View '+place+' on the 3D globe');
      globeLink.className='featured-story-source';
      card.querySelector('.featured-story-copy')?.append(globeLink);
    }
    observer.observe(card);
  }
}
revealStories();
reducedMotion.addEventListener('change',()=>{
  if(reducedMotion.matches)for(const el of document.querySelectorAll('.featured-story,.field-readings,.epoch-stage')){
    for(const animation of el.getAnimations({subtree:true}))if(animation.effect.getTiming().iterations!==Infinity)animation.finish();
  }
});
