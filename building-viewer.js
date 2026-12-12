import * as THREE from './vendor/three.module.min.js';
import {localMeters} from './building-footprint.js';

const viewport = document.querySelector('#building-viewport');
const toolbar = document.querySelector('#building-toolbar');
const status = document.querySelector('#building-status');
const source = document.querySelector('#building-source');
const textureSource = document.querySelector('#building-texture-source');
let dispose;

function heightOf(tags, footprintWidth) {
  const text = tags.height?.trim();
  const meters = text?.match(/^(\d+(?:\.\d+)?)\s*(m|ft|feet)?$/i);
  if (meters && Number(meters[1]) > 0) {
    const unit = meters[2]?.toLowerCase();
    const value = Number(meters[1])*(unit && unit!=='m' ? .3048 : 1);
    return {value, label:'Mapped height: ' + Math.round(value) + ' m.'};
  }
  const levels = Number(tags['building:levels']);
  if (Number.isFinite(levels) && levels>0) return {value:levels*3.2,label:'Estimated height from ' + levels + ' mapped levels.'};
  return {value:Math.min(28,Math.max(7,footprintWidth*.11)),label:'Height is estimated because the footprint has no mapped height.'};
}

export function clearBuilding() {
  dispose?.();
  dispose = undefined;
  viewport.replaceChildren();
  toolbar.hidden = true;
  source.hidden = true;
  textureSource.hidden = true;
}

export function buildingMessage(message) {
  status.textContent = message;
  status.hidden = false;
}

export function renderBuilding(footprint,origin,facade) {
  const [outer,...holes] = footprint.rings.map(ring => ring.map(point => localMeters(point,origin)));
  const xs = outer.map(([x]) => x), ys = outer.map(([,y]) => y);
  const width = Math.max(...xs)-Math.min(...xs);
  const length = Math.max(...ys)-Math.min(...ys);
  const height = heightOf(footprint.tags,Math.max(width,length));
  const shape = new THREE.Shape(outer.map(([x,y]) => new THREE.Vector2(x,y)));
  shape.holes = holes.map(ring => new THREE.Path(ring.map(([x,y]) => new THREE.Vector2(x,y))));
  const geometry = new THREE.ExtrudeGeometry(shape,{depth:height.value,bevelEnabled:false});
  geometry.rotateX(-Math.PI/2);
  geometry.computeBoundingBox();
  const center = geometry.boundingBox.getCenter(new THREE.Vector3());
  const scale = Math.max(width,length,height.value,1);
  geometry.translate(-center.x,-center.y,-center.z);
  geometry.scale(1/scale,1/scale,1/scale);
  const edges = new THREE.EdgesGeometry(geometry);
  const roof = new THREE.MeshStandardMaterial({color:facade ? '#be9c7a' : '#d8ecfa',roughness:.88});
  const walls = new THREE.MeshStandardMaterial({color:facade ? '#b68c67' : '#86b3cf',roughness:.9});
  const edgeMaterial = new THREE.LineBasicMaterial({color:facade ? '#59442d' : '#173c63',transparent:true,opacity:.58});
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geometry,[roof,walls]),new THREE.LineSegments(edges,edgeMaterial));
  if (facade) {
    const [left,right] = facade.edge.map(index => outer[index]);
    const vertices = [left,right,right,left].flatMap(([x,y],i) => [
      (x-center.x+.35)/scale,((i>=2 ? height.value : 0)-center.y)/scale,(-y-center.z)/scale,
    ]);
    const front = new THREE.BufferGeometry();
    front.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    front.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));
    front.setIndex([0,1,2,0,2,3]);
    front.computeVertexNormals();
    group.add(new THREE.Mesh(front,new THREE.MeshStandardMaterial({
      map:facade.texture,roughness:.95,side:THREE.DoubleSide,
    })));
  }
  mountModel(group,{
    angle:facade ? 1.27 : -.85,
    note:(facade ? 'Footprint model with a real facade photo texture. ' : 'Simplified footprint model. ')+height.label,
    source:'https://www.openstreetmap.org/' + footprint.type + '/' + footprint.id,
    credit:'Footprint © OpenStreetMap contributors',
    facade,
  });
}

