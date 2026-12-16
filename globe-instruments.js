import {mountLayerProfile} from './globe-layer-profile.js';
import {createEarthLayersSystem} from './globe-cutaway.js';
import {mountOverlays} from './globe-overlays.js';
import * as T from './vendor/three.module.min.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const ids=['crust','mantle','outer-core','inner-core'];
function interior(host,inspect){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.01,50);
  scene.background=new T.Color(0x040913);
  scene.add(new T.HemisphereLight(0xffffff,0x75839a,1));
  const system=createEarthLayersSystem(4,id=>inspect(ids.indexOf(id)));
  scene.add(system.rootGroup);
  host.append(system.labelLayer);
  let day,cloud;
  return {system,camera,draw(dt,aspect,renderer,lon,dayMap,cloudMap){
    if(day!==dayMap||cloud!==cloudMap){
      day=dayMap;cloud=cloudMap;
      system.setCrustTexture(day,cloud);
    }
    camera.aspect=aspect;
    const radius=.65+Math.max(1.18,1.9/aspect)/Math.tan(Math.PI/10);
    camera.position.set(Math.sin(lon)*radius,.25,Math.cos(lon)*radius);
    camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    system.update(performance.now()/1000,reduced.matches?2:dt/1000,camera,host.clientWidth,host.clientHeight);
    renderer.render(scene,camera);
  }};
}

