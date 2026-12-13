const earth = document.getElementById('dashboard-earth');
const motionButton = document.getElementById('dashboard-motion');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

async function startEarth() {
  const THREE = await import('./vendor/three.module.min.js');
  if (reducedMotion.matches) return;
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

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(1, 80, 52),
    new THREE.MeshStandardMaterial({map:texture, roughness:1}),
  );
  planet.rotation.y = -1.15;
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
  let paused = false;
  let contextLost = false;
  let frame = 0;
  let lastTime = 0;
  const frameDuration = 1000 / 30;

  function resize() {
    if (!earth.clientWidth || !earth.clientHeight || contextLost) return;
    camera.aspect = earth.clientWidth / earth.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(earth.clientWidth, earth.clientHeight, false);
    renderer.render(scene, camera);
  }

  function tick(time) {
    const delta = lastTime ? time - lastTime : frameDuration;
    if (delta >= frameDuration) {
      planet.rotation.y += Math.min(delta, 67) * .000075;
      renderer.render(scene, camera);
      lastTime = time;
    }
    frame = requestAnimationFrame(tick);
  }

  function updateMotion() {
    const running = visible && !document.hidden && !paused && !reducedMotion.matches && !contextLost;
    if (running && !frame) frame = requestAnimationFrame(tick);
    if (!running && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
    }
    motionButton.hidden = reducedMotion.matches || contextLost;
    motionButton.textContent = paused ? 'Resume rotation' : 'Pause rotation';
  }

  earth.append(renderer.domElement);
  resize();
  earth.closest('.hero-visual').classList.add('earth-rendered');
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(earth);
  const viewObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updateMotion();
  });
  viewObserver.observe(earth);

  motionButton.addEventListener('click', () => {
    paused = !paused;
    updateMotion();
  });
  document.addEventListener('visibilitychange', updateMotion);
  reducedMotion.addEventListener('change', updateMotion);
  renderer.domElement.addEventListener('webglcontextlost', () => {
    contextLost = true;
    earth.closest('.hero-visual').classList.remove('earth-rendered');
    earth.replaceChildren();
    sizeObserver.disconnect();
    viewObserver.disconnect();
    updateMotion();
  });
  updateMotion();
}

if (!reducedMotion.matches) startEarth().catch(() => {});
