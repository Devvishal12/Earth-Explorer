export function showWeather(map,caption,lat,lon,signal,leaflet,weatherLayer,windLayer){
  const layer=document.createElement('canvas');
  layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:410';
  layer.setAttribute('aria-hidden','true');
  const ctx=layer.getContext('2d');
  if(!ctx)return;
  const button=document.createElement('button');
  button.type='button';
  button.style.cssText='display:block;margin:4px 0 0;font-size:12px;white-space:normal';
  button.textContent='Local weather…';
  button.title='Open-Meteo · Toggle illustrated weather effects';
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let enabled,wind,frame,timer,weather,elapsed=0,last=0;
  caption.append(button);
  map.append(layer);
  const particles=Array.from({length:180},()=>[Math.random(),Math.random(),.55+Math.random()*.45]);
  const wrap=v=>v-Math.floor(v);
  function draw(now){
    if(now-last<33){frame=requestAnimationFrame(draw);return;}
    elapsed+=Math.min(now-last,80)/1000;
    last=now;
    const w=layer.width,h=layer.height;
    ctx.clearRect(0,0,w,h);
    const {weather_code:code,cloud_cover:cloud,wind_speed_10m:speed,wind_direction_10m:dir,precipitation:mm,is_day:day}=weather;
    const angle=dir*Math.PI/180;
    const dx=-Math.sin(angle)*Math.min(speed,80),dy=Math.cos(angle)*Math.min(speed,80);
    const fog=code===45||code===48;
    const snow=(code>=71&&code<=77)||code===85||code===86;
    const wet=mm>0||code>=51;
    if(enabled){
      if(!cloud&&!wet&&!fog&&day){
        const glow=ctx.createRadialGradient(w*.28,h*.15,0,w*.28,h*.15,w*.38);
        glow.addColorStop(0,'rgba(255,229,150,'+(.19+.04*Math.sin(elapsed))+')');
        glow.addColorStop(1,'rgba(255,225,140,0)');
        ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
      }
      for(let i=0;i<(fog?14:Math.ceil(cloud/9));i++){
        const [a,b,s]=particles[i],r=w*.36*s;
        const x=(wrap(a+elapsed*dx*s/9000)*2-.5)*w,y=(wrap(b+elapsed*dy*s/6000)*1.6-.3)*h;
        ctx.save();ctx.translate(x,y);ctx.scale(1,fog ? .24 : .58);
        const g=ctx.createRadialGradient(0,0,0,0,0,r);
        g.addColorStop(0,fog?'#eef6ff66':'#eaf2ff38');g.addColorStop(1,'#eaf2ff00');
        ctx.fillStyle=g;ctx.fillRect(-r,-r,r*2,r*2);ctx.restore();
      }
      ctx.beginPath();
      const count=wet?Math.min(180,48+mm*24):0;
      for(let i=0;i<count;i++){
        const [a,b,s]=particles[i];
        const vx=dx*2,vy=wet?(snow?55:380):dy*2;
        const x=wrap(a+elapsed*vx*s/w)*w,y=wrap(b+elapsed*vy*s/h)*h;
        ctx.moveTo(x,y);
        if(snow)ctx.arc(x,y,2*s,0,Math.PI*2);
        else ctx.lineTo(x+vx*s*(wet ? .035 : .55),y+vy*s*(wet ? .035 : .55));
      }
      ctx.fillStyle='#ffffffcf';ctx.strokeStyle=wet?'#b7eaffbd':'#dcf8ffa6';
      ctx.lineWidth=1.4;
      if(snow)ctx.fill();else ctx.stroke();
    }
    if(wind && speed>0){
      const ux=-Math.sin(angle),uy=Math.cos(angle);
      const velocity=Math.min(180,16+speed*3);
      ctx.lineCap='round';
      for(let i=0;i<Math.min(160,w*h/4200);i++){
        const [a,b,s]=particles[i];
        const x=wrap(a+elapsed*velocity*s*ux/w)*w,y=wrap(b+elapsed*velocity*s*uy/h)*h;
        const length=(14+velocity*.22)*s;
        const tailX=x-ux*length,tailY=y-uy*length;
        const trail=ctx.createLinearGradient(tailX,tailY,x,y);
        trail.addColorStop(0,'#36dcff00');
        trail.addColorStop(.75,'#67edffb8');
        trail.addColorStop(1,'#ffffff');
        ctx.strokeStyle=trail;ctx.lineWidth=2*s;
        ctx.beginPath();ctx.moveTo(tailX,tailY);ctx.lineTo(x,y);ctx.stroke();
      }
    }
    frame=requestAnimationFrame(draw);
  }
  function sync(){
    cancelAnimationFrame(frame);
    enabled=leaflet.hasLayer(weatherLayer);
    wind=leaflet.hasLayer(windLayer);
    button.setAttribute('aria-pressed',String(enabled));
    layer.hidden=(!enabled&&!wind)||!weather;
    if(weather){
      const c=weather.weather_code;
      const condition=c>=95?'Thunderstorms':c===85||c===86||(c>=71&&c<=77)?'Snow':c>=51?'Rain':c>=45?'Fog':c===0?'Clear':'Cloudy';
      button.textContent=condition+' · '+weather.temperature_2m+'°C · Wind '+weather.wind_speed_10m+' km/h · FX '+(enabled?'On':'Off');
      if((enabled||wind)&&!document.hidden)frame=requestAnimationFrame(draw);
    }
  }
  const resize=new ResizeObserver(()=>{
    layer.width=Math.max(1,map.clientWidth);layer.height=Math.max(1,map.clientHeight);
  });
  resize.observe(map);
  for(const group of [weatherLayer,windLayer])group.on('add remove',sync);
  motion.addEventListener('change',()=>{
    if(motion.matches){weatherLayer.remove();windLayer.remove();}
  },{signal});
  document.addEventListener('visibilitychange',sync,{signal});
  signal.addEventListener('abort',()=>{
    for(const group of [weatherLayer,windLayer])group.off('add remove',sync);
    clearTimeout(timer);cancelAnimationFrame(frame);resize.disconnect();button.remove();layer.remove();
  },{once:true});
  async function refresh(){
    try{
      const fields='temperature_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,precipitation,is_day';
      const res=await fetch('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&current='+fields,
        {signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});
      if(!res.ok)throw Error();
      const {current}=await res.json();
      if(signal.aborted)return;
      if(!fields.split(',').every(k=>Number.isFinite(current?.[k])))throw Error();
      weather=current;
      sync();
    }catch{
      if(signal.aborted)return;
      weather=null;sync();button.textContent='Weather unavailable · Retry';
    }
    timer=setTimeout(refresh,weather?900000:60000);
  }
  button.onclick=()=>{
    if(weather){if(enabled)weatherLayer.remove();else weatherLayer.addTo(leaflet);}
    else if(button.textContent.includes('Retry')){clearTimeout(timer);button.textContent='Local weather…';refresh();}
  };
  refresh();
}