export function mountInstruments(options){
  const {host,scene,signal,utcNow,pointAt,surfacePoint,invalidate,view,getDay,getCloud}=options;
  if(host.id!=='orbital-globe'||!document.querySelector('#core-tunnel-toggle'))return {borders:true,section:()=>false,tick:()=>false};
  const box=document.createElement('section');
  box.id='orbit-tools';
  box.innerHTML=`<style>
  #globe .map-controls{backdrop-filter:blur(18px);background:color-mix(in srgb,var(--surface) 82%,transparent);border-radius:16px}
  #orbit-tools{margin-top:9px;padding-top:9px;border-top:1px solid var(--site-card-border);font:inherit;font-size:12px}
  #orbit-tools .tool-row{display:grid;grid-template-columns:1fr 1fr;gap:6px}
  #globe #orbit-tools button{font:inherit;min-height:32px;padding:5px;color:var(--ink);background:var(--surface);border:1px solid var(--site-card-border);border-radius:8px;box-shadow:none}
  #globe #orbit-tools button[aria-pressed=true]{background:#175984;color:white}
  #orbit-tools input{width:100%;accent-color:#418ac0}
  #orbit-tools output{display:block;margin:8px 0;line-height:1.5;font-variant-numeric:tabular-nums}
  #globe:has(#orbit-tools[data-cut]) :is(.globe-country-labels,.globe-state-labels,#orbit-label){display:none}
  @media(max-width:760px){#globe:has(#orbit-tools[data-cut]) #orbital-globe{height:50%;top:4%}
  #globe:has(#orbit-tools[data-cut]) .globe-controls-body{max-height:calc(46dvh - 76px)}}
  .orbit-camera{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin:6px 0}
  .earth-overlays{margin-bottom:8px}
  .earth-overlays summary{cursor:pointer;font-weight:600;padding:8px 0}
  .earth-overlays select{width:100%;margin:5px 0 9px;background:var(--surface);color:inherit;padding:7px;border:1px solid var(--site-card-border);border-radius:7px}
  .earth-overlays small,.earth-overlays span{display:block;line-height:1.5;margin-top:6px}
  .earth-cutaway-label-layer{position:absolute;inset:0;pointer-events:none;z-index:3}
  #globe .earth-cutaway-callout{position:absolute;top:0;left:0;translate:-50% -50%;pointer-events:auto;display:flex;align-items:center;gap:4px;font-size:11px;color:white;background:#071322de;border:1px solid #ffffff55;border-radius:6px;padding:5px;box-shadow:none}
  .earth-cutaway-dot{width:6px;height:6px;border-radius:50%}
  @media(max-width:600px){#globe .earth-cutaway-callout{font-size:9px;padding:3px}}
  </style><div class="tool-row">${['Earth layers','Great-circle arc','Sunrise / set','Weather radar','Wind · RH'].map((name,i)=>`<button type="button" data-mode="${i}" aria-pressed="false">${name}</button>`).join('')}</div><div class="tool-detail"></div>`;
  document.querySelector('#core-tunnel-toggle').after(box);
  const detail=box.lastElementChild;
  const overlays=mountOverlays(box,options);
  let arc,traveler,longitude=0;
  let mode=-1, open=0, cut, selected=1, solarTime=null, cleanup, measure, wind, start;
  const buttons=[...box.querySelectorAll('[data-mode]')];
  const profile=mountLayerProfile(host,inspect,()=>{
    select(-1);
    buttons[0].focus({preventScroll:true});
  },signal);
  function inspect(i){
    if(mode!==0||i<0)return;
    selected=i;
    cut.system.setSelectedLayer(ids[i]);
    profile.show(i);
  }
  function select(i){
    cleanup?.(); cleanup=null; wind=null; solarTime=null; start=null;
    if(!open)delete box.dataset.cut;
    if(mode===0){profile.hide();cut.system.setOpen(false,longitude);}
    mode=i;
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    detail.replaceChildren();
    if(i===0){
      cut??=interior(host,inspect);
      longitude=view.lon;
      cut.system.setOpen(true,longitude);
      box.dataset.cut='';
      profile.open(value=>cut.system.setManualProgress(value,longitude));
      inspect(selected);
    }else if(i===1){
      detail.innerHTML='<output>Tap two points for great-circle distance.</output>';
      measure=new T.Group(); scene.add(measure);
      cleanup=()=>{arc=traveler=null;scene.remove(measure);dispose(measure);};
    }else if(i>=2){
      const controller=new AbortController();
      const timeline=mountTimeline(detail,i,controller.signal,utcNow,scene,invalidate,t=>solarTime=t,overlays.weather,view);
      wind=timeline.tick;
      cleanup=()=>{controller.abort();timeline.destroy();};
    }
    invalidate();
    if(i>0)box.scrollIntoView({block:'nearest'});
  }
  buttons.forEach((b,i)=>b.onclick=()=>select(i===mode?-1:i));
  for(const id of ['country-select','core-tunnel-toggle','spin','auto-spin']){
    document.getElementById(id).addEventListener(id==='country-select'?'change':'click',()=>select(-1),{capture:true,signal});
  }
  function pick(e){
    if(mode!==0 && mode!==1)return;
    if(e.target.closest('button')){e.stopImmediatePropagation();return;}
    if(mode===1 && e.type==='pointerdown')host.setPointerCapture(e.pointerId);
    e.stopImmediatePropagation();
    if(e.type!=='pointerup')return;
    if(mode===0){
      const rect=host.getBoundingClientRect(), ray=new T.Raycaster();
      ray.setFromCamera(new T.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),cut.camera);
      const hit=cut.system.raycastLayer(ray);
      if(hit)inspect(ids.indexOf(hit));
      return;
    }
    const coords=pointAt(e.clientX,e.clientY);
    if(!coords)return;
    const p=surfacePoint(...coords), output=detail.querySelector('output');
    if(!start){arc=traveler=null;dispose(measure);measure.clear();start=p;output.textContent='Select the endpoint.';}
    else{
      const angle=start.angleTo(p);
      const axis=new T.Vector3().crossVectors(start,p);
      if(axis.lengthSq()<1e-14)axis.crossVectors(start,Math.abs(start.y)<.9?new T.Vector3(0,1,0):new T.Vector3(1,0,0));
      axis.normalize();
      if(angle>1e-7){
        const points=Array.from({length:129},(_,j)=>start.clone().applyAxisAngle(axis,angle*j/128)
          .multiplyScalar(1.015+.34*Math.sin(angle/2)*Math.sin(Math.PI*j/128)));
        arc=new T.CatmullRomCurve3(points);
        traveler=new T.Mesh(new T.SphereGeometry(.012,12,10),new T.MeshBasicMaterial({color:0xffffff}));
        measure.add(new T.Mesh(new T.TubeGeometry(arc,96,.0036,6,false),new T.MeshBasicMaterial({color:0x34d399})),traveler);
      }
      output.textContent=(angle*6371).toLocaleString(undefined,{maximumFractionDigits:1})+' km · Tap to start again';
      start=null;
    }
    const pin=new T.Mesh(new T.SphereGeometry(.012,12,8),new T.MeshBasicMaterial({color:0xffce62}));
    pin.position.copy(p).multiplyScalar(1.015);measure.add(pin);invalidate();
  }
  for(const type of ['pointerdown','pointermove','pointerup'])host.addEventListener(type,pick,{capture:true,signal});
  signal.addEventListener('abort',()=>{cleanup?.();cut?.system.dispose();box.remove();});
  return {get solarTime(){return solarTime;},get borders(){return overlays.borders;},
    tick(t){
      if(arc)arc.getPointAt(reduced.matches ? .5 : (t%4000)/4000,traveler.position);
      const moving=overlays.tick(t);
      return wind?.(t)||moving||Boolean(arc&&!reduced.matches);
    },
    section(dt,camera,renderer){
      if(!open && mode!==0)return false;
      cut.draw(dt,camera.aspect,renderer,longitude*Math.PI/180,getDay(),getCloud());
      open=cut.system.getProgress();
      if(mode!==0&&open<=.002){open=0;delete box.dataset.cut;return false;}
      return true;
    }};
}
function dispose(root){
  root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
}

