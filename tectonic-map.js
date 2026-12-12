import {getPlaceData} from './place-data.js';

const compass = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

function motionAt({lat, lng}, [x, y, z]) {
  // The stored rotation components are scaled by the equatorial radius.
  // Project their cross product with the local radial unit vector onto east and north.
  const phi = lat * Math.PI / 180;
  const lambda = lng * Math.PI / 180;
  const east = z * Math.cos(phi) - (x * Math.cos(lambda) + y * Math.sin(lambda)) * Math.sin(phi);
  const north = x * Math.sin(lambda) - y * Math.cos(lambda);
  const speed = Math.hypot(east, north);
  const bearing = (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
  const direction = speed < .05 ? 'Indeterminate near the rotation pole' :
    compass[Math.round(bearing / 22.5) % compass.length] + ' (' + (Math.round(bearing) % 360) + '°)';
  return {speed, direction};
}

export function addTectonicLayer(L, map) {
  const toggle = document.getElementById('geo-plates');
  const picker = document.getElementById('geo-plate-select');
  const controls = document.getElementById('geo-plate-controls');
  const status = document.getElementById('geo-plate-status');
  const credit = document.getElementById('geo-plate-credit');
  const pane = map.createPane('tectonics');
  pane.style.zIndex = '430';
  const layers = L.layerGroup();
  const popup = L.popup({maxWidth:290, className:'geo-plate-popup'});
  const plates = new Map();
  const colors = ['#a292ef', '#56bac9', '#dc8b93', '#80c89c', '#e2a06f', '#91aef5'];
  let active;
  let request;

  function inspect(code, point) {
    const plate = plates.get(code);
    if (!plate) return;
    active?.shapes.forEach(shape => shape.setStyle({fillOpacity:.25}));
    active = plate;
    plate.shapes.forEach(shape => shape.setStyle({fillOpacity:.52}));
    picker.value = code;

    const body = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = plate.name + ' Plate';
    const coords = document.createElement('p');
    const latitude = Math.abs(point.lat).toFixed(2) + '° ' + (point.lat < 0 ? 'S' : 'N');
    const longitude = Math.abs(point.lng).toFixed(2) + '° ' + (point.lng < 0 ? 'W' : 'E');
    coords.textContent = latitude + ', ' + longitude;
    const details = document.createElement('dl');
    details.className = 'geo-plate-facts';
    const {speed, direction} = motionAt(point, plate.motion.rotation);
    for (const [label, value] of [
      ['Direction', direction],
      ['Speed', speed.toFixed(1) + ' mm/year'],
      ['Reference', code === 'AF' ? 'NNR-MORVEL56 · Nubia motion estimate' : 'NNR-MORVEL56 · no net rotation'],
    ]) {
      const term = document.createElement('dt');
      const definition = document.createElement('dd');
      term.textContent = label;
      definition.textContent = value;
      details.append(term, definition);
    }
    const context = document.createElement('small');
    context.textContent = 'Estimated horizontal motion at this point. Values vary across a plate.';
    body.append(heading, coords, details, context);
    popup.setLatLng(point).setContent(body).openOn(map);
  }

  function build(data) {
    for (const [index, feature] of data.features.entries()) {
      const {Code:code, PlateName:name} = feature.properties;
      if (!plates.has(code)) plates.set(code, {name, motion:data.motion[code], shapes:[], color:colors[index % colors.length]});
      const plate = plates.get(code);
      const shape = L.geoJSON(feature, {
        pane:'tectonics',
        style:{stroke:false, fillColor:plate.color, fillOpacity:.25},
      }).on('click', event => inspect(code, event.latlng)).addTo(layers);
      const label = document.createElement('span');
      label.textContent = name + ' Plate';
      shape.bindTooltip(label, {sticky:true});
      plate.shapes.push(shape);
    }

    L.geoJSON(data.boundaries, {
      pane:'tectonics',
      interactive:false,
      style:{color:'#ffd581', weight:1.5, opacity:.95},
    }).addTo(layers);
    const ordered = [...plates].sort((a, b) => a[1].name.localeCompare(b[1].name));
    picker.append(...ordered.map(([code, plate]) => new Option(plate.name + ' Plate', code)));
    picker.disabled = false;
  }

  picker.addEventListener('change', () => {
    const plate = plates.get(picker.value);
    if (!plate) {
      popup.remove();
      active?.shapes.forEach(shape => shape.setStyle({fillOpacity:.25}));
      active = undefined;
      return;
    }
    const [lng, lat] = plate.motion.point;
    const point = L.latLng(lat, lng);
    map.setView(point, Math.max(3, Math.min(map.getZoom(), 5)));
    inspect(picker.value, point);
  });

  toggle.addEventListener('change', async () => {
    controls.hidden = !toggle.checked;
    credit.hidden = !toggle.checked;
    if (!toggle.checked) {
      popup.remove();
      layers.remove();
      active?.shapes.forEach(shape => shape.setStyle({fillOpacity:.25}));
      active = undefined;
      picker.value = '';
      return;
    }
    status.textContent = 'Loading tectonic boundaries…';
    try {
      request ??= getPlaceData('atlas-tectonics.json').then(build);
      await request;
      if (!toggle.checked) return;
      layers.addTo(map);
      status.textContent = 'Select a plate on the map or from the list to see its motion.';
    } catch {
      request = undefined;
      status.textContent = 'Tectonic boundaries could not load. Toggle the layer to retry.';
    }
  });
}
