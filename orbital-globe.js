import {solarViewAt, sunPositionAt} from './globe-clock.js';
import * as THREE from './vendor/three.module.min.js';

const radians = Math.PI / 180;
const axialTilt = 23.44 * radians;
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

function boundaryGeometry(polygons, radius) {
  const vertices = [];
  for (const polygon of polygons) {
    for (const ring of polygon) {
      const points = ring.map(([longitude, latitude]) => surfacePoint(longitude, latitude, radius));
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const steps = Math.max(1, Math.ceil(a.angleTo(b) / (.8 * radians)));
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

export function createOrbitalGlobe(host, utcNow, onManualView) {
  const renderer = new THREE.WebGLRenderer({antialias: true, alpha: false});
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .91;
  const poster = host.querySelector('#globe-poster');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  function updateSpaceBackground() {
    scene.background.set(document.documentElement.dataset.theme === 'dark' ? '#000000' : '#030712');
  }
  updateSpaceBackground();
  window.addEventListener('earth-theme-change', updateSpaceBackground);
  scene.add(starField());
  const camera = new THREE.PerspectiveCamera(43, 1, .008, 100);
  const ray = new THREE.Raycaster();
  const surface = new THREE.Sphere(new THREE.Vector3(), 1);
  const sphere = new THREE.SphereGeometry(1, 128, 88);
  sphere.rotateY(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({color:'#7298bd', roughness:1});
  const earth = new THREE.Mesh(sphere, material);
  scene.add(earth);
  const loader = new THREE.TextureLoader();
  let dirty = true;
  let baseReady = false;
  let detailStarted = false;

  function setDayTexture(texture, anisotropy) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(anisotropy,renderer.capabilities.getMaxAnisotropy());
    material.map?.dispose();
    material.color.set('#ffffff');
    material.map = texture;
    material.needsUpdate = true;
    baseReady = true;
    dirty = true;
  }

  loader.load('./assets/globe-day-preview.webp',texture => setDayTexture(texture,2),undefined,loadDetails);

  function loadDetails() {
    if (detailStarted) return;
    detailStarted = true;
    loader.load('./assets/globe-day.webp',texture => setDayTexture(texture,8));
    loader.load('./assets/globe-night.webp',texture => {
      texture.anisotropy = Math.min(4,renderer.capabilities.getMaxAnisotropy());
      material.emissiveMap = texture;
      material.emissive.set('#ffdea4');
      material.emissiveIntensity = 1.1;
      material.needsUpdate = true;
      dirty = true;
    });
    loader.load('./assets/globe-elevation.webp',texture => {
      texture.anisotropy = Math.min(4,renderer.capabilities.getMaxAnisotropy());
      material.bumpMap = texture;
      material.bumpScale = .022;
      material.needsUpdate = true;
      dirty = true;
    });

  }

  const cloudGeometry = new THREE.SphereGeometry(1.008,128,88);
  cloudGeometry.rotateY(-Math.PI/2);
  const cloudMaterial = new THREE.MeshLambertMaterial({
    color:'#ffffff',emissive:'#40516b',emissiveIntensity:.12,transparent:true,depthWrite:false,opacity:.94,
  });
  const clouds = new THREE.Mesh(cloudGeometry,cloudMaterial);
  let cloudsEnabled = false;
  let translucent = false;
  const overlayFrames = new Map();
  clouds.visible = false;
  scene.add(clouds);
  scene.add(new THREE.AmbientLight('#829cc9', .055));
  const sun = new THREE.DirectionalLight('#fffaf2', 2.2);
  scene.add(sun);
  material.onBeforeCompile = shader => {
    shader.uniforms.citySunDirection = {value:sun.position};
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 citySurface;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ncitySurface = mat3(modelMatrix) * position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 citySunDirection;\nvarying vec3 citySurface;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 ground = diffuseColor.rgb;
        float water = smoothstep(0.025, 0.16, ground.b - ground.r) *
          (1.0 - smoothstep(0.12, 0.34, ground.r));
        diffuseColor.rgb = mix(ground, ground * vec3(0.48, 0.49, 0.77), water);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float solarAltitude = dot(normalize(citySurface), normalize(citySunDirection));
        totalEmissiveRadiance *= 1.0 - smoothstep(-0.16, 0.0, solarAltitude);
        // Scattered light softens the transition before direct sunlight reaches the surface.
        float twilight = smoothstep(-0.20, 0.17, solarAltitude) *
          (1.0 - smoothstep(0.12, 0.52, solarAltitude));
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.12, 0.077, 0.059) * twilight;`);
  };
  const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(1.018,96,64),new THREE.ShaderMaterial({
    side:THREE.BackSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{sunDirection:{value:sun.position}},
    vertexShader:`uniform vec3 sunDirection;
      varying vec3 n; varying vec3 v; varying vec3 light;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.0);
        n=normalize(normalMatrix*normal);
        v=normalize(-p.xyz);
        light=mat3(viewMatrix)*sunDirection;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`varying vec3 n; varying vec3 v; varying vec3 light;
      void main(){
        vec3 normal=normalize(n);
        float rim=pow(1.0-abs(dot(normal,normalize(v))),4.0);
        float daylight=smoothstep(-0.16,0.25,dot(normal,normalize(light)));
        gl_FragColor=vec4(0.16,0.34,0.62,rim*mix(0.05,0.39,daylight));
      }`,
  }));
  scene.add(atmosphere);
  const border = new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#b6f7ff'}));
  border.visible = false;
  scene.add(border);
  const stateBorders = new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({
    color:'#f4e9c8', transparent:true, depthWrite:false, toneMapped:false,
  }));
  stateBorders.visible = false;
  stateBorders.renderOrder = 2;
  scene.add(stateBorders);

  const view = {...solarViewAt(utcNow()),radius:3.2};
  let framingOverview = true;
  let animation;
  let rotationMode = null;
  let rotationAnchor;
  let hoverZoom = false;
  let lastRotationFrame = 0;
  let sunlightSecond;
  let spinPreview;
  let manualPreview;
  let showingBorder;
  const pointers = new Map();
  const temp = new THREE.Vector3();
  let pinch = 0;
  let manualTravel = 0;

  function fitDistance() {
    const halfAngle = Math.atan(Math.tan(camera.fov*radians/2)*Math.min(1,camera.aspect)*.85);
    return 1.02/Math.sin(halfAngle);
  }

  function resize() {
    if (!host.clientWidth || !host.clientHeight) return;
    renderer.setSize(host.clientWidth, host.clientHeight);
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    if (framingOverview && !animation) view.radius = fitDistance();
    dirty = true;
  }

  function aim() {
    camera.position.copy(surfacePoint(view.lon,view.lat,view.radius));
    camera.lookAt(0,0,0);
    // Tilt the view while keeping sunlight and geographic coordinates in the same frame.
    camera.rotateZ(axialTilt);
    camera.updateMatrixWorld();
  }

  function updateSunlight(utcMs) {
    const second = Math.floor(utcMs / 1000);
    if (!spinPreview && !manualPreview && second === sunlightSecond) return;
    sunlightSecond = second;
    // Auto-spin compresses a solar day into one visual revolution.
    const simulatedElapsed = spinPreview?.elapsed || 0;
    const {lon,lat} = sunPositionAt(utcMs + simulatedElapsed * 1199);
    const t = Math.min(1,simulatedElapsed / 850);
    const offset = spinPreview ? spinPreview.offset * t * t * (3 - 2 * t) : 0;
    if (manualPreview) {
      const turn = view.lon - manualPreview.origin;
      const progress = Math.min(1,Math.abs(turn) / 26);
      const eased = progress * progress * (3 - 2 * progress);
      const position = manualPreview.startLon + turn + manualPreview.twilightShift * eased;
      sun.position.copy(surfacePoint(position,manualPreview.latitude));
    } else {
      sun.position.copy(surfacePoint(lon + offset,lat));
    }
    dirty = true;
  }

  new ResizeObserver(resize).observe(host);
  resize();
  aim();

  function stop() {
    if (!animation) return;
    animation.done(false);
    animation = undefined;
  }

  function fly(point, radius, duration, signal, overview = false) {
    stop();
    framingOverview = overview;
    if (signal?.aborted) return Promise.resolve(false);
    const [lon,lat] = point;
    const target = {lon:view.lon + (((lon-view.lon+540)%360+360)%360)-180,lat:clamp(lat,-86,86),radius};
    if (reducedMotion.matches) {
      Object.assign(view,target);
      dirty = true;
      aim();
      return Promise.resolve(true);
    }
    return new Promise(done => {
      animation = {start:performance.now(), from:{...view}, target,duration,done,signal};
    });
  }

  function frame(time) {
    requestAnimationFrame(frame);
    if (host.hidden || document.hidden || !baseReady) return;
    const utcMs = utcNow();
    const spinning = (rotationMode === 'real' || rotationMode === 'auto') && !pointers.size;
    if (animation?.signal?.aborted) stop();
    if (animation) {
      rotationAnchor = undefined;
      const {start,from,target,duration,done} = animation;
      const t = clamp((time-start)/duration,0,1);
      const eased = t*t*(3-2*t);
      view.lon = THREE.MathUtils.lerp(from.lon,target.lon,eased);
      view.lat = THREE.MathUtils.lerp(from.lat,target.lat,eased);
      view.radius = Math.exp(THREE.MathUtils.lerp(Math.log(from.radius),Math.log(target.radius),eased));
      dirty = true;
      if (t >= 1) {
        animation = undefined;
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
      spinPreview.elapsed += elapsed;
      rotationAnchor = time;
      lastRotationFrame = time;
      dirty = true;
    }
    if ((!spinPreview && !manualPreview) || dirty) updateSunlight(utcMs);
    if (overlayFrames.size) {
      for (const fn of overlayFrames.values()) fn(time);
      dirty = true;
    }
    if (!dirty) return;
    aim();
    const stateOpacity = .78 * (1 - THREE.MathUtils.smoothstep(view.radius,2.3,2.65));
    stateBorders.visible = stateOpacity > 0 && Boolean(stateBorders.geometry.getAttribute('position')?.count);
    stateBorders.material.opacity = stateOpacity;
    renderer.render(scene,camera);
    dirty = false;
    if (poster && !poster.hidden) {
      poster.hidden = true;
      setTimeout(loadDetails,700);
    }
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (rotationMode === 'auto') rotationAnchor = undefined;
  });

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
  });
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
        view.radius = clamp(1+(view.radius-1)*pinch/next,1.08,Math.max(6,fitDistance()*1.5));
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
    const sensitivity = .24 * Math.max(.2,(view.radius-1)/2);
    view.lon -= dx * sensitivity;
    view.lat = clamp(view.lat + dy * sensitivity,-86,86);
  });
  function release(event) {
    pointers.delete(event.pointerId);
    pinch = 0;
  }
  host.addEventListener('pointerup',release);
  host.addEventListener('pointercancel',release);
  host.addEventListener('lostpointercapture',release);
  host.addEventListener('wheel',event => {
    event.preventDefault();
    stop();
    framingOverview = false;
    dirty = true;
    view.radius = clamp(1+(view.radius-1)*Math.exp(event.deltaY*.001),1.08,Math.max(6,fitDistance()*1.5));
  },{passive:false});
  host.addEventListener('keydown',event => {
    const moves = {ArrowLeft:[-8,0],ArrowRight:[8,0],ArrowUp:[0,8],ArrowDown:[0,-8]};
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      if (rotationMode !== 'manual') onManualView();
      fly([view.lon+move[0],view.lat+move[1]],view.radius,180);
    } else if (event.key === '+' || event.key === '-' || event.key === '=') {
      event.preventDefault();
      fly([view.lon,view.lat],clamp(view.radius+(event.key === '-' ? .25 : -.25),1.08,Math.max(6,fitDistance()*1.5)),180);
    }
  });

  return {
    pointAt,outline,fly,
    get stateBoundariesVisible() { return stateBorders.visible; },
    setStateBoundaries(rows = []) {
      stateBorders.geometry.dispose();
      stateBorders.geometry = rows.length
        ? boundaryGeometry(rows.flatMap(([, , , polygons]) => polygons),1.0015)
        : new THREE.BufferGeometry();
      dirty = true;
    },
    setCloudVisibility(enabled) {
      cloudsEnabled = enabled;
      clouds.visible = enabled && Boolean(cloudMaterial.alphaMap) && !translucent;
      dirty = true;
    },
    setCloudTexture(canvas) {
      const texture = new THREE.CanvasTexture(canvas);
      texture.anisotropy = Math.min(4,renderer.capabilities.getMaxAnisotropy());
      cloudMaterial.alphaMap?.dispose();
      cloudMaterial.alphaMap = texture;
      cloudMaterial.needsUpdate = true;
      clouds.visible = cloudsEnabled && !translucent;
      dirty = true;
    },
    setTranslucent(on) {
      translucent = on;
      material.transparent = on;
      material.opacity = on ? .35 : 1;
      material.depthWrite = !on;
      material.needsUpdate = true;
      clouds.visible = cloudsEnabled && Boolean(cloudMaterial.alphaMap) && !on;
      dirty = true;
    },
    addOverlay(object, onFrame) { scene.add(object); if (onFrame) overlayFrames.set(object, onFrame); dirty = true; },
    removeOverlay(object) { scene.remove(object); overlayFrames.delete(object); dirty = true; },
    setRotation(mode) {
      if (mode === rotationMode) return;
      rotationMode = mode;
      rotationAnchor = undefined;
      sunlightSecond = undefined;
      if (mode === 'manual') {
        const startLon = Math.atan2(sun.position.x,sun.position.z) / radians;
        const twilightShift = ((view.lon + 78 - startLon) % 360 + 540) % 360 - 180;
        manualPreview = {origin:view.lon,startLon,latitude:Math.asin(clamp(sun.position.y,-1,1))/radians,twilightShift};
      } else {
        manualPreview = undefined;
      }
      if (mode === 'auto') {
        const start = sunPositionAt(utcNow());
        const offset = ((view.lon + 78 - start.lon) % 360 + 540) % 360 - 180;
        spinPreview = {elapsed:0,offset};
      } else {
        spinPreview = undefined;
      }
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