export function renderLandmarkModel(model) {
  const geometry = model.geometry;
  geometry.center();
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  const scale = Math.max(size.x,size.y,size.z,1);
  geometry.scale(1/scale,1/scale,1/scale);
  const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    color:'#927561',roughness:.68,metalness:.18,
  }));
  mountModel(mesh,{
    angle:.53,
    note:'Published 3D model. Authored geometry with a metal finish.',
    source:model.source,
    credit:model.credit,
  });
}

function mountModel(model, details) {
  clearBuilding();
  const renderer = new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#111d31');
  scene.add(model);
  scene.add(new THREE.HemisphereLight('#edf5ff','#58718a',1.65));
  const light = new THREE.DirectionalLight('#fff0db',2.15);
  light.position.set(3,5,4);
  scene.add(light);
  const camera = new THREE.PerspectiveCamera(36,1,.015,30);
  viewport.append(renderer.domElement);
  const initial = {angle:details.angle,tilt:.48,distance:2.4};
  const view = {...initial};
  let pointer;

  function draw() {
    if (!viewport.clientWidth || !viewport.clientHeight) return;
    const distance = view.distance*Math.max(1,.9/camera.aspect);
    const horizontal = Math.cos(view.tilt)*distance;
    camera.position.set(Math.sin(view.angle)*horizontal,Math.sin(view.tilt)*distance,Math.cos(view.angle)*horizontal);
    camera.lookAt(0,0,0);
    renderer.render(scene,camera);
  }
  function adjust(angle,tilt,distance) {
    view.angle += angle;
    view.tilt = THREE.MathUtils.clamp(view.tilt+tilt,.08,1.48);
    view.distance = THREE.MathUtils.clamp(view.distance*distance,1,5);
    draw();
  }
  function resize() {
    if (!viewport.clientWidth || !viewport.clientHeight) return;
    renderer.setSize(viewport.clientWidth,viewport.clientHeight);
    camera.aspect = viewport.clientWidth/viewport.clientHeight;
    camera.updateProjectionMatrix();
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(viewport);
  resize();

  const listeners = new AbortController();
  const signal = listeners.signal;
  viewport.addEventListener('pointerdown',event => {
    if (!event.isPrimary || event.button!==0) return;
    pointer = [event.clientX,event.clientY];
    viewport.setPointerCapture(event.pointerId);
  },{signal});
  viewport.addEventListener('pointermove',event => {
    if (!pointer || !event.isPrimary) return;
    adjust((pointer[0]-event.clientX)*.009,(event.clientY-pointer[1])*.009,1);
    pointer = [event.clientX,event.clientY];
  },{signal});
  viewport.addEventListener('lostpointercapture',() => {pointer = undefined;},{signal});
  viewport.addEventListener('wheel',event => {
    event.preventDefault();
    adjust(0,0,Math.exp(event.deltaY*.001));
  },{passive:false,signal});
  const controls = {
    left:[-.25,0,1],right:[.25,0,1],up:[0,.16,1],down:[0,-.16,1],in:[0,0,.83],out:[0,0,1.2],
  };
  toolbar.addEventListener('click',event => {
    const action = event.target.closest('button')?.dataset.view;
    if (action==='reset') {
      Object.assign(view,initial);
      draw();
    } else if (controls[action]) adjust(...controls[action]);
  },{signal});
  const keys = {ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down','+':'in','=':'in','-':'out'};
  viewport.addEventListener('keydown',event => {
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    adjust(...controls[action]);
  },{signal});

  buildingMessage(details.note);
  source.href = details.source;
  source.textContent = details.credit;
  source.hidden = false;
  if (details.facade) {
    textureSource.href = details.facade.source;
    textureSource.textContent = details.facade.credit;
    textureSource.hidden = false;
  }
  toolbar.hidden = false;
  dispose = () => {
    listeners.abort();
    observer.disconnect();
    model.traverse(object => {
      object.geometry?.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        material?.map?.dispose();
        material?.dispose();
      }
    });
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
