import {getBuildingFootprint} from './building-footprint.js';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const stage = document.querySelector('#surface-stage');
const mapNode = document.querySelector('#surface-map');
const canvas = document.querySelector('#orbital-globe');
const caption = document.querySelector('#surface-destination');
const profileLink = document.querySelector('#surface-state-profile');
const terrain = document.querySelector('#surface-layer');
let buildingOutline;

async function outlineLandmark(target,signal) {
  try {
    const footprint = await getBuildingFootprint(target,signal);
    if (!footprint || signal.aborted) return;
    buildingOutline = window.L.polygon(footprint.rings.map(ring => ring.map(([lon,lat]) => [lat,lon])),{
      color:'#75c8ff',weight:3,fillOpacity:.14,interactive:false,
    }).addTo(map);
  } catch { /* The destination pin is still available without a building outline. */ }
}
let map;
let aerial;
let streets;
let marker;
let flightVersion = 0;
let destinationRequest;

let leafletLoading;

function loadLeaflet() {
  if (window.L) return Promise.resolve();
  leafletLoading ??= new Promise((resolve,reject) => {
    const script = document.createElement('script');
    script.src = './vendor/leaflet.js';
    script.onload = resolve;
    script.onerror = () => {
      leafletLoading = undefined;
      script.remove();
      reject(new Error('Map library unavailable'));
    };
    document.head.append(script);
  });
  return leafletLoading;
}

function createMap() {
  const L = window.L;
  if (!L) throw new Error('Map library unavailable');
  map = L.map(mapNode,{maxZoom:20,worldCopyJump:true});
  aerial = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{
    maxZoom:20,maxNativeZoom:19,
    attribution:'Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community',
  }).addTo(map);
  streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:20,maxNativeZoom:19,
    attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  });
  new ResizeObserver(() => {
    if (!stage.hidden) map.invalidateSize({pan:false});
  }).observe(stage);
}

terrain.addEventListener('click', () => {
  if (!map) return;
  const useStreet = map.hasLayer(aerial);
  map.removeLayer(useStreet ? aerial : streets);
  map.addLayer(useStreet ? streets : aerial);
  terrain.textContent = useStreet ? 'Satellite view' : 'Street view';
});

export async function flyToSurface(country, globe, destination, signal) {
  const switchingLandmarks = !stage.hidden;
  returnToOrbit();
  const version = flightVersion;
  destinationRequest = new AbortController();
  const request = AbortSignal.any([signal,destinationRequest.signal]);
  const leafletReady = loadLeaflet().then(() => true,() => false);
  const target = await destination;
  if (!request.aborted && switchingLandmarks) await globe?.overview();
  if (request.aborted || version !== flightVersion) return;
  const reached = globe ? await globe.fly(target.point,1.105,1250,request) : true;
  if (!reached || request.aborted || version !== flightVersion) return;
  if (!await leafletReady || request.aborted || version !== flightVersion) return;
  if (!map) createMap();
  const [lon,lat] = target.point;
  const [countryLon,countryLat] = country.center;
  const landing = [Math.max(-85,Math.min(85,lat)),lon];
  const finalZoom = target.landmark ? 18 : target.name === country.name ? 7 : 13;
  const viewLabel = target.capitalOf ? 'Capital of ' + target.capitalOf : target.landmark ? 'Landmark' : 'Area view';
  caption.textContent = target.name + ' · ' + viewLabel;
  profileLink.hidden = !target.profileURL;
  if (target.profileURL) profileLink.href = target.profileURL;
  stage.hidden = false;
  canvas.hidden = true;
  if (target.landmark) outlineLandmark(target,request);
  map.invalidateSize({pan:false});
  if (marker) map.removeLayer(marker);
  if (target.landmark || target.capitalOf) {
    const icon = window.L.divIcon({className:'surface-pin',html:'',iconSize:[18,18],iconAnchor:[9,9]});
    marker = window.L.marker(landing,{icon,title:target.name}).addTo(map);
  }
  map.setView([Math.max(-85,Math.min(85,countryLat)),countryLon],5,{animate:false});
  if (reducedMotion.matches) map.setView(landing,finalZoom,{animate:false});
  else map.flyTo(landing,finalZoom,{duration:3.1});
}

export function returnToOrbit() {
  flightVersion++;
  destinationRequest?.abort();
  map?.stop();
  if (buildingOutline) map.removeLayer(buildingOutline);
  buildingOutline = undefined;
  stage.hidden = true;
  canvas.hidden = false;
}