function radarDock(label,slider,play,latest,signal){
  const stage=document.getElementById('globe');
  const dock=document.createElement('section');
  dock.className='radar-dock';
  dock.setAttribute('aria-label','Weather radar playback');
  dock.innerHTML=`<style>
    #globe .radar-dock{position:absolute;bottom:max(18px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:5;display:flex;align-items:center;gap:12px;padding:11px 15px;border:1px solid #65e8fa80;border-radius:19px;background:#071723ef;color:#edfaff;font:600 13px/1.3 system-ui;box-shadow:0 6px 24px #0004;white-space:nowrap}
    #globe:has(#surface-stage:not([hidden])) .radar-dock{display:none}
    #globe .radar-dock button{background:#122e40;border:1px solid #78e4f550;border-radius:24px;color:inherit;box-shadow:none;min-width:36px;height:36px;padding:0 9px;cursor:pointer;font:inherit}
    #globe .radar-dock button:is(:hover,[aria-pressed=true]){background:#15566c;border-color:#88f6ff}
    #globe .radar-dock button:disabled{opacity:.52;cursor:wait}
    #globe .radar-dock output{font:600 12px/1.35 ui-monospace,monospace;max-width:125px;white-space:normal}
    #globe .radar-dock input{width:130px;min-width:65px;accent-color:#ffcf54;cursor:pointer;margin:0}
    .radar-dock .radar-key{display:flex;align-items:center;gap:7px}
    .radar-key i{width:66px;height:7px;border-radius:10px;background:linear-gradient(90deg,#69c6ff,#48e794,#ffe05b,#ff5345,#f1aaff)}
    button.radar-key i{background:linear-gradient(90deg,#38bdf8,#2ed4bf,#facc24,#fa7085)}
    #globe .radar-dock svg{width:20px;stroke:#81f6ff;fill:none;stroke-width:1.7;stroke-linecap:round}
    @media(max-width:1360px){#globe .radar-dock{left:auto;right:16px;transform:none}}
    @media(max-width:1030px){
      #globe .radar-dock{left:50%;right:auto;transform:translateX(-50%);width:min(480px,calc(100% - 24px));box-sizing:border-box;display:grid;grid-template-columns:auto auto minmax(0,1fr) auto;gap:6px 10px;padding:9px 12px}
      #globe .radar-dock svg{display:none}
      #globe .radar-dock input{width:100%;min-width:0}
      #globe .radar-dock output{max-width:102px;font-size:11px}
      #globe .radar-dock .radar-key{font-size:12px;justify-self:center}
      .radar-key i{width:38px}
      #globe .radar-dock span.radar-key{grid-column:1/3}
      #globe .radar-dock button.radar-key{grid-column:3}
      #globe:has(.radar-dock):has(#surface-stage[hidden]) #globe-controls{bottom:calc(126px + env(safe-area-inset-bottom));max-height:calc(100dvh - 202px);box-sizing:border-box}
      #globe:has(.radar-dock) .globe-controls-body{max-height:max(60px,calc(100dvh - 270px))}
    }
    #globe .radar-dock select{background:#10283c;color:#fff;border:1px solid #78e4f550;border-radius:12px;padding:7px 3px;font:600 12px system-ui;width:76px}
    .weather-scale{display:flex;justify-content:space-between;min-width:210px;background-size:100% 7px;background-repeat:no-repeat;padding-top:9px;font-size:11px;color:#e6f5ff;margin:4px 0}
    .radar-sample:not(:empty){position:absolute;bottom:calc(100% + 5px);left:50%;transform:translateX(-50%);width:max-content;max-width:100%;padding:5px 10px;background:#071723f5;border-radius:10px;white-space:normal;text-align:center;font-size:12px}
    @media(max-width:1030px){
      #globe:has(.radar-sample:not(:empty)) #globe-controls{bottom:calc(209px + env(safe-area-inset-bottom))}
      #globe:has(.radar-sample:not(:empty)) .globe-controls-body{max-height:max(60px,calc(100dvh - 355px))}
      .radar-key i{width:26px}
    }
  </style><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15a5 5 0 1 1 1-10 7 7 0 0 1 13 4 3 3 0 0 1-1 6M10 13l-2 6m7-6-2 7m5-2-1 4"/></svg>
  <span class="radar-key" title="Rain intensity · light to heavy"><select aria-label="Weather layer"><option>Rain</option><option value="Temp">Temp °C</option><option>Cold</option><option>Fog</option></select><i></i></span>
  <button type="button" class="radar-key" title="Live wind · blue to pink · 18, 35 and 55 km/h thresholds">Wind<i></i></button>
  <button type="button" aria-label="Close radar" title="Close radar">×</button>`;
  const rain=dock.querySelector('span'),wind=dock.querySelector('button');
  const toggle=document.querySelector('.earth-overlays .tool-row button:last-child');
  const sync=()=>wind.setAttribute('aria-pressed',toggle.getAttribute('aria-pressed'));
  const observer=new MutationObserver(sync);
  observer.observe(toggle,{attributes:true,attributeFilter:['aria-pressed']});
  sync();
  wind.onclick=()=>toggle.click();
  const radar=document.querySelector('[data-mode="3"]');
  dock.lastElementChild.onclick=()=>{radar.click();radar.focus({preventScroll:true});};
  latest.setAttribute('aria-label','Load latest radar frames');
  latest.title='Load latest radar frames';
  latest.textContent='↻';
  slider.setAttribute('aria-label','Recent radar frames');
  rain.before(label,play,slider);
  dock.insertBefore(latest,rain);
  const info=document.createElement('div');
  info.className='radar-sample';
  dock.append(info);
  stage.append(dock);
  signal.addEventListener('abort',()=>{observer.disconnect();dock.remove();},{once:true});
  return {select:rain.querySelector('select'),key:rain,info};
}

