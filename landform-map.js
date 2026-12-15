import {getPlaceData} from './place-data.js';
import {isPlaceBlocked} from './site-blocks.js';

const mountains = [
  ['Mount Everest', 27.9881, 86.925, 8848.86, 'Himalayas', 'Nepal–China border', 'Mount-Everest'],
  ['K2', 35.8825, 76.5133, 8611, 'Karakoram', 'Baltoro region, Karakoram', 'K2'],
  ['Kanchenjunga', 27.7025, 88.1475, 8586, 'Himalayas', 'Sikkim, India–Nepal border', 'Kanchenjunga'],
  ['Nanda Devi', 30.3753, 79.9708, 7816, 'Garhwal Himalayas', 'Uttarakhand, India', 'Nanda-Devi'],
  ['Anamudi (Anai Peak)', 10.1697, 77.0617, 2695, 'Western Ghats', 'Kerala, India', 'Anai-Peak'],
  ['Aconcagua', -32.6532, -70.011, 6961, 'Andes', 'Mendoza, Argentina', 'Mount-Aconcagua'],
  ['Denali', 63.0695, -151.0074, 6190, 'Alaska Range', 'Alaska, United States', 'Denali'],
  ['Kilimanjaro', -3.0674, 37.3556, 5895, 'Kilimanjaro massif', 'Tanzania', 'Kilimanjaro'],
  ['Mount Elbrus', 43.3499, 42.4453, 5642, 'Greater Caucasus', 'Russia', 'Mount-Elbrus'],
  ['Vinson Massif', -78.525, -85.617, 4892, 'Sentinel Range, Ellsworth Mountains', 'Antarctica', 'Vinson-Massif'],
  ['Mont Blanc', 45.8326, 6.8647, 4806, 'Alps', 'French–Italian border area', 'Mont-Blanc'],
  ['Mount Kosciuszko', -36.4559, 148.2637, 2228, 'Snowy Mountains', 'New South Wales, Australia', 'Mount-Kosciuszko'],
];
const riverStops = [
  ['Gaumukh', 30.927, 79.08, 'The Bhagirathi emerges near Gaumukh at the terminus of the Gangotri Glacier.'],
  ['Devprayag', 30.146, 78.597, 'The Bhagirathi and Alaknanda meet here. Downstream, the river is called the Ganga.'],
  ['Prayagraj', 25.425, 81.889, 'The Yamuna joins the Ganga at the Sangam.'],
  ['Varanasi', 25.309, 83.011, 'The Ganga flows past the city’s historic riverfront ghats.'],
  ['Padma in Bangladesh', 23.825, 89.756, 'The main channel is known as the Padma. It meets the Jamuna, the main channel of the Brahmaputra in Bangladesh.'],
  ['Sundarbans', 22.05, 89.10, 'Tidal channels and mangroves occupy the seaward stretch of the delta.'],
];

function popupContent(title, description, source) {
  const content = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = title;
  const copy = document.createElement('p');
  copy.textContent = description;
  content.append(heading, copy);
  if (source) {
    const link = document.createElement('a');
    link.href = source;
    link.textContent = 'Read about this peak';
    content.append(link);
  }
  return content;
}

export function addLandformLayers(L, map) {
  const control = name => document.getElementById('geo-' + name);
  const ganga = control('ganga');
  const peaks = control('mountains');
  const status = control('landform-status');
  const riverLayer = L.featureGroup();
  const mountainLayer = L.layerGroup();
  const riverPane = map.createPane('ganga');
  riverPane.style.zIndex = '445';
  let riverRequest;

  for (const [name, lat, lng, elevation, range, location, article] of mountains) {
    if (isPlaceBlocked(name)) continue;
    const marker = document.createElement('span');
    marker.className = 'geo-mountain-mark';
    const icon = L.divIcon({html:marker, className:'geo-mountain-icon', iconSize:[18,18], iconAnchor:[9,9]});
    L.marker([lat,lng], {icon, title:name, alt:name}).bindPopup(popupContent(
      name,
      new Intl.NumberFormat('en').format(elevation) + ' m above sea level · ' + range + ' · ' + location,
      'https://www.britannica.com/place/' + article,
    ), {className:'geo-plate-popup'}).addTo(mountainLayer);
  }

  async function showGanga() {
    if (!ganga.checked) {
      riverLayer.remove();
      status.hidden = true;
      return;
    }
    try {
      riverRequest ??= getPlaceData('atlas-ganga.geojson').then(data => {
        L.geoJSON(data, {pane:'ganga', style:{color:'#66e5ff', weight:4, bubblingMouseEvents:false}})
          .bindPopup(popupContent('Ganga (Ganges)', 'The highlighted route follows the Alaknanda headwater, the Ganga main channel and parts of the delta. The Gaumukh marker locates the Bhagirathi headwater.'),
            {className:'geo-plate-popup'}).addTo(riverLayer);
        for (const [name, lat, lng, detail] of riverStops) {
          if (isPlaceBlocked(name)) continue;
          const icon = L.divIcon({className:'geo-river-stop', iconSize:[13,13], iconAnchor:[6,6]});
          L.marker([lat,lng], {icon, title:name, alt:name})
            .bindPopup(popupContent(name,detail), {className:'geo-plate-popup'}).addTo(riverLayer);
        }
      });
      await riverRequest;
      if (ganga.checked) {
        riverLayer.addTo(map);
        status.hidden = true;
      }
    } catch {
      riverRequest = undefined;
      ganga.checked = false;
      status.textContent = 'Ganga route could not load. Switch on the Ganga layer to retry.';
      status.hidden = false;
    }
  }

  ganga.addEventListener('change', showGanga);
  peaks.addEventListener('change', () => {
    if (peaks.checked) mountainLayer.addTo(map);
    else mountainLayer.remove();
  });

  for (const button of document.querySelectorAll('[data-landform]')) {
    button.addEventListener('click', async () => {
      if (!control('drift').hidden) control('drift-toggle').click();
      map.closePopup();
      if (button.dataset.landform === 'ganga') {
        ganga.checked = true;
        await showGanga();
        if (ganga.checked) map.fitBounds(riverLayer.getBounds(), {padding:[48,48], animate:false});
      } else {
        peaks.checked = true;
        mountainLayer.addTo(map);
        map.setView([28,80], 4, {animate:false});
      }
      map.getContainer().scrollIntoView({block:'center'});
    });
  }

  const requested = new URLSearchParams(location.search).get('landform');
  if (requested === 'ganga') {
    ganga.checked = true;
    showGanga().then(() => {
      if (ganga.checked) map.fitBounds(riverLayer.getBounds(), {padding:[48,48], animate:false});
    });
  } else if (requested === 'mountains') {
    peaks.checked = true;
    mountainLayer.addTo(map);
    map.setView([28,80], 4, {animate:false});
  }
}
