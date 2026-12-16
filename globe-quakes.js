import * as T from './vendor/three.module.min.js';

const hours={hour:1,day:24,week:168};
const palette=['#ffcf52','#ff8736','#ff465c','#e982ff'];
const band=m=>m>=6?3:m>=4.5?2:m>=3?1:0;
const size=m=>8+2*T.MathUtils.clamp(m,0,8);

export function mountQuakes({host,scene,camera,renderer,signal,surfacePoint,surface,utcNow,invalidate}){
  const control=document.createElement('div');
  control.innerHTML=`<style>
    .quake-tools{font-size:12px;margin:6px 0 10px}
    .quake-tools label{display:flex;align-items:center;justify-content:space-between;gap:4px}
    .quake-tools select{color:var(--ink);background:var(--surface);padding:5px;border:1px solid var(--line);border-radius:7px;font:inherit}
    .quake-tools small:not([hidden]){display:block;font-size:11px;line-height:1.6}
    .quake-tools i{display:inline-block;border-radius:50%;width:8px;height:8px;margin-right:3px}
    .quake-card{position:absolute;z-index:5;right:12px;top:78px;width:min(274px,calc(100% - 24px));box-sizing:border-box;background:#071629f5;color:#f4f9ff;border:1px solid #62859d;border-radius:14px;padding:14px;font:13px/1.5 system-ui}
    .quake-card button{background:#213c54;color:white;border:0;border-radius:8px;padding:6px 10px;cursor:pointer}
    .quake-card a{color:#9be5ff}
    .quake-card strong{display:block;font-size:16px;margin:6px 0}
    .quake-card [data-close]{float:right}
    .quake-card nav{display:flex;align-items:center;gap:6px;margin-top:8px}
    #globe:has(#surface-stage:not([hidden])) .quake-card{display:none}
  </style><label>Earthquakes · USGS<select aria-label="Earthquake time range">
    <option value="hour">1 hour</option><option value="day" selected>24 hours</option><option value="week">7 days</option><option value="off">Off</option>
  </select></label><small role="status"></small><small>Magnitude · ${['<3','3–4.4','4.5–5.9','6+'].map((v,i)=>`<i style="background:${palette[i]}"></i>${v}`).join(' ')}</small>`;
  control.className='quake-tools';
  document.getElementById('core-tunnel-toggle').before(control);
  const select=control.querySelector('select'),status=control.querySelector('[role=status]');
  const card=document.createElement('aside');
  card.className='quake-card';
  card.hidden=true;
  card.setAttribute('aria-label','Earthquake details');
  card.innerHTML=`<button data-close aria-label="Close earthquake details">×</button>USGS · Earthquake<strong></strong><div></div><a target="_blank" rel="noopener">USGS event ↗</a><nav><button aria-label="Previous nearby earthquake">‹</button><span></span><button aria-label="Next nearby earthquake">›</button></nav>`;
  host.parentElement.append(card);
  const close=()=>{card.hidden=true;};
  card.querySelector('[data-close]').onclick=close;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!card.hidden){e.stopImmediatePropagation();close();}},{capture:true,signal});
  const uniforms={radius:{value:1},pixelRatio:{value:renderer.getPixelRatio()},phase:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,depthTest:false,toneMapped:false,
    vertexShader:`attribute float diameter;attribute vec3 tint;attribute float latest;
      uniform float radius,pixelRatio,phase;varying vec3 rgb;varying float pulse;
      void main(){
        vec3 p=position*radius;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        if(dot(cameraPosition-p,position)<=0.)gl_Position=vec4(2.,2.,2.,1.);
        gl_PointSize=(diameter+latest*phase*9.)*pixelRatio;
        rgb=tint;pulse=latest*phase;
      }`,
    fragmentShader:`varying vec3 rgb;varying float pulse;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float edge=1.-smoothstep(.84,1.,r);
        float ring=smoothstep(.45,.66,r);
        float center=1.-smoothstep(.19,.34,r);
        gl_FragColor=vec4(mix(rgb*.32,rgb,max(ring,center)),edge*(.42+.58*max(ring,center))*(1.-.28*pulse));
        #include <colorspace_fragment>
      }`
  });
  const points=new T.Points(new T.BufferGeometry(),material);
  points.frustumCulled=false;
  points.renderOrder=12;
  scene.add(points);
  let events=[],request,next=0;
  function populate(rows){
    events=rows;
    const positions=[],colors=[],sizes=[],latest=[];
    for(const [i,event] of rows.entries()){
      event.point.toArray(positions,positions.length);
      new T.Color(palette[band(event.mag)]).toArray(colors,colors.length);
      sizes.push(size(event.mag));
      latest.push(i===0?1:0);
    }
    const geometry=new T.BufferGeometry();
    for(const [name,array,n] of [['position',positions,3],['tint',colors,3],['diameter',sizes,1],['latest',latest,1]])
      geometry.setAttribute(name,new T.Float32BufferAttribute(array,n));
    points.geometry.dispose();
    points.geometry=geometry;
    invalidate();
  }
  async function refresh(){
    const range=select.value;
    if(!hours[range]||document.hidden||host.hidden||Date.now()<next)return;
    next=Date.now()+300000;
    request?.abort();
    const current=request=new AbortController();
    if(!events.length)status.textContent='Loading USGS events…';
    try{
      const res=await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_'+range+'.geojson',
        {signal:AbortSignal.any([current.signal,signal,AbortSignal.timeout(18000)])});
      if(!res.ok)throw Error();
      const feed=await res.json();
      if(current!==request||signal.aborted||current.signal.aborted)return;
      const now=utcNow(),start=now-hours[range]*3600000;
      const rows=[];
      for(const {properties:p,geometry} of feed.features){
        const [lon,lat,depth]=geometry?.coordinates||[];
        if(p.type!=='earthquake'||![lon,lat,p.mag,p.time].every(Number.isFinite)||p.time<start||p.time>now)continue;
        rows.push({...p,depth,lat,lon,point:surfacePoint(lon,lat)});
      }
      populate(rows.sort((a,b)=>b.time-a.time));
      status.textContent=rows.length+' worldwide · Tap a ring for details';
    }catch{
      if(current!==request||signal.aborted||current.signal.aborted)return;
      next=Date.now()+60000;
      status.textContent=events.length?'USGS refresh failed · Last data shown':'USGS unavailable · Retrying';
    }
  }
  select.onchange=()=>{
    request?.abort();next=0;close();populate([]);
    control.lastElementChild.hidden=select.value==='off';
    status.textContent='';
    refresh();
  };
  const projected=new T.Vector3();
  function pick(x,y,touch){
    if(!points.visible||!events.length)return false;
    const rect=renderer.domElement.getBoundingClientRect(),hits=[];
    for(const event of events){
      if(event.point.dot(camera.position)<=uniforms.radius.value)continue;
      projected.copy(event.point).multiplyScalar(uniforms.radius.value).project(camera);
      if(Math.abs(projected.z)>1)continue;
      const distance=Math.hypot((projected.x+1)*rect.width/2+rect.left-x,(1-projected.y)*rect.height/2+rect.top-y);
      if(distance<=size(event.mag)/2+(touch?6:2))hits.push({event,distance});
    }
    if(!hits.length){close();return false;}
    hits.sort((a,b)=>a.distance-b.distance);
    const nav=card.querySelector('nav'),link=card.querySelector('a');
    let index=0;
    function show(){
      const e=hits[index].event;
      card.querySelector('strong').textContent='M '+e.mag.toFixed(1)+' · '+(e.place||[e.lat,e.lon].join(', '));
      card.querySelector('div').textContent='Depth '+(Number.isFinite(e.depth)?e.depth.toFixed(1)+' km':'unknown')+' · '+new Date(e.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST';
      link.hidden=!/^https:\/\/earthquake\.usgs\.gov\//.test(e.url);
      if(!link.hidden)link.href=e.url;
      nav.style.display=hits.length>1?'flex':'none';
      nav.querySelector('span').textContent=(index+1)+' / '+hits.length+' nearby';
      card.hidden=false;
    }
    nav.firstElementChild.onclick=()=>{index=(index+hits.length-1)%hits.length;show();};
    nav.lastElementChild.onclick=()=>{index=(index+1)%hits.length;show();};
    show();
    return true;
  }
  signal.addEventListener('abort',()=>{request?.abort();control.remove();card.remove();},{once:true});
  return {pick,refresh,update(time,enabled,motion){
    points.visible=enabled&&events.length>0;
    uniforms.radius.value=surface.radius;
    uniforms.phase.value=motion?(time%2300)/2300:0;
    return points.visible&&motion;
  }};
}
