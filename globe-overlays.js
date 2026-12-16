import * as T from './vendor/three.module.min.js';
import {buildOrbits,buildGraticuleGroup} from './globe-orbits.js';
import {createWeatherRadar3DSystem,fetchGlobalWindGrid,sampleWindAt} from './globe-weather.js';

function geography(name,data,point){
  if(name==='Volcanoes'){
    const pins=new T.InstancedMesh(new T.ConeGeometry(.007,.023,7),new T.MeshBasicMaterial({color:0xff6737}),data.volcanoes.length);
    const marker=new T.Object3D(),up=new T.Vector3(0,1,0);
    data.volcanoes.forEach(({lng,lat},i)=>{
      const n=point(lng,lat);
      marker.quaternion.setFromUnitVectors(up,n);
      marker.position.copy(n).multiplyScalar(1.012);
      marker.updateMatrix();
      pins.setMatrixAt(i,marker.matrix);
    });
    pins.userData.records=data.volcanoes;
    return pins;
  }
  const rivers=name==='Rivers', vertices=[];
  for(const {geometry:g} of (data.boundaries||data).features){
    for(const line of g.type==='LineString'?[g.coordinates]:g.coordinates){
      let a;
      for(const [lon,lat] of line){
        const b=point(lon,lat);
        if(a){
          const steps=Math.ceil(a.angleTo(b)*60);
          for(let j=0;j<steps;j++){
            for(const t of [j/steps,(j+1)/steps]){
              const p=a.clone().lerp(b,t).setLength(1.004);
              vertices.push(p.x,p.y,p.z);
            }
          }
        }
        a=b;
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  return new T.LineSegments(geometry,new T.LineBasicMaterial({color:rivers?0x40dfff:0xffad47,transparent:true,opacity:.92,depthWrite:false}));
}

export function mountOverlays(box,{scene,signal,invalidate,surfacePoint,view,appearance,navigate,host,pointAt}){
  const controls=document.createElement('details');
  controls.className='earth-overlays';
  const options=['Borders','Labels','Volcanoes','Tectonics','Rivers','Grid','Orbits','Live wind'];
  controls.innerHTML=`<summary>Map layers & satellites</summary>
    <label>Surface<select aria-label="Globe surface"><option>Blue Marble</option><option>Black Marble</option><option>NOAA · Relief</option><option>Earth core</option></select></label>
    <div class="tool-row">${options.map((name,i)=>`<button type="button" aria-pressed="${!i}">${name}</button>`).join('')}</div>
    <div class="orbit-camera"><button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Zoom in">+</button><button type="button">Tilt</button><button type="button">Reset</button></div>
    <small>Relief is stylized. Moon and satellite paths are simulated.</small>
    <output role="status"></output><span></span>`;
  box.insertBefore(controls,box.querySelector('.tool-row'));
  const status=controls.querySelector('output'),reading=controls.lastElementChild;
  controls.querySelector('select').onchange=e=>appearance(e.target.selectedIndex);
  const objects=new Map(),files={Volcanoes:'volcanoes.json',Tectonics:'tectonics.json',Rivers:'rivers.geojson'};
  let borders=true,orbits,windGrid,timer,last=0,readAt=0;
  const weather=createWeatherRadar3DSystem(4);
  scene.add(weather.group);
  weather.setVisible(true);
  async function refresh(button){
    try{
      const grid=await fetchGlobalWindGrid(false,signal);
      if(signal.aborted||button.getAttribute('aria-pressed')!=='true')return;
      windGrid=grid;
      weather.setWindGrid(grid);
      readAt=0;
      invalidate();
    }catch{
      if(!windGrid){button.setAttribute('aria-pressed','false');clearInterval(timer);}
      status.textContent='Open-Meteo unavailable. '+(windGrid?'Showing last reading.':'Tap Live wind to retry.');
    }
  }
  controls.querySelectorAll('.orbit-camera button').forEach(b=>b.onclick=()=>navigate(b.textContent));
  controls.querySelectorAll('.tool-row button').forEach((button,i)=>{
    const name=options[i];
    button.onclick=async()=>{
      const on=button.getAttribute('aria-pressed')!=='true';
      button.setAttribute('aria-pressed',on);
      status.textContent='';
      if(name==='Borders')borders=on;
      else if(name==='Labels'){
        host.toggleAttribute('data-country-labels',on);
        if(!on)document.getElementById('orbit-label').hidden=true;
      }
      else if(name==='Live wind'){
        clearInterval(timer);
        if(on){
          reading.textContent='Loading Open-Meteo…';
          await refresh(button);
          if(!windGrid||signal.aborted)reading.textContent='';
          else timer=setInterval(()=>refresh(button),600000);
        }else{
          weather.setWindGrid(null);
          windGrid=null;
          reading.textContent='';
        }
      }else{
        if(!objects.has(name)){
          button.disabled=true;
          try{
            let obj;
            if(name==='Grid')obj=buildGraticuleGroup();
            else if(name==='Orbits'){orbits=buildOrbits();obj=orbits.group;}
            else{
              const res=await fetch('./assets/atlas-'+files[name],{signal});
              if(!res.ok)throw Error();
              const data=await res.json();
              if(signal.aborted)return;
              obj=geography(name,data,surfacePoint);
            }
            objects.set(name,obj);
            scene.add(obj);
          }catch{
            button.setAttribute('aria-pressed','false');
            status.textContent=name+' unavailable. Tap to retry.';
            return;
          }finally{button.disabled=false;}
        }
        objects.get(name).visible=on;
      }
      invalidate();
    };
  });
  let picked;
  host.addEventListener('pointerdown',e=>{
    picked=null;
    const pins=objects.get('Volcanoes');
    if(!pins?.visible||!e.isPrimary||e.button!==0||box.querySelector('[data-mode="0"][aria-pressed="true"],[data-mode="1"][aria-pressed="true"]')||document.getElementById('core-tunnel-toggle').ariaPressed==='true')return;
    const coords=pointAt(e.clientX,e.clientY);
    if(!coords)return;
    const n=surfacePoint(...coords);
    let nearest=.00022;
    for(const v of pins.userData.records){
      const d=n.distanceToSquared(surfacePoint(v.lng,v.lat));
      if(d<nearest){picked=v;nearest=d;}
    }
    if(picked)e.stopImmediatePropagation();
  },{capture:true,signal});
  host.addEventListener('pointerup',e=>{
    if(!picked)return;
    e.stopImmediatePropagation();
    controls.open=true;
    status.textContent=picked.name+' · '+picked.type+' · Last eruption: '+(picked.last||'Unknown');
    status.scrollIntoView({block:'nearest'});
    picked=null;
  },{capture:true,signal});
  signal.addEventListener('abort',()=>{clearInterval(timer);scene.remove(weather.group);weather.dispose();});
  return {
    weather,get borders(){return borders;},
    tick(time){
      if(orbits?.group.visible)orbits.update(time/1000);
      if(windGrid){
        weather.update((time-last)/1000);
        if(time>=readAt){
          const s=sampleWindAt(windGrid,view.lon,view.lat);
          reading.textContent='Open-Meteo · '+new Date(windGrid.observedAt).toISOString().slice(11,16)+' UTC · Estimated at center · '+Math.round(s.speedKmh)+' km/h · '+s.precipitationMm.toFixed(1)+' mm · '+Math.round(s.cloudCoverPct)+'% cloud';
          readAt=time+1000;
        }
      }
      last=time;
      return Boolean(windGrid||orbits?.group.visible);
    }
  };
}
