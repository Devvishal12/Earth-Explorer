const seasonalColor = '#59ddff';
const equatorialColor = '#ffd478';

const currents = [
  {
    name:'Somali Current',
    summer:'Northward along Somalia',
    winter:'Southward along Somalia',
    route:[[-2,42],[1,44],[4,47],[7.5,50],[10.3,52.2]],
  },
  {
    name:'Monsoon Current',
    summer:'Eastward around Sri Lanka into the Bay of Bengal',
    winter:'Westward around Sri Lanka into the Arabian Sea',
    route:[[6.6,64],[6,70],[5,76],[4.7,81],[6.5,86],[9,90]],
  },
  {
    name:'West India Coastal Current',
    summer:'Generally southward along India’s west coast',
    winter:'Generally northward along India’s west coast',
    route:[[20.5,69.3],[17.8,71.7],[15.5,72.8],[13,73.5],[10,74.8],[7.8,76.2]],
  },
  {
    name:'South Equatorial Current',
    direction:'Generally westward in both seasons',
    route:[[-12.5,94],[-12,82],[-11.5,70],[-11.5,60],[-11.9,50]],
  },
];

export function addMonsoonCurrents(L, map) {
  const season = document.getElementById('ocean-current-season');
  const pause = document.getElementById('ocean-current-pause');
  const summary = document.getElementById('ocean-current-summary');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const layer = map && L.layerGroup().addTo(map);
  let paused = false;

  function updatePlayback() {
    map?.getContainer().classList.toggle('ocean-currents-paused', paused);
    pause.textContent = motion.matches ? 'Reduced motion enabled' : paused ? 'Play animation' : 'Pause animation';
    pause.disabled = !layer || !season.value || motion.matches;
  }

  function showSeason() {
    const choice = season.value;
    layer?.clearLayers();
    updatePlayback();
    if (!choice) {
      summary.textContent = 'Choose a season to compare surface currents.';
      return;
    }

    const descriptions = [];
    for (const current of currents) {
      const direction = current.direction || current[choice];
      descriptions.push(`${current.name} · ${direction.toLowerCase()}`);
      if (!layer) continue;

      const route = choice === 'winter' && !current.direction ? [...current.route].reverse() : current.route;
      const color = current.direction ? equatorialColor : seasonalColor;
      L.polyline(route, {
        color, weight:4, opacity:.95, dashArray:'14 10', className:'ocean-current-line',
      }).bindTooltip(`${current.name} · ${direction}`).addTo(layer);

      for (const index of [1, route.length - 2]) {
        const start = map.project(route[index], 6);
        const end = map.project(route[index + 1], 6);
        const center = start.add(end).divideBy(2);
        const angle = Math.atan2(end.y - start.y, end.x - start.x) * 180 / Math.PI;
        L.marker(map.unproject(center, 6), {
          interactive:false,
          keyboard:false,
          icon:L.divIcon({
            className:'ocean-current-arrow',
            iconSize:[26,26],
            html:`<span aria-hidden="true" style="--current-color:${color};transform:rotate(${angle}deg)">➜</span>`,
          }),
        }).addTo(layer);
      }
    }

    summary.textContent = `${layer ? '' : 'Map unavailable. '}${descriptions.join('; ')}.`;
    map?.fitBounds([[-15,40],[24,96]], {padding:[16,16], animate:!motion.matches});
  }

  season.addEventListener('change', showSeason);
  pause.addEventListener('click', () => {
    paused = !paused;
    updatePlayback();
  });
  motion.addEventListener('change', updatePlayback);
  showSeason();
}
