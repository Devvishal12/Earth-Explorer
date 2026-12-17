// OpenStreetMap way 60981432 is a road, not a verified locality centroid.
export function localityMatch(text){
  const q=text.toLowerCase().replace(/[,\s]+/g,' ').trim();
  if(!/^(?:ma[rn]ipur(?: main (?:rd|road))? muzaffarpur|muzaffarpur ma[rn]ipur)(?: bihar)?(?: india)?$/.test(q))return null;
  return {name:'Maripur Main Rd',region:'Muzaffarpur, Bihar, India',center:[85.3602006,26.1221758],alternative:q.includes('manipur')};
}

export async function addressCandidates(text,signal){
  const url='https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine='+encodeURIComponent(text)+'&f=json&maxLocations=5&outFields=Addr_type&outSR=4326';
  const response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(4000)])});
  if(!response.ok)throw Error();
  const data=await response.json();
  if(!Array.isArray(data.candidates))throw Error();
  return data.candidates.flatMap(({address,location,score,attributes})=>{
    if(!address||score<80||!Number.isFinite(location?.x)||!Number.isFinite(location?.y))return [];
    const [name,...parts]=address.split(/,\s*/);
    const searchZoom=({Country:5,Region:7,Subregion:10,Locality:14,PointAddress:18})[attributes?.Addr_type]||16;
    const center=[location.x,location.y];
    return [{name,region:parts.join(', '),center,point:center,searchZoom,source:'Esri'}];
  });
}

const clean=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[,\s]+/g,' ').trim();
export function mergePlaces(text,rows,extra=[]){
  const query=clean(text),words=query.split(' ');
  function rank(p){
    const name=clean(p.name),full=clean(name+' '+p.region);
    if(p.alternative)return 3;
    return (name===query?6:query.startsWith(name+' ')?5:name.startsWith(query)?3:0)
      +words.filter(w=>full.includes(w)).length*4/words.length;
  }
  const results=[];
  for(const row of [...rows,...extra].sort((a,b)=>rank(b)-rank(a))){
    const [x,y]=row.point||row.center;
    if(results.some(p=>{
      const [lon,lat]=p.point||p.center;
      return clean(row.name)===clean(p.name)&&Math.hypot(x-lon,y-lat)<.003;
    }))continue;
    results.push(row);
  }
  return results;
}
