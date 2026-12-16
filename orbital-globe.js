import {createTerrain} from './globe-terrain.js';
import {createEarthCoreGroup} from './globe-core.js';
import {mountInstruments} from './globe-instruments.js';
import {sunPositionAt} from './globe-clock.js';
import * as THREE from './vendor/three.module.min.js';

const radians = Math.PI / 180;
const axialTilt = 23.44 * radians;

// Frame the evening limb at lower right without moving the actual solar terminator.
function solarViewAt(utcMs){
  const {lon,lat}=sunPositionAt(utcMs);
  const angle=54*radians, diagonal=46*radians-axialTilt;
  const east=-Math.sin(angle)*Math.cos(diagonal);
  const north=Math.sin(angle)*Math.sin(diagonal);
  const front=Math.cos(angle);
  const declination=lat*radians;
  const longitude=lon-Math.asin(east/Math.cos(declination))/radians;
  const latitude=Math.asin(Math.sin(declination)/Math.hypot(north,front))-Math.atan2(north,front);
  return {lon:(longitude+540)%360-180,lat:latitude/radians};
}
const clamp = THREE.MathUtils.clamp;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function surfacePoint(longitude, latitude, radius = 1) {
  const lon = longitude * radians;
  const lat = latitude * radians;
  return new THREE.Vector3(
    radius * Math.cos(lat) * Math.sin(lon),
    radius * Math.sin(lat),
    radius * Math.cos(lat) * Math.cos(lon),
  );
}

function starField() {
  const positions = [];
  const colors = [];
  let seed = 8477;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < 3800; i++) {
    const point = surfacePoint(random() * 360, Math.asin(random() * 2 - 1) / radians, 25 + random() * 55);
    positions.push(point.x, point.y, point.z);
    const brightness = .18 + Math.pow(random(), 2.2) * .8;
    colors.push(brightness * .79, brightness * .87, brightness);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 1.35, sizeAttenuation: false, vertexColors: true, depthWrite: false,
  }));
}

