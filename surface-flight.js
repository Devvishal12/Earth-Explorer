import {getBuildingFootprint} from './building-footprint.js';
import {capitalLandmarks} from './capital-landmarks.js';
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
let cityLandmarks;
let flightVersion = 0;
let destinationRequest;

let leafletLoading;

function showCapitalLandmarks(landmarks) {
  const L = window.L;
  cityLandmarks = L.layerGroup().addTo(map);
  const icon = L.divIcon({
    className:'surface-pin surface-landmark-pin',html:'',iconSize:[20,20],iconAnchor:[10,10],
    tooltipAnchor:[10,0],
  });
  for (const {name,point,article,file,path,info,photoURL} of landmarks) {
    const pin = L.marker(point,{icon,title:name}).addTo(cityLandmarks);
    pin.getElement().setAttribute('aria-label',name);
    const label = document.createElement('span');
    label.textContent = name;
    pin.bindTooltip(label,{permanent:true,direction:'right',className:'surface-landmark-label',opacity:1});
    pin.on('click', () => {
      const card = document.createElement('article');
      const heading = document.createElement('strong');
      const photo = document.createElement('img');
      const description = document.createElement('p');
      const source = document.createElement('a');
      const credit = document.createElement('a');
      heading.textContent = name;
      photo.src = photoURL || 'https://thumb.wikimedia.org/wikipedia/commons/thumb/' + path + '/' + file + '/500px-' + file;
      if (path) photo.addEventListener('error', () => {
        photo.src = 'https://upload.wikimedia.org/wikipedia/commons/' + path + '/' + file;
      },{once:true});
      photo.alt = name;
      photo.width = 220;
      description.textContent = info;
      source.href = 'https://en.wikipedia.org/wiki/' + article;
      source.textContent = 'Read more';
      credit.href = 'https://commons.wikimedia.org/wiki/File:' + file;
      credit.textContent = 'Photo credit';
      card.append(heading,document.createElement('br'),photo,description,source,' · ',credit);
      const show = () => {
        if (map.hasLayer(pin)) L.popup({maxWidth:240}).setLatLng(point).setContent(card).openOn(map);
      };
      map.stop();
      map.closePopup();
      if (reducedMotion.matches) {
        map.setView(point,17,{animate:false});
        show();
      } else {
        map.once('moveend',show);
        map.flyTo(point,17,{duration:1.1});
      }
    });
  }
}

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
  map.on('zoomend', () => {
    mapNode.classList.toggle('show-landmark-labels',map.getZoom() >= 12);
  });
  const tileOptions={updateWhenIdle:true,keepBuffer:1};
  aerial = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{
    ...tileOptions,maxZoom:20,maxNativeZoom:19,
    attribution:'Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community',
  }).addTo(map);
  streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    ...tileOptions,maxZoom:20,maxNativeZoom:19,
    attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  });
  const boundaries = L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',{
    ...tileOptions,updateWhenZooming:false,maxZoom:20,maxNativeZoom:16,attribution:'Boundaries © Esri',opacity:.85,
  }).addTo(map);
  const plates = L.layerGroup(), volcanoes = L.layerGroup();
  L.control.layers({}, {'Country & state labels':boundaries,'Plate boundaries':plates,'Volcanoes':volcanoes},
    {position:'bottomleft'}).addTo(map);
  function loadLayer(group,file,build) {
    let pending = false;
    group.on('add',async () => {
      if (pending || group.getLayers().length) return;
      pending = true;
      try {
        const response = await fetch('./assets/atlas-'+file+'.json');
        if (!response.ok) throw Error();
        build(await response.json());
      } catch {
        map.removeLayer(group);
        L.popup().setLatLng(map.getCenter()).setContent('Layer unavailable. Select it again to retry.').openOn(map);
      } finally { pending = false; }
    });
  }
  loadLayer(plates,'tectonics',data => L.geoJSON(data.boundaries,{
    style:{color:'#ffcf65',weight:2,dashArray:'6 4'},
    onEachFeature:({properties:p},line)=>line.bindPopup(p.plates.join(' / ')+' · '+p.class),
  }).addTo(plates));
  loadLayer(volcanoes,'volcanoes',data => {
    const renderer = L.canvas();
    for (const v of data.volcanoes) {
      const info = document.createElement('div');
      info.textContent = v.name+' · '+v.type+' · Last eruption: '+(v.last || 'Unknown');
      L.circleMarker([v.lat,v.lng],{renderer,radius:5,color:'#fff',weight:1,fillColor:'#e14c21',fillOpacity:.95})
        .bindPopup(info).addTo(volcanoes);
    }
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

function showLocation(target,signal){
  const L=window.L;
  const controls=caption.parentElement;
  const action=document.createElement('button');
  action.type='button';
  controls.insertBefore(action,terrain);
  const at=[target.position.coords.latitude,target.position.coords.longitude];
  const radius=L.circle(at,{radius:target.position.coords.accuracy,color:'#278bff',weight:1,fillOpacity:.13,interactive:false}).addTo(map);
  const dot=L.circleMarker(at,{radius:8,color:'#fff',weight:3,fillColor:'#1674ff',fillOpacity:1,interactive:false}).addTo(map);
  let watch=null,sequence=0,last=target.position;
  function describe(prefix){
    caption.textContent=prefix+' · ±'+Math.round(last.coords.accuracy)+' m · '+new Date(last.timestamp).toLocaleTimeString();
  }
  function stop(){
    sequence++;
    if(watch!==null)navigator.geolocation.clearWatch(watch);
    watch=null;
    action.textContent='Live tracking';
    describe('Last position');
  }
  function start(){
    const id=++sequence;
    action.textContent='Stop tracking';
    describe('Live location');
    watch=navigator.geolocation.watchPosition(position=>{
      if(signal.aborted||id!==sequence||departure)return;
      last=position;
      const {latitude,longitude,accuracy}=position.coords;
      const next=L.latLng(latitude,longitude);
      dot.setLatLng(next);
      radius.setLatLng(next).setRadius(accuracy);
      describe('Live location');
      if(map.getCenter().distanceTo(next)>Math.max(5,accuracy*.25))
        map.panTo(next,{animate:!reducedMotion.matches,duration:.45});
    },error=>{
      if(id!==sequence)return;
      if(error.code===1)stop();
      describe(error.code===1?'Permission denied · Last fix':'Waiting for GPS · Last fix');
    },{enableHighAccuracy:true,maximumAge:3000,timeout:20000});
  }
  action.onclick=()=>watch===null?start():stop();
  const suspend=()=>{if(document.hidden && watch!==null)stop();};
  document.addEventListener('visibilitychange',suspend,{signal});
  window.addEventListener('pagehide',stop,{signal});
  signal.addEventListener('abort',()=>{
    stop();
    action.remove();
    radius.remove();
    dot.remove();
  },{once:true});
  if(target.live && !document.hidden)start();
  else {action.textContent='Live tracking';describe('My location');}
}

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
  const nearby = target.findLandmarks?.(request).catch(() => []);
  const reached = globe ? await globe.fly(target.point,1.105,1250,request) : true;
  if (!reached || request.aborted || version !== flightVersion) return;
  if (!await leafletReady || request.aborted || version !== flightVersion) return;
  const landmarks = nearby ? await nearby : capitalLandmarks[target.placeId] || [];
  if (request.aborted || version !== flightVersion) return;
  if (!map) createMap();
  const [lon,lat] = target.point;
  const [countryLon,countryLat] = country.center;
  const landing = [Math.max(-85,Math.min(85,lat)),lon];
  const finalZoom = target.position ? (target.position.coords.accuracy>1000?12:16) : target.landmark ? 18 : target.name === country.name ? 7 : 13;
  const viewLabel = target.capitalOf ? 'Capital of ' + target.capitalOf : target.landmark ? 'Landmark' : 'Area view';
  caption.textContent = target.name + ' · ' + viewLabel +
    (nearby && !landmarks.length ? ' · Landmarks unavailable' : '');
  profileLink.hidden = !target.profileURL;
  if (target.profileURL) profileLink.href = target.profileURL;
  stage.hidden = false;
  canvas.hidden = true;
  map.setView([Math.max(-85,Math.min(85,countryLat)),countryLon],5,{animate:false});
  map.invalidateSize({pan:false});
  if (marker) map.removeLayer(marker);
  if (target.landmark || target.capitalOf) {
    const icon = window.L.divIcon({className:'surface-pin',html:'',iconSize:[18,18],iconAnchor:[9,9]});
    marker = window.L.marker(landing,{icon,title:target.name}).addTo(map);
  }
  let mapCenter = landing;
  let mapZoom = finalZoom;
  if (landmarks.length) {
    const bounds = window.L.latLngBounds([landing,...landmarks.map(landmark => landmark.point)]);
    mapCenter = bounds.getCenter();
    mapZoom = Math.min(finalZoom,map.getBoundsZoom(bounds,false,[72,110]));
  }
  const revealDetails=()=>{
    if(request.aborted || version!==flightVersion || departure || stage.hidden)return;
    if(target.position)showLocation(target,request);
    if(target.landmark)outlineLandmark(target,request);
    if(landmarks.length)showCapitalLandmarks(landmarks);
  };
  if (reducedMotion.matches) {
    map.setView(mapCenter,mapZoom,{animate:false});
    revealDetails();
  } else {
    map.once('moveend',revealDetails);
    request.addEventListener('abort',()=>map.off('moveend',revealDetails),{once:true});
    map.flyTo(mapCenter,mapZoom,{duration:3.1});
  }
  return true;
}

let departure;
export async function zoomOutToOrbit() {
  if(departure)return false;
  if(map && !stage.hidden && !reducedMotion.matches){
    const version=flightVersion;
    map.stop();
    map.closePopup();
    canvas.hidden=false;
    const zoom=map.getZoom();
    if(zoom>4)map.flyTo(map.getCenter(),Math.max(4,zoom-8),{duration:.9});
    departure=stage.animate([
      {opacity:1,transform:'scale(1)',offset:0},
      {opacity:1,transform:'scale(1)',offset:.58},
      {opacity:0,transform:'scale(.91)',offset:1}
    ],{duration:960,fill:'forwards',easing:'ease-in-out'});
    await departure.finished.catch(()=>{});
    if(version!==flightVersion)return false;
  }
  returnToOrbit();
  return true;
}

export function returnToOrbit() {
  departure?.cancel();
  departure=undefined;
  flightVersion++;
  destinationRequest?.abort();
  if (cityLandmarks) map.removeLayer(cityLandmarks);
  cityLandmarks = undefined;
  map?.stop();
  map?.closePopup();
  if (buildingOutline) map.removeLayer(buildingOutline);
  buildingOutline = undefined;
  stage.hidden = true;
  canvas.hidden = false;
}
