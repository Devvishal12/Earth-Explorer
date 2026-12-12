// Footprints are from OpenStreetMap. A missing mapped footprint is left unavailable.
const earthRadius = 6371008.8;
const radians = Math.PI / 180;

export function localMeters([longitude,latitude],[originLongitude,originLatitude]) {
  return [
    (longitude-originLongitude)*radians*earthRadius*Math.cos(originLatitude*radians),
    (latitude-originLatitude)*radians*earthRadius,
  ];
}

function containsOrigin(ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [x,y] = ring[i-1];
    const [a,b] = ring[i];
    if ((y>0)!==(b>0) && x-y*(a-x)/(b-y)>0) inside = !inside;
  }
  return inside;
}

function distanceToRing(ring) {
  let distance = Infinity;
  for (let i=1;i<ring.length;i++) {
    const [x,y] = ring[i-1];
    const dx = ring[i][0]-x, dy = ring[i][1]-y;
    const length = dx*dx+dy*dy;
    const t = length ? Math.max(0,Math.min(1,-(x*dx+y*dy)/length)) : 0;
    distance = Math.min(distance,Math.hypot(x+t*dx,y+t*dy));
  }
  return distance;
}

function sameName(a,b) {
  const clean = name => name?.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  return !!a && clean(a) === clean(b);
}

function toFootprint(elements,target) {
  const nodes = new Map(elements.filter(item => item.type === 'node').map(node => [node.id,[node.lon,node.lat]]));
  const ways = new Map(elements.filter(item => item.type === 'way').map(way => [way.id,way]));
  const candidates = [];
  function ringFor(ids) {
    if (ids?.length < 4 || ids?.[0] !== ids?.at(-1)) return undefined;
    const points = ids.map(id => nodes.get(id));
    return points.every(Boolean) ? points : undefined;
  }
  function collect(item,rings) {
    if (!rings?.length || rings.some(ring => !ring)) return;
    const metric = rings.map(ring => ring.map(point => localMeters(point,target.point)));
    const inside = containsOrigin(metric[0]) && !metric.slice(1).some(containsOrigin);
    const distance = inside ? 0 : distanceToRing(metric[0]);
    const named = sameName(item.tags.name,target.name) || sameName(item.tags['name:en'],target.name);
    if (!named && !inside || distance > 160) return;
    const score = (named ? 0 : 200) + distance + (item.type==='relation' ? -1 : 0);
    candidates.push({rings,id:item.id,type:item.type,tags:item.tags,score});
  }
  for (const way of ways.values()) {
    if (way.tags?.building && way.tags.building!=='no') collect(way,[ringFor(way.nodes)]);
  }
  for (const relation of elements) {
    if (relation.type!=='relation' || relation.tags?.type!=='multipolygon' || !relation.tags.building || relation.tags.building==='no') continue;
    const members = relation.members.filter(member => member.type==='way');
    const outer = members.filter(member => member.role==='outer');
    if (outer.length!==1) continue;
    const rings = [ringFor(ways.get(outer[0].ref)?.nodes),
      ...members.filter(member => member.role==='inner').map(member => ringFor(ways.get(member.ref)?.nodes))];
    collect(relation,rings);
  }
  return candidates.sort((a,b) => a.score-b.score)[0];
}

export async function getBuildingFootprint(target,signal) {
  const localAssets = {
    'Rashtrapati Bhavan':'rashtrapati-bhavan',
    'Taj Mahal':'taj-mahal',
    'Red Fort':'red-fort-lahori-gate',
  };
  const key = localAssets[target.name];
  if (key) {
    const local = await fetch('./assets/' + key + '-footprint.json',{signal});
    if (local.ok) return local.json();
  }
  const [lon,lat] = target.point;
  const dy = .002;
  const dx = dy / Math.max(.2,Math.cos(lat*radians));
  if (lon-dx < -180 || lon+dx > 180 || Math.abs(lat)+dy>90) return undefined;
  const url = new URL('https://api.openstreetmap.org/api/0.6/map.json');
  url.searchParams.set('bbox',[lon-dx,lat-dy,lon+dx,lat+dy].map(value=>value.toFixed(6)).join(','));
  const response = await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(8500)])});
  if (!response.ok) return undefined;
  const data = await response.json();
  return toFootprint(data.elements || [],target);
}
