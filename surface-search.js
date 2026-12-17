import {localityMatch,addressCandidates,mergePlaces} from './locality-match.js';
export function mountSearch(map,caption,visit){
  const box=document.createElement('div');
  box.className='surface-search';
  box.innerHTML=`<style>
    .surface-search{position:relative;flex:1 1 240px;min-width:0;max-width:360px}
    .surface-search input{box-sizing:border-box;width:100%;padding:10px 14px;border:1px solid var(--line,#81909f);border-radius:24px;font:inherit;font-size:16px;background:var(--surface);color:var(--ink)}
    .surface-search section{position:absolute;inset:calc(100% + 5px) 0 auto;z-index:10;padding:8px;max-height:42dvh;overflow:auto;background:var(--surface);color:var(--ink);border-radius:12px;box-shadow:0 4px 18px #0004;font-size:14px}
    .surface-controls .surface-search button{display:block;width:100%;text-align:left;background:transparent;color:inherit;box-shadow:none;border:none;padding:10px;white-space:normal;overflow-wrap:anywhere}
    .surface-controls .surface-search button:is(:hover,:focus){background:#739ac833;color:inherit;transform:none}
    .surface-search small{display:block;opacity:.8;margin-top:3px}
    @media(max-width:650px){.surface-search{flex-basis:100%;max-width:none}}
  </style><input type="search" placeholder="Search places worldwide" aria-label="Search places worldwide" autocomplete="off"><section hidden aria-label="Places" aria-live="polite"></section>`;
  caption.before(box);
  const input=box.querySelector('input'),list=box.querySelector('section');
  let timer,request;
  function close(){
    clearTimeout(timer);request?.abort();list.hidden=true;list.replaceChildren();
  }
  async function lookup(text,signal){
    const {lat,lng}=map.getCenter();
    const q=encodeURIComponent(text);
    async function read(url){
      const res=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(5500)])});
      if(!res.ok)throw Error();
      return res.json();
    }
    const local=localityMatch(text);
    let found=local?[{...local,point:local.center,searchZoom:16}]:[];
    function add(name,parts,point,searchZoom){
      if(!name||!point?.every(Number.isFinite)||point.length!==2)return;
      const [x,y]=point;
      if(found.some(p=>p.name===name&&Math.hypot(p.point[0]-x,p.point[1]-y)<.002))return;
      const region=[...new Set(parts.filter(v=>v&&v!==name))].join(', ');
      found.push({name,region,point,searchZoom});
    }
    const coords=text.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if(coords&&Math.abs(+coords[1])<=90&&Math.abs(+coords[2])<=180){
      add(text,[],[+coords[2],+coords[1]],16);
    }else{
      const base='https://photon.komoot.io/api/?lang=en&limit=5&q='+q;
      const results=await Promise.allSettled([
        read(base+'&lat='+lat+'&lon='+map.getCenter().wrap().lng),
        read(base),
        addressCandidates(text,signal),
        read('https://geocoding-api.open-meteo.com/v1/search?count=5&name='+q)
      ]);
      if(signal.aborted)return;
      if(!local&&results.every(r=>r.status==='rejected')){
        list.textContent='Search unavailable. Try again or enter latitude, longitude.';return;
      }
      for(const result of results){
        for(const {properties:p,geometry:g} of result.value?.features||[]){
          const zoom={country:5,state:7,county:10,city:13,town:14,village:15,street:17};
          add(p.name||p.street,[p.city||p.town||p.village||p.district||p.county,p.state,p.country],g.coordinates,zoom[p.type]||16);
        }
        for(const p of result.value?.results||[]){
          add(p.name,[p.admin3,p.admin2,p.admin1,p.country],[p.longitude,p.latitude],p.feature_code?.startsWith('PCL')?5:13);
        }
      }
      const distance=p=>Math.hypot(p.point[0]-lng,p.point[1]-lat);
      found.sort((a,b)=>Number(b.name.toLowerCase()===text.toLowerCase())-Number(a.name.toLowerCase()===text.toLowerCase())||distance(a)-distance(b));
      found=mergePlaces(text,found,results[2].value);
    }
    list.textContent=found.length?'Places':'No matches. Try adding a city or country.';
    for(const place of found){
      const row=document.createElement('button'),detail=document.createElement('small');
      row.dataset.alternative=String(!!place.alternative);row.type='button';row.textContent=place.name;detail.textContent=(place.alternative?'Similar name · ':'')+place.region+(place.source?' · '+place.source:'');
      row.append(detail);list.append(row);
      row.onclick=()=>{close();input.value='';input.blur();visit({...place,name:[place.name,place.region].filter(Boolean).join(', ')});};
    }
  }
  input.oninput=()=>{
    close();
    const text=input.value.trim();
    if(text.length<2)return;
    request=new AbortController();
    list.hidden=false;list.textContent='Searching…';
    timer=setTimeout(()=>lookup(text,request.signal),450);
  };
  input.onfocus=()=>{if(input.value)input.oninput();};
  box.onkeydown=e=>{
    const rows=[...list.querySelectorAll('button')];
    if(e.key==='Escape'){close();input.blur();}
    if(e.key==='Enter'&&e.target===input){e.preventDefault();if(rows[0]?.dataset.alternative!=='true')rows[0]?.click();else rows[0]?.focus();}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      (rows[rows.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)]||input).focus();
    }
  };
  document.addEventListener('pointerdown',e=>{if(!box.contains(e.target))close();});
  box.onfocusout=e=>{if(e.relatedTarget&&!box.contains(e.relatedTarget))close();};
}