function mountTimeline(panel,mode,signal,now,scene,invalidate,setSun,weather,view){
  panel.innerHTML=`<output>Loading…</output><input aria-label="Playback time" type="range" min="0" disabled><div class="tool-row"><button type="button" disabled>Play</button><button type="button">Latest</button></div><small></small>`;
  const [label,slider,play,latest,note]=panel.querySelectorAll('output,input,button,small');
  let frames=[],timer,revision=0,overlay,ctx,texture,field,last=0,request=0;
  const stamp=t=>new Date(t).toISOString().slice(5,16).replace('T',' ')+' UTC';
  const particles=Array.from({length:650},()=>[Math.random()*1024,Math.random()*512,Math.random()*60]);
  if(mode!==2){
    const canvas=document.createElement('canvas');
    canvas.width=1024;canvas.height=512;ctx=canvas.getContext('2d');
    if(mode===4){
    texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
    const geometry=new T.SphereGeometry(1.016,128,88);
    geometry.rotateY(-Math.PI/2);
    overlay=new T.Mesh(geometry,new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,opacity:.94}));
    overlay.renderOrder=5;
    scene.add(overlay);
    }
  }
  let layer='Rain',dock,model;
  async function modelFrames(){
    const lat=+view.lat.toFixed(2),lon=+(((view.lon%360+540)%360)-180).toFixed(2);
    if(model && Date.now()-model.loaded<600000 && Math.abs(model.lat-lat)<.1 && Math.abs(model.lon-lon)<.1)return model.data;
    const points=Array.from({length:96},(_,i)=>[78.75-22.5*Math.floor(i/12),-165+30*(i%12)]);
    points.push([lat,lon]);
    const url=new URL('https://api.open-meteo.com/v1/forecast');
    url.search=new URLSearchParams({latitude:points.map(p=>p[0]).join(','),longitude:points.map(p=>p[1]).join(','),
      hourly:'temperature_2m,weather_code,visibility',timeformat:'unixtime',past_hours:6,forecast_hours:1});
    const response=await fetch(url,{signal});
    if(!response.ok)throw Error();
    const rows=await response.json();
    if(rows.length!==points.length)throw Error();
    const data=rows[0].hourly.time.map((time,i)=>({time:time*1000,samples:points.map(([lat,lon],j)=>{
      const h=rows[j].hourly;
      return {lat,lon,temp:h.temperature_2m[i],code:h.weather_code[i],visibility:h.visibility[i]};
    })}));
    model={data,lat,lon,loaded:Date.now()};
    return data;
  }
  const palettes={
    Temp:['#49207f','#3045ba','#197cdc','#45bbfa','#66e8e4','#95edb7','#e6ef88','#ffd45b','#ff9246','#ef4941','#ae1440'],
    Cold:['#512296','#6554dc','#3079ed','#54d5ff','#dcffff'],
    Fog:['#254881','#4887af','#77c4d2','#c5dde9','#ffffff']
  };
  const scales={Temp:['−50°C','0°C','50°C'],Cold:['−35°C','−15°C','5°C'],Fog:['≥20 km','5 km','≤1 km']};
  const fieldCanvas=document.createElement('canvas');
  fieldCanvas.width=256;fieldCanvas.height=128;
  const fieldContext=fieldCanvas.getContext('2d');
  const pixels=fieldContext.createImageData(256,128);
  const radians=Math.PI/180;
  function direction(lat,lon){
    const radius=Math.cos(lat*radians);
    return [radius*Math.sin(lon*radians),Math.sin(lat*radians),radius*Math.cos(lon*radians)];
  }
  let directions;
  function paintSamples(samples){
    const focus=samples.at(-1);
    const fog=layer==='Fog';
    const stops=palettes[layer];
    const gradient='linear-gradient(90deg,'+stops.join(',')+')';
    dock.key.querySelector('i').style.background=gradient;
    const colors=stops.map(hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)));
    const values=samples.map(p=>{
      const value=fog?p.visibility:p.temp;
      if(!Number.isFinite(value))return null;
      const [x,y,z]=direction(p.lat,p.lon);
      return {x,y,z,value:fog?Math.log(Math.max(100,value)):value};
    }).filter(Boolean);
    // Chord distances keep the field continuous across the date line and poles.
    directions??=Array.from({length:256*128},(_,i)=>direction(90-(Math.floor(i/256)+.5)*180/128,((i%256)+.5)*360/256-180));
    const data=pixels.data;
    data.fill(0);
    for(let i=0;i<directions.length && values.length;i++){
      const [x,y,z]=directions[i];
      let sum=0,total=0;
      for(const p of values){
        const d=.0006+Math.max(0,1-x*p.x-y*p.y-z*p.z);
        const weight=1/(d*d);
        sum+=weight*p.value;
        total+=weight;
      }
      const v=sum/total;
      const t=fog?(v>=Math.log(5000)?(Math.log(20000)-v)/Math.log(4)*.5:.5+(Math.log(5000)-v)/Math.log(5)*.5):
        layer==='Cold'?(v+35)/40:(v+50)/100;
      const k=Math.min(1,Math.max(0,t))*(colors.length-1);
      const j=Math.min(colors.length-2,Math.floor(k));
      for(let c=0;c<3;c++)data[i*4+c]=colors[j][c]+(colors[j+1][c]-colors[j][c])*(k-j);
      data[i*4+3]=fog?100+145*Math.min(1,Math.max(0,t)):layer==='Cold'?240*Math.min(1,Math.max(0,(5-v)/2)):232;
    }
    fieldContext.putImageData(pixels,0,0);
    ctx.drawImage(fieldCanvas,0,0,1024,512);
    const reading=fog?(Number.isFinite(focus.visibility)?(focus.visibility/1000).toFixed(1)+' km visibility':'Visibility unavailable')+
      ([45,48].includes(focus.code)?' · Fog':''):(Number.isFinite(focus.temp)?focus.temp.toFixed(1)+' °C':'No reading');
    const scale=document.createElement('div');
    scale.className='weather-scale';
    scale.style.backgroundImage=gradient;
    for(const text of scales[layer]){
      const item=document.createElement('span');
      item.textContent=text;
      scale.append(item);
    }
    dock.info.replaceChildren(scale,focus.lat+'°, '+focus.lon+'° · '+reading);
    dock.key.title=fog?'Visibility · White indicates low visibility, not necessarily fog':layer==='Cold'?'Cold areas up to 5°C':'Air temperature at 2 m';
    note.innerHTML='<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · Interpolated from '+values.length+' points · '+dock.key.title+' · ↻ samples the globe center';
  }
  function playback(playing){
    if(mode!==3){play.textContent=playing?'Pause':'Play';return;}
    play.textContent=playing?'Ⅱ':'▶';
    play.title=playing?'Pause radar playback':'Animate recent radar frames';
    play.setAttribute('aria-label',play.title);
  }
  if(mode===3){
    dock=radarDock(label,slider,play,latest,signal);
    dock.select.onchange=()=>{
      pause();
      layer=dock.select.value;
      frames=[];
      slider.disabled=play.disabled=true;
      weather.setRadarCanvas(null);
      invalidate();
      dock.info.textContent='';
      dock.key.title=layer==='Rain'?'Rain intensity · light to heavy':'';
      dock.key.querySelector('i').style.background='';
      label.textContent='Loading…';
      note.textContent='';
      load();
    };
    playback(false);
  }
  function pause(){clearInterval(timer);timer=null;playback(false);}
  function render(){
    const frame=frames[+slider.value];
    if(!frame)return;
    label.textContent=mode===3?stamp(frame.time).slice(6):stamp(frame.time);
    label.title=stamp(frame.time);
    slider.setAttribute('aria-valuetext',label.title);
    if(mode===2)setSun(frame.time);
    if(mode===3){
      ctx.clearRect(0,0,1024,512);
      if(frame.samples)paintSamples(frame.samples);
      else for(let y=14;y<498;y++){
        const lat=(.5-(y+.5)/512)*Math.PI;
        const row=512*(1-Math.asinh(Math.tan(lat))/Math.PI);
        ctx.drawImage(frame.canvas,0,row,1024,1,0,y,1024,1);
      }
      weather.setRadarCanvas(ctx.canvas);
    }
    if(mode===4){
      field=frame.data;ctx.clearRect(0,0,1024,512);last=0;
      for(let step=0;step<10;step++)tick(performance.now(),true);
    }
    invalidate();
  }
  function tick(time,force=false){
    if(!field||(!force&&(reduced.matches||time-last<40)))return false;
    last=time;
    ctx.globalCompositeOperation='destination-out';
    ctx.fillStyle='rgba(0,0,0,.095)';ctx.fillRect(0,0,1024,512);
    ctx.globalCompositeOperation='source-over';ctx.lineWidth=1.5;
    for(const p of particles){
      if(p[2]++>60||p[1]<34||p[1]>478){p[0]=Math.random()*1024;p[1]=34+Math.random()*444;p[2]=0;}
      const x=p[0]/128,y=T.MathUtils.clamp(p[1]*6/512-.5,0,4.999);
      const col=Math.floor(x),row=Math.floor(y);
      const sample=k=>{
        const pair=r=>T.MathUtils.lerp(field[r*8+col][k],field[r*8+(col+1)%8][k],x-col);
        return T.MathUtils.lerp(pair(row),pair(row+1),y-row);
      };
      ctx.strokeStyle=`hsl(${42+sample(2)*1.55},95%,70%)`;
      ctx.beginPath();ctx.moveTo(p[0],p[1]);
      p[0]+=sample(0)*.32/Math.max(.3,Math.sin(p[1]*Math.PI/512));p[1]+=sample(1)*.32;
      ctx.lineTo(p[0],p[1]);ctx.stroke();p[0]=(p[0]+1024)%1024;
    }
    texture.needsUpdate=true;return true;
  }
  async function load(){
    const id=++revision;
    const json=async url=>{
      const response=await fetch(url,{signal,cache:'no-store'});
      if(!response.ok)throw Error();
      return response.json();
    };
    let next=[];
    try{
      if(mode===2){
        const time=now();
        next=Array.from({length:145},(_,i)=>({time:time+i*600000}));
        note.textContent='Sunrise & sunset · Next 24 hours · Close to restore live lighting';
      }else if(mode===3 && layer!=='Rain'){
        next=await modelFrames();
      }else if(mode===3){
        note.innerHTML='<a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a> · Radar coverage varies by region';
        const radar=await json('https://api.rainviewer.com/public/weather-maps.json');
        for(const f of radar.radar.past.slice(-6).reverse()){
          if(signal.aborted||id!==revision)return;
          const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
          const tiles=await Promise.allSettled(Array.from({length:16},async(_,j)=>{
            const x=j%4,y=Math.floor(j/4);
            const res=await fetch(`${radar.host}${f.path}/256/2/${x}/${y}/2/1_1.png`,{signal});
            if(!res.ok)throw Error();
            const image=await createImageBitmap(await res.blob());
            canvas.getContext('2d').drawImage(image,x*256,y*256);image.close();
          }));
          if(signal.aborted||id!==revision)return;
          if(tiles.every(t=>t.status==='rejected'))break;
          if(tiles.some(t=>t.status==='rejected'))note.textContent='RainViewer · Incomplete radar coverage';
          next.unshift({time:f.time*1000,canvas});
          if(next.length===1&&!frames.length&&!signal.aborted&&id===revision){frames=[next[0]];slider.value=0;render();}
        }
      }else{
        note.innerHTML='<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · Interpolated 10 m wind · Gold dry / blue humid';
        const grid=Array.from({length:48},(_,i)=>[75-30*Math.floor(i/8),-180+45*(i%8)]);
        const rows=await json(`https://api.open-meteo.com/v1/forecast?latitude=${grid.map(p=>p[0])}&longitude=${grid.map(p=>p[1])}&hourly=wind_speed_10m,wind_direction_10m,relative_humidity_2m&wind_speed_unit=ms&timeformat=unixtime&past_hours=12&forecast_hours=1`);
        if(rows.length!==48)throw Error();
        rows[0].hourly.time.forEach((time,i)=>{
          const data=rows.map(({hourly:h})=>{
            const speed=h.wind_speed_10m[i],angle=h.wind_direction_10m[i],rh=h.relative_humidity_2m[i];
            if(![speed,angle,rh].every(Number.isFinite))throw Error();
            return [-speed*Math.sin(angle*Math.PI/180),speed*Math.cos(angle*Math.PI/180),rh];
          });
          next.push({time:time*1000,data});
        });
      }
      if(!next.length)throw Error();
      if(signal.aborted||id!==revision)return;
      frames=next;
      slider.max=frames.length-1;slider.value=mode===2?0:slider.max;
      slider.disabled=play.disabled=frames.length<2;render();
    }catch{
      if(!signal.aborted&&id===revision)label.textContent=frames.length?'Refresh failed · '+stamp(frames[+slider.value].time):'Data unavailable · Retry with Latest';
    }
  }
  slider.oninput=()=>{pause();render();};
  play.onclick=()=>{
    if(timer)return pause();
    playback(true);
    timer=setInterval(()=>{slider.value=(+slider.value+1)%frames.length;render();},mode===2?120:950);
  };
  latest.onclick=()=>{pause();model=null;load();};
  load();
  if(mode!==2)request=setInterval(()=>{if(!timer&&!document.hidden&&+slider.value===+slider.max)load();},mode===3?600000:3600000);
  return {tick,destroy(){pause();clearInterval(request);if(mode===3)weather.setRadarCanvas(null);if(overlay){scene.remove(overlay);dispose(overlay);texture.dispose();}invalidate();}};
}