function boundaryGeometry(polygons, radius, maxStep = .8 * radians) {
  const vertices = [];
  for (const polygon of polygons) {
    for (const ring of polygon) {
      const points = ring.map(([longitude, latitude]) => surfacePoint(longitude, latitude, radius));
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const steps = Math.max(1, Math.ceil(a.angleTo(b) / maxStep));
        let previous = a;
        for (let j = 1; j <= steps; j++) {
          const next = a.clone().lerp(b, j / steps).normalize().multiplyScalar(radius);
          vertices.push(...previous.toArray(), ...next.toArray());
          previous = next;
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  return geometry;
}

function cloudFallbackTexture() {
  const width = 256, height = 128, canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(width, height);
  const hash = (x, y) => {
    let n = (x * 374761393 + y * 668265263) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const wrap = (v, p) => ((v % p) + p) % p;
  const noise = (x, y, px, py) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(wrap(x0, px), wrap(y0, py)), b = hash(wrap(x0 + 1, px), wrap(y0, py));
    const c = hash(wrap(x0, px), wrap(y0 + 1, py)), d = hash(wrap(x0 + 1, px), wrap(y0 + 1, py));
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0, amp = .5;
      for (let o = 0; o < 4; o++) {
        const px = 4 << o, py = 2 << o;
        sum += noise(x / width * px, y / height * py, px, py) * amp;
        amp *= .5;
      }
      const t = clamp((sum / .9375 - .46) / .26, 0, 1), v = t * t * (3 - 2 * t);
      const i = (y * width + x) * 4;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = Math.round(v * 255);
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

export function createOrbitalGlobe(host, utcNow, onManualView) {
  const renderer = new THREE.WebGLRenderer({antialias: true, alpha: false});
  renderer.setPixelRatio(Math.min(matchMedia("(pointer:coarse)").matches ? 1.25 : 1.5, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .91;
  const poster = host.querySelector('#globe-poster');
  host.append(renderer.domElement);

  const lifecycle = new AbortController();
  const signal = lifecycle.signal;
  let disposed = false, raf = 0;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  function updateSpaceBackground() {
    scene.background.set(document.documentElement.dataset.theme === 'dark' ? '#000000' : '#030712');
  }
  updateSpaceBackground();
  window.addEventListener('earth-theme-change', updateSpaceBackground, {signal});
  scene.add(starField());
  const camera = new THREE.PerspectiveCamera(43, 1, .008, 100);
  const ray = new THREE.Raycaster();
  const surface = new THREE.Sphere(new THREE.Vector3(), 1);
  const sphere = new THREE.SphereGeometry(1, 128, 88);
  sphere.rotateY(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({color:'#7298bd', roughness:.94, metalness:0});
  const earth = new THREE.Mesh(sphere, material);
  scene.add(earth);
  const detailMaterial = new THREE.MeshStandardMaterial({
    color:'#7298bd', roughness:.94, metalness:0, transparent:true, opacity:0, depthWrite:false,
  });
  const detailEarth = new THREE.Mesh(sphere, detailMaterial);
  detailEarth.scale.setScalar(1.0006);
  detailEarth.visible = false;
  scene.add(detailEarth);
  const loader = new THREE.TextureLoader();
  let dirty = true;
  const terrain=createTerrain(scene,host,()=>{dirty=true;},enhanceEarth);
  const minRadius=1.00016;
  let baseReady = false;
  let detailStarted = false;
  let detailTexture;
  let detailBound = false;
  let detailFade = 0;
  let detailTimer;
  const detailTasks = [];

  function cameraBusy(){
    return animation || pointers.size || Math.abs(zoomTarget-view.radius)>.0000001;
  }
  function scheduleDetails() {
    if (detailStarted || disposed) return;
    clearTimeout(detailTimer);
    detailTimer = setTimeout(() => {
      if (disposed || detailStarted) return;
      if (!inViewport || host.hidden || document.hidden) return;
      if (!baseReady || cameraBusy()) { scheduleDetails(); return; }
      loadDetails();
    }, 400);
  }

  loader.load('./assets/globe-day-preview.webp', texture => {
    if (disposed) { texture.dispose(); return; }
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
    material.color.set('#ffffff');
    material.map = texture;
    detailMaterial.color.set('#ffffff');
    detailMaterial.map = texture;
    material.needsUpdate = true;
    detailMaterial.needsUpdate = true;
    baseReady = true;
    detailEarth.visible = !translucent;
    dirty = true;
    scheduleDetails();
  }, undefined, scheduleDetails);

  function loadDetails() {
    if (detailStarted || disposed) return;
    detailStarted = true;
    loader.load('./assets/globe-day.webp', texture => {
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      detailTexture = texture;
      dirty = true;
    });
    loader.load('./assets/globe-night.webp', texture => {
      if (disposed) { texture.dispose(); return; }
      detailTasks.push({texture, apply() {
        texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        texture.wrapS=THREE.RepeatWrapping;
        nightAtlas.value=texture;
        dirty = true;
      }});
      dirty = true;
    });
    loader.load('./assets/globe-elevation.webp', texture => {
      if (disposed) { texture.dispose(); return; }
      detailTasks.push({texture, apply() {
        texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        for (const mat of [material, detailMaterial]) {
          mat.bumpMap = texture;
          mat.bumpScale = .05;
          mat.needsUpdate = true;
        }
        dirty = true;
      }});
      dirty = true;
    });
  }

  const cloudGeometry = new THREE.SphereGeometry(1.012,64,48);
  cloudGeometry.rotateY(-Math.PI/2);
  const fallbackClouds = cloudFallbackTexture();
  fallbackClouds.anisotropy = Math.min(4,renderer.capabilities.getMaxAnisotropy());
  const cloudMaterial = new THREE.MeshLambertMaterial({
    color:'#ffffff',alphaMap:fallbackClouds,emissive:'#40516b',emissiveIntensity:.12,transparent:true,depthWrite:false,opacity:.85,
  });
  const clouds = new THREE.Mesh(cloudGeometry,cloudMaterial);
  let cloudsEnabled = true;
  let cloudHistory = false;
  const cloudPhase = {value:-1};
  let translucent = false;
  const overlayFrames = new Map();
  clouds.visible = true;
  scene.add(clouds);
  scene.add(new THREE.AmbientLight('#829cc9', .055));
  const sun = new THREE.DirectionalLight('#fffaf2', 2.2);
  scene.add(sun);
  const nightAtlas={value:null},lighting={value:1};
  const lightControl=document.createElement('label');
  lightControl.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 2px;font-size:.8rem;cursor:pointer';
  lightControl.innerHTML=`<style>
    #solar-lighting{appearance:none;position:relative;width:36px;height:20px;margin:0;border:1px solid currentColor;border-radius:20px;color:var(--ink);background:var(--surface);cursor:pointer}
    #solar-lighting:checked{background:var(--site-button);color:var(--site-button-text)}
    #solar-lighting::after{content:"";display:block;position:absolute;inset:2px auto auto 2px;width:14px;height:14px;border-radius:50%;background:currentColor}
    #solar-lighting:checked::after{transform:translateX(16px)}
    @media(prefers-reduced-motion:no-preference){#solar-lighting::after{transition:transform .16s ease}}
  </style>Day/Night Lighting <input id="solar-lighting" type="checkbox" role="switch" checked>`;
  document.querySelector('.globe-rotation-buttons').after(lightControl);
  lightControl.addEventListener('change',event=>{
    lighting.value=Number(event.target.checked);
    dirty=true;
  },{signal});
  cloudMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uLighting=lighting;
    shader.uniforms.cloudPhase = cloudPhase;
    shader.uniforms.cloudSunDir = { value: sun.position };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCloudWorldPos;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvCloudWorldPos = mat3(modelMatrix) * position;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 cloudSunDir;\nuniform float cloudPhase; uniform float uLighting;\nvarying vec3 vCloudWorldPos;',
      )
      .replace(
        '#include <alphamap_fragment>',
        `// Crossfade two short passes to keep the NOAA field geographically anchored.
        if (cloudPhase < 0.0) {
          diffuseColor.a *= texture2D(alphaMap, vAlphaMapUv).g;
        } else {
          float a = cloudPhase;
          float b = fract(a + 0.5);
          vec2 drift = vec2(0.0036 * sin(3.141593 * vAlphaMapUv.y), 0.0);
          vec2 uvA = vAlphaMapUv - drift * (a - 0.5);
          vec2 uvB = vAlphaMapUv - drift * (b - 0.5);
          uvA.x = fract(uvA.x);
          uvB.x = fract(uvB.x);
          diffuseColor.a *= mix(texture2D(alphaMap, uvA).g, texture2D(alphaMap, uvB).g,
                                abs(2.0 * a - 1.0));
        }
        float cloudSun = dot(normalize(vCloudWorldPos), normalize(cloudSunDir));
        diffuseColor.a *= mix(1.0, mix(0.24, 1.0, smoothstep(-0.18, 0.15, cloudSun)), uLighting);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float cloudEmissiveSun = dot(normalize(vCloudWorldPos), normalize(cloudSunDir));
        totalEmissiveRadiance *= smoothstep(-0.26, 0.16, cloudEmissiveSun);`
      )
      .replace('#include <opaque_fragment>', `
        outgoingLight = mix(vec3(0.92,0.96,1.0),outgoingLight,uLighting);
        #include <opaque_fragment>`,
      );
  };
  const visualMode={value:0};
  function enhanceEarth(mat) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uVisualMode=visualMode;
    shader.uniforms.uLighting=lighting;
    shader.uniforms.nightAtlas=nightAtlas;
    shader.uniforms.citySunDirection = {value:sun.position};
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 citySurface;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ncitySurface = mat3(modelMatrix) * position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uVisualMode; uniform float uLighting; uniform sampler2D nightAtlas; uniform vec3 citySunDirection;\nvarying vec3 citySurface;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 ground = diffuseColor.rgb;
        float water = smoothstep(0.025, 0.16, ground.b - ground.r) *
          (1.0 - smoothstep(0.12, 0.34, ground.r));
        vec3 naturalColor = mix(ground, ground * vec3(0.45, 0.62, 0.92), water);

        // Mode 1: Black Marble (Night Lights)
        vec3 nightBase = mix(ground * vec3(0.12, 0.15, 0.24), ground * vec3(0.05, 0.08, 0.18), water);

        // Mode 2: NOAA / Topographic Relief
        float luma = dot(ground, vec3(0.299, 0.587, 0.114));
        vec3 reliefLand = mix(vec3(0.18, 0.30, 0.24), vec3(0.86, 0.78, 0.66), smoothstep(0.15, 0.72, luma));
        vec3 reliefOcean = ground * vec3(0.26, 0.36, 0.64);
        vec3 reliefColor = mix(reliefLand, reliefOcean, water);

        float isNightMode = 1.0 - step(0.5, abs(uVisualMode - 1.0));
        float isReliefMode = 1.0 - step(0.5, abs(uVisualMode - 2.0));

        diffuseColor.rgb = mix(naturalColor, nightBase, isNightMode);
        diffuseColor.rgb = mix(diffuseColor.rgb, reliefColor, isReliefMode);`)
      .replace('#include <opaque_fragment>', `
        // A radial normal keeps the terminator independent of terrain slope and tile UVs.
        vec3 radial = normalize(citySurface);
        float altitude = dot(radial,normalize(citySunDirection));
        float day = smoothstep(-0.105,0.105,altitude);
        float dusk = 1.0-smoothstep(0.0,0.18,abs(altitude));
        vec2 atlasUV = vec2(0.5+atan(radial.x,radial.z)/6.2831853,
                            0.5+asin(clamp(radial.y,-1.0,1.0))/3.14159265);
        vec3 cities = texture2D(nightAtlas,atlasUV).rgb * vec3(1.18,0.85,0.48);
        float night = 1.0-smoothstep(-0.14,0.01,altitude);
        float preset = 1.0-step(0.5,abs(uVisualMode-1.0));
        vec3 twilight = vec3(0.115,0.047,0.015)*dusk*dusk;
        vec3 lit = outgoingLight*day + diffuseColor.rgb*(mix(vec3(0.018,0.034,0.075),vec3(0.13),day)+twilight);
        lit += cities * mix(night,1.45,preset);
        float slope = max(0.0,dot(normal,normalize(vec3(-0.35,0.45,0.82))));
        vec3 inspection = diffuseColor.rgb*(0.64+0.52*slope);
        outgoingLight = mix(inspection,lit,uLighting);
        #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec3 terrain = diffuseColor.rgb;
        float oceanMask = smoothstep(0.025, 0.16, terrain.b - terrain.r) *
          (1.0 - smoothstep(0.12, 0.34, terrain.r));
        roughnessFactor = mix(0.94, 0.16, oceanMask);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        vec3 sea = diffuseColor.rgb;
        float seaMask = smoothstep(0.025, 0.16, sea.b - sea.r) *
          (1.0 - smoothstep(0.12, 0.34, sea.r));
        metalnessFactor = mix(0.0, 0.08, seaMask);`);
  };
  }
  enhanceEarth(material);
  enhanceEarth(detailMaterial);
  const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(1.02,64,48),new THREE.ShaderMaterial({
    side:THREE.BackSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
    uniforms:{sunDirection:{value:sun.position},uIntensity:{value:1},uLighting:lighting},
    vertexShader:`uniform vec3 sunDirection;
      varying vec3 vNormal; varying vec3 vView; varying float vSun;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.0);
        vec3 worldNormal=normalize(mat3(modelMatrix)*normal);
        vNormal=normalize(normalMatrix*normal);
        vView=normalize(-p.xyz);
        vSun=dot(worldNormal,normalize(sunDirection));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`uniform float uIntensity; uniform float uLighting;
      varying vec3 vNormal; varying vec3 vView; varying float vSun;
      void main(){
        float fresnel=pow(clamp(1.0-abs(dot(normalize(vNormal),normalize(vView))),0.0,1.0),3.2);
        float mu=mix(1.0,vSun,uLighting);
        float daylight=smoothstep(-0.14,0.32,mu);
        float sunset=1.0-smoothstep(0.0,0.19,abs(mu));
        vec3 sky=mix(vec3(0.12,0.22,0.55),vec3(0.29,0.74,1.0),daylight);
        sky=mix(sky,vec3(1.0,0.47,0.19),sunset*sunset);
        float alpha=fresnel*(0.055+0.52*daylight+0.28*sunset)*uIntensity;
        gl_FragColor=vec4(sky,alpha);
      }`,
  }));
  scene.add(atmosphere);
  const border = new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#b6f7ff'}));
  border.visible = false;
  scene.add(border);
  const worldBorders = new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({
    color:'#dff4ff', transparent:true, opacity:.32, depthWrite:false, toneMapped:false,
  }));
  worldBorders.visible = false;
  worldBorders.renderOrder = 1;
  scene.add(worldBorders);
  const stateBorders = new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({
    color:'#f4e9c8', transparent:true, depthWrite:false, toneMapped:false,
  }));
  stateBorders.visible = false;
  stateBorders.renderOrder = 2;
  scene.add(stateBorders);
  const countryLabelLayer = document.createElement('div');
  countryLabelLayer.className = 'globe-country-labels';
  countryLabelLayer.setAttribute('aria-hidden','true');
  host.append(countryLabelLayer);
  const stateLabelLayer = document.createElement('div');
  stateLabelLayer.className = 'globe-state-labels';
  stateLabelLayer.setAttribute('aria-hidden','true');
  host.append(stateLabelLayer);
  let countryLabels = [];
  let activeCountryId = '';
  let stateLabels = [];
  let externalStateRows = false;
  let indiaRows;
  let indiaTried = false;
  const projected = new THREE.Vector3();
  const cameraDirection = new THREE.Vector3();

  function largestRing(polygons) {
    let best;
    for (const polygon of polygons) for (const ring of polygon) {
      if (ring?.length && (!best || ring.length > best.length)) best = ring;
    }
    return best;
  }

  function ringCenter(ring) {
    let area = 0, x = 0, y = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x0, y0] = ring[j], [x1, y1] = ring[i];
      const f = x0 * y1 - x1 * y0;
      area += f;
      x += (x0 + x1) * f;
      y += (y0 + y1) * f;
    }
    if (!area) return ring[0];
    return [x / (3 * area), y / (3 * area)];
  }

  function applyStateRows(rows) {
    stateBorders.geometry.dispose();
    stateLabelLayer.replaceChildren();
    stateLabels = [];
    stateBorders.geometry = rows.length
      ? boundaryGeometry(rows.flatMap(([, , , polygons]) => polygons), 1.0015)
      : new THREE.BufferGeometry();
    for (const [, name, , polygons] of rows) {
      const ring = largestRing(polygons);
      if (!ring) continue;
      const [lon, lat] = ringCenter(ring);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      const point = surfacePoint(lon, lat, 1.004);
      const el = document.createElement('span');
      el.className = 'globe-state-label';
      el.textContent = name;
      el.style.display = 'none';
      stateLabelLayer.append(el);
      stateLabels.push({el, point, normal: point.clone().normalize(), minor: /Dadra|Puducherry|Lakshadweep|Chandigarh|Andaman|Delhi/.test(name)});
    }
    stateLabelLayer.style.opacity = '0';
    dirty = true;
  }

  function nearIndia() {
    return view.lat > 4 && view.lat < 37 && view.lon > 64 && view.lon < 100;
  }

  function ensureIndiaStates() {
    if (indiaTried || disposed) return;
    indiaTried = true;
    fetch('./assets/state-boundaries/IN.json', {signal})
      .then(response => { if (!response.ok) throw new Error('India states unavailable'); return response.json(); })
      .then(rows => {
        indiaRows = rows;
        if (!externalStateRows) applyStateRows(rows);
      })
      .catch(() => {});
  }

  function updateCountryLabels(opacity) {
    if (opacity <= .001 || !countryLabels.length) {
      if (countryLabelLayer.style.opacity !== '0') countryLabelLayer.style.opacity = '0';
      return;
    }
    const width = renderer.domElement.clientWidth, height = renderer.domElement.clientHeight;
    cameraDirection.copy(camera.position).normalize();
    countryLabelLayer.style.opacity = String(opacity);
    const placed = [];
    const ordered = activeCountryId
      ? [...countryLabels].sort((a,b) => (b.id === activeCountryId) - (a.id === activeCountryId))
      : countryLabels;
    for (const label of ordered) {
      const selected = label.id === activeCountryId;
      const facing = label.normal.dot(cameraDirection);
      if (facing < (selected ? 0 : .22) || (!selected && label.minor && view.radius >= 2.6)) {
        if (label.el.style.display !== 'none') label.el.style.display = 'none';
        continue;
      }
      projected.copy(label.point).project(camera);
      if (projected.z > 1 || Math.abs(projected.x) > 1.02 || Math.abs(projected.y) > 1.02) {
        if (label.el.style.display !== 'none') label.el.style.display = 'none';
        continue;
      }
      const x = (projected.x * .5 + .5) * width, y = (-projected.y * .5 + .5) * height;
      const halfW = label.halfWidth + 4, halfH = 7;
      if (!selected && placed.some(box => Math.abs(box.x - x) < box.w + halfW && Math.abs(box.y - y) < box.h + halfH)) {
        if (label.el.style.display !== 'none') label.el.style.display = 'none';
        continue;
      }
      placed.push({x, y, w:halfW, h:halfH});
      label.el.style.display = '';
      label.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%,-50%)`;
    }
  }

  function updateStateLabels(opacity) {
    if (opacity <= .001 || !stateLabels.length) {
      if (stateLabelLayer.style.opacity !== '0') stateLabelLayer.style.opacity = '0';
      return;
    }
    const width = renderer.domElement.clientWidth, height = renderer.domElement.clientHeight;
    cameraDirection.copy(camera.position).normalize();
    stateLabelLayer.style.opacity = String(opacity);
    const fontSize = clamp(8 + (1.65 - view.radius) * 9, 8, 15);
    const minorOpacity = 1 - THREE.MathUtils.smoothstep(view.radius,1.25,1.4);
    for (const label of stateLabels) {
      const labelOpacity = label.minor ? minorOpacity : 1;
      if (labelOpacity <= .001 || label.normal.dot(cameraDirection) < .18) {
        if (label.el.style.display !== 'none') label.el.style.display = 'none';
        continue;
      }
      projected.copy(label.point).project(camera);
      if (projected.z > 1 || Math.abs(projected.x) > 1.02 || Math.abs(projected.y) > 1.02) {
        if (label.el.style.display !== 'none') label.el.style.display = 'none';
        continue;
      }
      label.el.style.display = '';
      label.el.style.opacity = label.minor ? labelOpacity.toFixed(3) : '';
      label.el.style.fontSize = fontSize.toFixed(1) + 'px';
      label.el.style.transform = `translate(${((projected.x * .5 + .5) * width).toFixed(1)}px, ${((-projected.y * .5 + .5) * height).toFixed(1)}px) translate(-50%,-50%)`;
    }
  }

  const view = {...solarViewAt(utcNow()),radius:3.2};
  let framingOverview = true;
  let animation;
  let rotationMode = null;
  let rotationAnchor;
  let hoverZoom = false;
  let lastRotationFrame = 0;
  let sunlightSecond;
  let showingBorder;
  const pointers = new Map();
  const temp = new THREE.Vector3();
  let pinch = 0;
  let manualTravel = 0;
  const dampingFactor = .07;
  let zoomTarget = view.radius;
  const dragVelocity = {lon:0, lat:0};
  let lastDragTime = 0;
  let lastFrameTime = 0;

  function fitDistance() {
    const halfAngle = Math.atan(Math.tan(camera.fov*radians/2)*Math.min(1,camera.aspect)*.85);
    return 1.02/Math.sin(halfAngle);
  }

  function resize() {
    if (!host.clientWidth || !host.clientHeight) return;
    renderer.setSize(host.clientWidth, host.clientHeight);
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    if (framingOverview && !animation) {
      view.radius = fitDistance();
      zoomTarget = view.radius;
    }
    dirty = true;
  }

  let tilt=0, tiltTarget=0;
  function aim() {
    const altitude=view.radius-1;
    const near=clamp(altitude*.04,.000005,.008);
    if(camera.near!==near){camera.near=near;camera.updateProjectionMatrix();}
    const deep=1-THREE.MathUtils.smoothstep(altitude,.02,.3);
    const ground=1+deep*terrain.height(view.lon,view.lat);
    surface.radius=ground;
    const radius=ground+altitude;

    if(tilt>0){
      const normal=surfacePoint(view.lon,view.lat);
      const north=surfacePoint(view.lon,view.lat+90);
      const target=normal.clone().multiplyScalar(THREE.MathUtils.lerp(.94*tilt/56,ground,deep));
      const offset=normal.clone().multiplyScalar(Math.cos(tilt*radians)).addScaledVector(north,-Math.sin(tilt*radians));
      camera.position.copy(target).addScaledVector(offset,radius-target.length());
      camera.up.copy(north).lerp(normal,tilt/56*.72).normalize();
      camera.lookAt(target);
      camera.rotateZ(axialTilt*Math.max(0,1-tilt/42));
      camera.updateMatrixWorld();
      return;
    }
    camera.up.set(0,1,0);
    camera.position.copy(surfacePoint(view.lon,view.lat,radius));
    camera.lookAt(0,0,0);
    // Tilt the view while keeping sunlight and geographic coordinates in the same frame.
    camera.rotateZ(axialTilt);
    camera.updateMatrixWorld();
  }

  function updateSunlight(utcMs) {
    const time=instruments.solarTime ?? utcMs;
    const second=Math.floor(time/1000);
    if(second===sunlightSecond)return;
    sunlightSecond=second;
    const {lon,lat}=sunPositionAt(time);
    sun.position.copy(surfacePoint(lon,lat));
    dirty = true;
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();
  aim();

  function stop() {
    dragVelocity.lon = dragVelocity.lat = 0;
    if (!animation) return;
    animation.done(false);
    animation = undefined;
  }

  function zoomBy(factor){
    if(rotationMode==='real'||rotationMode==='auto')onManualView();
    stop();
    framingOverview=false;
    zoomTarget=clamp(1+(zoomTarget-1)*factor,minRadius,Math.max(6,fitDistance()*1.5));
    dirty=true;
  }

  function makePulse(color,period,extent){
    const ring=new THREE.Mesh(new THREE.RingGeometry(.86,1,64),
      new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false}));
    ring.visible=false;
    ring.renderOrder=5;
    scene.add(ring);
    let start=0;
    return {
      place(point){
        ring.visible=Boolean(point);
        if(point){
          ring.position.copy(surfacePoint(point[0],point[1]));
          ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),ring.position);
          ring.position.multiplyScalar(1.009);
          start=performance.now();
        }
        dirty=true;
      },
      tick(time){
        if(!ring.visible)return;
        const t=reducedMotion.matches?0:Math.max(0,time-start)%period/period;
        ring.scale.setScalar(.013+extent*t);
        ring.material.opacity=.96*(1-t*t);
        if(!reducedMotion.matches)dirty=true;
      }
    };
  }
  const arrival=makePulse(0xa6ffea,1800,.029),epicenter=makePulse(0xff925a,2300,.083);
  let inViewport=true, nextReport=0;
  async function refreshEpicenter(){
    if(document.hidden||!inViewport||Date.now()<nextReport)return;
    nextReport=Date.now()+300000;
    try{
      const response=await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson',{signal});
      const feed=await response.json();
      const latest=feed.features.filter(f=>Number.isFinite(f.properties.mag)&&f.properties.time>Date.now()-3600000)
        .sort((a,b)=>b.properties.time-a.properties.time)[0];
      if(!disposed)epicenter.place(latest?.geometry?.coordinates);
    }catch{if(!disposed)epicenter.place(null);}
  }
  const viewport=new IntersectionObserver(([entry])=>{
    inViewport=entry.isIntersecting;
    if(inViewport){
      dirty=true;
      rotationAnchor=undefined;
      refreshEpicenter();
      if(baseReady)scheduleDetails();
    }
  });
  viewport.observe(host);
  const reports=setInterval(refreshEpicenter,60000);
  document.addEventListener('visibilitychange',refreshEpicenter,{signal});
  reducedMotion.addEventListener('change',()=>{dirty=true;},{signal});

  function fly(point, radius, duration, signal, overview = false) {
    stop();
    framingOverview = overview;
    if (signal?.aborted) return Promise.resolve(false);
    const [lon,lat] = point;
    const target = {lon:view.lon + (((lon-view.lon+540)%360+360)%360)-180,lat:clamp(lat,-86,86),radius};
    zoomTarget = radius;
    const destination=signal && !overview && radius>2 ? point : null;
    if(destination||overview||radius<1.2)arrival.place(null);
    if (reducedMotion.matches || !inViewport) {
      if(destination)arrival.place(destination);
      Object.assign(view,target);
      dirty = true;
      aim();
      return Promise.resolve(true);
    }
    return new Promise(done => {
      const lift=destination ? .18+.8*Math.min(1,Math.hypot(target.lon-view.lon,target.lat-view.lat)/180) : 0;
      animation = {start:performance.now(), from:{...view}, target,duration,done,signal,destination,lift};
    });
  }

  const earthCore=createEarthCoreGroup();
  scene.add(earthCore.group);
  function applySurface(){
    const on=translucent||visualMode.value===3;
    earthCore.group.visible=on;
    detailEarth.visible = baseReady && !on;
    material.transparent = on;
    material.opacity = on ? .35 : 1;
    material.depthWrite = !on;
    material.needsUpdate = true;
    clouds.visible = visualMode.value<2 && cloudsEnabled && Boolean(cloudMaterial.alphaMap) && !on;
    atmosphere.material.uniforms.uIntensity.value = on ? .3 : visualMode.value===1 ? .65 : 1;
    dirty = true;
  }
  const instruments = mountInstruments({host,scene,material,signal,utcNow,pointAt,surfacePoint,view,
    getDay:()=>detailTexture||material.map,getCloud:()=>cloudsEnabled?cloudMaterial.alphaMap:null,
    appearance(mode){
      visualMode.value=mode;
      applySurface();
    },
    navigate(action){
      if(action==='Tilt')tiltTarget=tiltTarget?0:42;
      else if(action==='Reset'){
        tiltTarget=0;
        fly([view.lon,view.lat],fitDistance(),550,undefined,true);
      }else{
        zoomBy(action==='+' ? .5 : 2);
      }
    },
    invalidate:()=>{dirty=true;sunlightSecond=undefined;}});
  function frame(time) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    if ((!inViewport && !animation) || host.hidden || document.hidden || !baseReady) return;
    const dt = lastFrameTime ? Math.min(50, time - lastFrameTime) : 16.67;
    lastFrameTime = time;
    const utcMs = utcNow();
    const section = instruments.section(dt,camera,renderer);
    stateLabelLayer.hidden = section;
    countryLabelLayer.hidden = section || !host.hasAttribute('data-country-labels');
    if (section) { terrain.update(camera,view,false,time);dirty = true; return; }
    if (instruments.tick(time)) dirty = true;
    if(earthCore.group.visible){earthCore.update(time/1000);dirty=true;}
    if(tilt!==tiltTarget){
      tilt=reducedMotion.matches||Math.abs(tiltTarget-tilt)<.05?tiltTarget:THREE.MathUtils.damp(tilt,tiltTarget,7.5,dt/1000);
      dirty=true;
    }
    const spinning = (rotationMode === 'real' || rotationMode === 'auto') && !pointers.size;
    if (animation?.signal?.aborted) stop();
    if (animation) {
      rotationAnchor = undefined;
      const {start,from,target,duration,done,destination,lift} = animation;
      const t = !inViewport || reducedMotion.matches ? 1 : clamp((time-start)/duration,0,1);
      const eased = destination ? t*t*(3-2*t) : 1 - Math.pow(1 - t,3);
      zoomTarget = target.radius;
      view.lon = THREE.MathUtils.lerp(from.lon,target.lon,eased);
      view.lat = THREE.MathUtils.lerp(from.lat,target.lat,eased);
      const deepFlight=Math.min(from.radius,target.radius)<1.08;
      const origin=deepFlight?1:0;
      view.radius = origin+Math.exp(THREE.MathUtils.lerp(Math.log(from.radius-origin),Math.log(target.radius-origin),eased))+lift*Math.sin(Math.PI*eased);
      dirty = true;
      if (t >= 1) {
        animation = undefined;
        if(destination)arrival.place(destination);
        done(true);
      }
    } else if (!spinning) {
      rotationAnchor = undefined;
    } else if (rotationMode === 'real') {
      if (time - lastRotationFrame >= 1000) {
        Object.assign(view,solarViewAt(utcMs));
        lastRotationFrame = time;
        dirty = true;
      }
    } else if (rotationAnchor === undefined) {
      rotationAnchor = time;
      lastRotationFrame = time;
    } else if (time - lastRotationFrame >= 32) {
      const elapsed = time - rotationAnchor;
      view.lon = (view.lon - elapsed * .005) % 360;
      rotationAnchor = time;
      lastRotationFrame = time;
      dirty = true;
    }
    if (!animation) {
      if (pointers.size === 0 && !reducedMotion.matches && (dragVelocity.lon || dragVelocity.lat)) {
        const frameScale = dt / 16.67;
        if (Math.hypot(dragVelocity.lon,dragVelocity.lat) > .003*(view.radius-1)) {
          view.lon += dragVelocity.lon * frameScale;
          view.lat = clamp(view.lat + dragVelocity.lat * frameScale,-86,86);
          const decay = Math.pow(1 - dampingFactor,frameScale);
          dragVelocity.lon *= decay;
          dragVelocity.lat *= decay;
          dirty = true;
        } else {
          dragVelocity.lon = dragVelocity.lat = 0;
        }
      }
      if (Math.abs(zoomTarget - view.radius) > .0000001) {
        if (reducedMotion.matches) {
          view.radius = zoomTarget;
        } else {
          const k = 1 - Math.pow(1 - dampingFactor,dt / 16.67);
          view.radius += (zoomTarget - view.radius) * k;
          if (Math.abs(zoomTarget - view.radius) <= .0000001) view.radius = zoomTarget;
        }
        dirty = true;
      }
    }
    updateSunlight(utcMs);
    if (clouds.visible && !cloudHistory && !reducedMotion.matches) {
      if (cloudMaterial.alphaMap === fallbackClouds) {
        clouds.rotation.y = (clouds.rotation.y + dt * .000009) % (Math.PI * 2);
      } else {
        cloudPhase.value = (Math.max(0,cloudPhase.value) + dt / 3200) % 1;
      }
      dirty = true;
    } else if (cloudPhase.value >= 0) {
      cloudPhase.value = -1;
      dirty = true;
    }
    if (overlayFrames.size) {
      for (const fn of overlayFrames.values()) fn(time);
      dirty = true;
    }
    if (!cameraBusy()) {
      if (detailTasks.length) detailTasks.shift().apply();
      if (detailTexture && detailFade < 1) {
        if (!detailBound) {
          detailMaterial.map = detailTexture;
          detailBound = true;
        }
        detailFade = Math.min(1,detailFade + dt / 550);
        detailMaterial.opacity = detailFade;
        if (detailFade >= 1) {
          detailMaterial.transparent = false;
          detailMaterial.depthWrite = true;
        }
        dirty = true;
      }
    }
    if (!cameraBusy() && !externalStateRows && !indiaRows && !indiaTried) ensureIndiaStates();
    if (!cameraBusy() && !externalStateRows && indiaRows && !stateLabels.length) applyStateRows(indiaRows);
    if(!inViewport)return;
    arrival.tick(time);
    epicenter.tick(time);
    if (!dirty) return;
    aim();
    const waiting=terrain.update(camera,view,!translucent && visualMode.value===0 && !earthCore.group.visible,time);
    const stateReveal = externalStateRows
      ? 1 - THREE.MathUtils.smoothstep(view.radius,2,2.9)
      : nearIndia() ? 1 - THREE.MathUtils.smoothstep(view.radius,1.2,1.65) : 0;
    const stateOpacity = stateReveal > .001 ? .18 + .82 * stateReveal * stateReveal * stateReveal : 0;
    worldBorders.visible = instruments.borders && Boolean(worldBorders.geometry.getAttribute("position")?.count);
    stateBorders.visible = instruments.borders && stateOpacity > .001 && Boolean(stateBorders.geometry.getAttribute('position')?.count);
    stateBorders.material.opacity = stateOpacity * .82;
    updateStateLabels(stateOpacity);
    const countryOpacity = .34 + .24 * (1 - THREE.MathUtils.smoothstep(view.radius,1.5,4));
    if(!countryLabelLayer.hidden)updateCountryLabels(countryOpacity);
    renderer.render(scene,camera);
    dirty = Boolean(waiting);
    if (poster && !poster.hidden) {
      poster.hidden = true;
      scheduleDetails();
    }
  }
  raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (rotationMode === 'auto') rotationAnchor = undefined;
    if(!document.hidden && baseReady)scheduleDetails();
  }, {signal});

  function pointAt(clientX,clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ray.setFromCamera(new THREE.Vector2(2*(clientX-rect.left)/rect.width-1,1-2*(clientY-rect.top)/rect.height),camera);
    const point = ray.ray.intersectSphere(surface,temp);
    return point && [Math.atan2(point.x,point.z)/radians,Math.asin(clamp(point.y,-1,1))/radians];
  }

  function outline(country) {
    if (showingBorder === country) return;
    showingBorder = country;
    border.visible = !!country;
    dirty = true;
    if (country) {
      border.geometry.dispose();
      border.geometry = boundaryGeometry(country.polygons.map(([,polygon]) => polygon),1.003);
    }
  }

  host.addEventListener('pointerdown',event => {
    if (event.button !== 0) return;
    stop();
    host.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,[event.clientX,event.clientY]);
    rotationAnchor = undefined;
    manualTravel = 0;
    pinch = 0;
    lastDragTime = performance.now();
  }, {signal});
  host.addEventListener('pointermove',event => {
    const old = pointers.get(event.pointerId);
    if (!old) return;
    dirty = true;
    pointers.set(event.pointerId,[event.clientX,event.clientY]);
    if (pointers.size === 2) {
      const [a,b] = [...pointers.values()];
      const next = Math.hypot(a[0]-b[0],a[1]-b[1]);
      if (pinch > 0 && next > 0) {
        framingOverview = false;
        zoomBy(pinch/next);
      }
      pinch = next;
      return;
    }
    const dx = event.clientX - old[0];
    const dy = event.clientY - old[1];
    if (!dx && !dy) return;
    if (rotationMode !== 'manual') {
      manualTravel += Math.hypot(dx,dy);
      if (manualTravel <= 6) return;
      onManualView();
    }
    const sensitivity = 2*Math.tan(camera.fov*radians/2)*(view.radius-1)/(radians*host.clientHeight);
    const longitudeScale=sensitivity/Math.max(.07,Math.cos(view.lat*radians));
    view.lon -= dx * longitudeScale;
    view.lat = clamp(view.lat + dy * sensitivity,-86,86);
    if (!reducedMotion.matches) {
      const now = performance.now();
      const moveDt = Math.max(8, now - lastDragTime);
      lastDragTime = now;
      const perFrame = Math.min(3,16.67 / moveDt);
      dragVelocity.lon = -dx * longitudeScale * perFrame;
      dragVelocity.lat = dy * sensitivity * perFrame;
    }
  }, {signal});
  function release(event) {
    pointers.delete(event.pointerId);
    pinch = 0;
    if (performance.now() - lastDragTime > 90) dragVelocity.lon = dragVelocity.lat = 0;
  }
  host.addEventListener('pointerup',release,{signal});
  host.addEventListener('pointercancel',release,{signal});
  host.addEventListener('lostpointercapture',release,{signal});
  host.addEventListener('wheel',event => {
    event.preventDefault();
    const pixels=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?host.clientHeight:1);
    zoomBy(Math.exp(clamp(pixels*.002,-.85,.85)));
  },{passive:false,signal});
  host.addEventListener('keydown',event => {
    const moves = {ArrowLeft:[-8,0],ArrowRight:[8,0],ArrowUp:[0,8],ArrowDown:[0,-8]};
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      if (rotationMode !== 'manual') onManualView();
      const step=Math.min(1,(view.radius-1)*.8);
      fly([view.lon+move[0]*step,view.lat+move[1]*step],view.radius,180);
    } else if (event.key === '+' || event.key === '-' || event.key === '=') {
      event.preventDefault();
      zoomBy(event.key==='-'?2:.5);
    }
  }, {signal});

  const story=new URLSearchParams(location.search).get('storyPoint')?.split(',').map(Number);
  if(story?.length===2 && Math.abs(story[0])<=180 && Math.abs(story[1])<=85){
    requestAnimationFrame(()=>{
      if(disposed)return;
      onManualView();
      fly(story,1.0035,2200,signal);
    });
  }

  return {
    pointAt,outline,fly,
    get stateBoundariesVisible() { return stateBorders.visible; },
    setActiveCountry(id = '') {
      if(!id)arrival.place(null);
      activeCountryId = id || '';
      dirty = true;
    },
    setWorldBorders(countries = []) {
      worldBorders.geometry.dispose();
      worldBorders.geometry = countries.length
        ? boundaryGeometry(countries.flatMap(country => country.polygons.map(([, polygon]) => polygon)),1.0012,1.4 * radians)
        : new THREE.BufferGeometry();
      worldBorders.visible = Boolean(worldBorders.geometry.getAttribute('position')?.count);
      countryLabelLayer.replaceChildren();
      countryLabels = [];
      const named = countries
        .filter(country => /^[\p{L}][\p{L} .'-]+$/u.test(country.name || '') && Array.isArray(country.center) && country.center.every(Number.isFinite))
        .sort((a,b) => (b.area || 0) - (a.area || 0));
      for (const country of named) {
        const point = surfacePoint(country.center[0], country.center[1], 1.004);
        const el = document.createElement('span');
        el.className = 'globe-country-label';
        el.textContent = country.name;
        el.style.display = 'none';
        countryLabelLayer.append(el);
        countryLabels.push({
          el, id: country.id, point, normal: point.clone().normalize(),
          halfWidth: country.name.length * 3.15 + 6,
          minor: !(country.area >= 15000),
        });
      }
      countryLabelLayer.style.opacity = '0';
      dirty = true;
    },
    setStateBoundaries(rows = []) {
      externalStateRows = rows.length > 0;
      applyStateRows(rows.length ? rows : indiaRows || []);
    },
    setCloudHistory(active) {
      cloudHistory=active;
      dirty=true;
    },
    setCloudVisibility(enabled) {
      cloudsEnabled = enabled;
      clouds.visible = visualMode.value<2 && enabled && Boolean(cloudMaterial.alphaMap) && !translucent;
      dirty = true;
    },
    setCloudTexture(canvas) {
      if (disposed) return;
      const texture = new THREE.CanvasTexture(canvas);
      texture.anisotropy = Math.min(4,renderer.capabilities.getMaxAnisotropy());
      cloudMaterial.alphaMap?.dispose();
      clouds.rotation.y = 0;
      cloudMaterial.alphaMap = texture;
      cloudMaterial.needsUpdate = true;
      clouds.visible = visualMode.value<2 && cloudsEnabled && !translucent;
      dirty = true;
    },
    setTranslucent(on) {
      translucent = on;
      applySurface();
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      clearTimeout(detailTimer);
      terrain.dispose();
      viewport.disconnect();
      clearInterval(reports);
      lifecycle.abort();
      resizeObserver.disconnect();
      overlayFrames.clear();
      stop();
      stateLabelLayer.remove();
      countryLabelLayer.remove();
      stateLabels = [];
      countryLabels = [];
      const seenGeometries = new Set(), seenMaterials = new Set(), seenTextures = new Set();
      const disposeTexture = texture => {
        if (texture && !seenTextures.has(texture)) { seenTextures.add(texture); texture.dispose(); }
      };
      scene.traverse(object => {
        if (object.geometry && !seenGeometries.has(object.geometry)) {
          seenGeometries.add(object.geometry);
          object.geometry.dispose();
        }
        for (const mat of Array.isArray(object.material) ? object.material : object.material ? [object.material] : []) {
          if (seenMaterials.has(mat)) continue;
          seenMaterials.add(mat);
          for (const key of ['map','emissiveMap','bumpMap','alphaMap']) disposeTexture(mat[key]);
          mat.dispose();
        }
      });
      lightControl.remove();
      disposeTexture(nightAtlas.value);
      disposeTexture(detailTexture);
      for (const task of detailTasks.splice(0)) disposeTexture(task.texture);
      renderer.dispose();
      renderer.domElement.remove();
    },
    addOverlay(object, onFrame) { scene.add(object); if (onFrame) overlayFrames.set(object, onFrame); dirty = true; },
    removeOverlay(object) { scene.remove(object); overlayFrames.delete(object); dirty = true; },
    setRotation(mode) {
      if (mode === rotationMode) return;
      rotationMode = mode;
      rotationAnchor = undefined;
      sunlightSecond = undefined;
      if (mode === 'real') {
        stop();
        Object.assign(view,solarViewAt(utcNow()));
        dirty = true;
      }
    },
    inspect(point) {
      if (hoverZoom === !!point) return;
      hoverZoom = !!point;
      if (point && rotationMode !== 'real' && rotationMode !== 'manual' && !animation && view.radius > 2.85) {
        const lonShift = ((point[0]-view.lon+540)%360)-180;
        const target = [view.lon + lonShift*.22, THREE.MathUtils.lerp(view.lat,point[1],.22)];
        fly(target,view.radius*.92,300);
      }
    },
    overview() {
      hoverZoom = false;
      outline(undefined);
      return fly([view.lon,view.lat],fitDistance(),650,undefined,true);
    },
  };
}
