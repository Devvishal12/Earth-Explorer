import * as T from './vendor/three.module.min.js';

const layers = [
  ['Crust','0–35 km','0–700 °C',1,'#9b6440'],
  ['Mantle','35–2,890 km','500–4,000 °C',.968,'#d7501d'],
  ['Outer core','2,890–5,150 km','4,000–5,500 °C',.546,'#ff9a19'],
  ['Inner core','5,150–6,371 km','5,000–6,000 °C',.192,'#fff3ac']
];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
function interior(material) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36,1,.01,50);
  scene.background = new T.Color(0x040913);
  scene.add(new T.HemisphereLight(0xffffff,0x75839a,1.4));
  const sun = new T.DirectionalLight(0xfff4df,2);
  sun.position.set(-3,4,5);
  scene.add(sun);
  const pieces = [], caps = [];
  for(const sign of [-1,1]) {
    layers.forEach(([, , ,radius,color],i)=>{
      const group = new T.Group();
      const skin = new T.MeshStandardMaterial({color:i?color:0xffffff,roughness:.78});
      const shell = new T.Mesh(new T.SphereGeometry(radius,96,64,0,Math.PI),skin);
      const cap = new T.Mesh(new T.RingGeometry(layers[i+1]?.[3]||0,radius,160),new T.ShaderMaterial({
        side:T.DoubleSide, uniforms:{base:{value:new T.Color(color)},selected:{value:0}},
        vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 p;uniform vec3 base;uniform float selected;
        void main(){
          float r=length(p), a=atan(p.y,p.x);
          float flow=sin(17.*a+7.*sin(22.*r))+sin(61.*p.x+21.*p.y);
          float bands=sin(160.*r+flow*2.)*.09+sin(48.*r+flow)*.14;
          float grain=fract(sin(dot(p,vec2(353.,197.)))*4375.);
          gl_FragColor=vec4(base*(.94+bands+.12*grain+selected*.3)+.04*(1.-r),1.);
          #include <colorspace_fragment>
        }`
      }));
      cap.userData.layer=i;
      group.add(shell,cap);
      scene.add(group);
      pieces.push({group,skin,i,sign});
      caps.push(cap);
    });
  }
  return {scene,camera,caps,draw(t,aspect,selected,renderer){
    camera.aspect=aspect;
    camera.position.z=.8+Math.max(1.18, (1.2+t*.96)/aspect)/Math.tan(Math.PI/10);
    camera.updateProjectionMatrix();
    for(const {group,skin,i,sign} of pieces){
      if(!i && skin.map!==material.map){skin.map=material.map;skin.needsUpdate=true;}
      const k=T.MathUtils.smoothstep(t,i*.085,.74+i*.085);
      group.position.x=sign*k*(1.08-i*.115);
      group.position.z=i*.135*k;
      group.rotation.y=sign*(Math.PI/2+1.32*k);
    }
    caps.forEach(c=>c.material.uniforms.selected.value=Number(c.userData.layer===selected));
    renderer.render(scene,camera);
  }};
}

export function mountInstruments({host,scene,material,signal,utcNow,pointAt,surfacePoint,invalidate}){
  if(host.id!=='orbital-globe'||!document.querySelector('#core-tunnel-toggle'))return {section:()=>false,tick:()=>false};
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
  </style><div class="tool-row">${['Earth layers','Measure','Sunrise / set','Rain radar','Wind · RH'].map((name,i)=>`<button type="button" data-mode="${i}" aria-pressed="false">${name}</button>`).join('')}</div><div class="tool-detail"></div>`;
  document.querySelector('#core-tunnel-toggle').after(box);
  const detail=box.lastElementChild;
  let mode=-1, open=0, cut, selected=1, solarTime=null, cleanup, measure, wind, start;
  const buttons=[...box.querySelectorAll('[data-mode]')];
  function inspect(i){
    selected=i;
    detail.querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
    detail.querySelector('output').textContent=layers[i].slice(0,3).join(' · ')+' · Approximate ranges. Crust exaggerated.';
  }
  function select(i){
    cleanup?.(); cleanup=null; wind=null; solarTime=null; start=null;
    if(!open)delete box.dataset.cut;
    mode=i;
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    detail.replaceChildren();
    if(i===0){
      cut??=interior(material);
      box.dataset.cut='';
      detail.innerHTML='<output></output><div class="tool-row">'+layers.map(([name])=>`<button type="button">${name}</button>`).join('')+'</div>';
      detail.querySelectorAll('button').forEach((b,j)=>b.onclick=()=>inspect(j));
      inspect(selected);
    }else if(i===1){
      detail.innerHTML='<output>Tap two points for great-circle distance.</output>';
      measure=new T.Group(); scene.add(measure);
      cleanup=()=>{scene.remove(measure);dispose(measure);};
    }else if(i>=2){
      const controller=new AbortController();
      const timeline=mountTimeline(detail,i,controller.signal,utcNow,scene,invalidate,t=>solarTime=t);
      wind=timeline.tick;
      cleanup=()=>{controller.abort();timeline.destroy();};
    }
    invalidate();
    if(i>=0)box.scrollIntoView({block:'nearest'});
  }
  buttons.forEach((b,i)=>b.onclick=()=>select(i===mode?-1:i));
  for(const id of ['country-select','core-tunnel-toggle','spin','auto-spin']){
    document.getElementById(id).addEventListener(id==='country-select'?'change':'click',()=>select(-1),{capture:true,signal});
  }
  function pick(e){
    if(mode!==0 && mode!==1)return;
    if(mode===1 && e.type==='pointerdown')host.setPointerCapture(e.pointerId);
    e.stopImmediatePropagation();
    if(e.type!=='pointerup')return;
    if(mode===0){
      const rect=host.getBoundingClientRect(), ray=new T.Raycaster();
      ray.setFromCamera(new T.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),cut.camera);
      const hit=ray.intersectObjects(cut.caps)[0];
      if(hit)inspect(hit.object.userData.layer);
      return;
    }
    const coords=pointAt(e.clientX,e.clientY);
    if(!coords)return;
    const p=surfacePoint(...coords), output=detail.querySelector('output');
    if(!start){dispose(measure);measure.clear();start=p;output.textContent='Select the endpoint.';}
    else{
      const angle=start.angleTo(p);
      const axis=new T.Vector3().crossVectors(start,p);
      if(axis.lengthSq()<1e-14)axis.crossVectors(start,Math.abs(start.y)<.9?new T.Vector3(0,1,0):new T.Vector3(1,0,0));
      axis.normalize();
      const points=Array.from({length:129},(_,j)=>start.clone().applyAxisAngle(axis,angle*j/128).multiplyScalar(1.015+.11*Math.sin(Math.PI*j/128)));
      measure.add(new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:0xffce62})));
      output.textContent=(angle*6371).toLocaleString(undefined,{maximumFractionDigits:1})+' km · Tap to start again';
      start=null;
    }
    const pin=new T.Mesh(new T.SphereGeometry(.012,12,8),new T.MeshBasicMaterial({color:0xffce62}));
    pin.position.copy(p).multiplyScalar(1.015);measure.add(pin);invalidate();
  }
  for(const type of ['pointerdown','pointermove','pointerup'])host.addEventListener(type,pick,{capture:true,signal});
  signal.addEventListener('abort',()=>{cleanup?.();if(cut)dispose(cut.scene);box.remove();});
  return {get solarTime(){return solarTime;},tick:t=>wind?.(t),
    section(dt,camera,renderer){
      if(!open && mode!==0)return false;
      open=T.MathUtils.clamp(open+(mode===0?1:-1)*(reduced.matches?1:dt/950),0,1);
      if(!open){delete box.dataset.cut;return false;}
      cut.draw(open,camera.aspect,selected,renderer);return true;
    }};
}
function dispose(root){
  root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
}

function mountTimeline(panel,mode,signal,now,scene,invalidate,setSun){
  panel.innerHTML=`<output>Loading…</output><input aria-label="Playback time" type="range" min="0" disabled><div class="tool-row"><button type="button" disabled>Play</button><button type="button">Latest</button></div><small></small>`;
  const [label,slider,play,latest,note]=panel.querySelectorAll('output,input,button,small');
  let frames=[],timer,revision=0,overlay,ctx,texture,field,last=0,request=0;
  const stamp=t=>new Date(t).toISOString().slice(5,16).replace('T',' ')+' UTC';
  const particles=Array.from({length:650},()=>[Math.random()*1024,Math.random()*512,Math.random()*60]);
  if(mode!==2){
    const canvas=document.createElement('canvas');
    canvas.width=1024;canvas.height=512;ctx=canvas.getContext('2d');
    texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
    const geometry=new T.SphereGeometry(1.016,128,88);
    geometry.rotateY(-Math.PI/2);
    overlay=new T.Mesh(geometry,new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,opacity:.94}));
    overlay.renderOrder=5;
    scene.add(overlay);
  }
  function pause(){clearInterval(timer);timer=null;play.textContent='Play';}
  function render(){
    const frame=frames[+slider.value];
    if(!frame)return;
    label.textContent=stamp(frame.time);
    if(mode===2)setSun(frame.time);
    if(mode===3){
      ctx.clearRect(0,0,1024,512);
      for(let y=14;y<498;y++){
        const lat=(.5-(y+.5)/512)*Math.PI;
        const row=512*(1-Math.asinh(Math.tan(lat))/Math.PI);
        ctx.drawImage(frame.canvas,0,row,1024,1,0,y,1024,1);
      }
      texture.needsUpdate=true;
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
    play.textContent='Pause';
    timer=setInterval(()=>{slider.value=(+slider.value+1)%frames.length;render();},mode===2?120:950);
  };
  latest.onclick=()=>{pause();load();};
  load();
  if(mode!==2)request=setInterval(()=>{if(!timer&&!document.hidden&&+slider.value===+slider.max)load();},mode===3?600000:3600000);
  return {tick,destroy(){pause();clearInterval(request);if(overlay){scene.remove(overlay);dispose(overlay);texture.dispose();}invalidate();}};
}
