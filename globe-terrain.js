import * as T from './vendor/three.module.min.js';

const tau=2*Math.PI, earthRadius=6371000, base=1.00066;
const key=(z,x,y)=>z+'/'+x+'/'+y;
const latitude=y=>Math.atan(Math.sinh(Math.PI*(1-2*y)));
const mercator=lat=>.5-Math.asinh(Math.tan(lat*Math.PI/180))/tau;
const wrap=x=>x-Math.floor(x);
function point(x,y,r){
  const lon=(x-.5)*tau,lat=latitude(y),c=Math.cos(lat)*r;
  return new T.Vector3(c*Math.sin(lon),r*Math.sin(lat),c*Math.cos(lon));
}

function decode(image){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);
  const bytes=ctx.getImageData(0,0,256,256).data;
  const heights=new Float32Array(256*256);
  for(let i=0;i<heights.length;i++){
    const j=i*4;
    heights[i]=T.MathUtils.clamp(bytes[j]*256+bytes[j+1]+bytes[j+2]/256-32768,0,9000)/earthRadius;
  }
  canvas.width=0;
  return heights;
}

function sample(data,u,v){
  if(!data)return 0;
  const x=T.MathUtils.clamp(u*256-.5,0,255),y=T.MathUtils.clamp(v*256-.5,0,255);
  const i=Math.min(254,x|0),j=Math.min(254,y|0),k=i+256*j;
  const mix=T.MathUtils.lerp;
  return mix(mix(data[k],data[k+1],x-i),mix(data[k+256],data[k+257],x-i),y-j);
}

function patch(tile,image,dem){
  const {x,y,z}=tile,n=2**z,steps=z<7?16:32;
  const geometry=new T.PlaneGeometry(1,1,steps,steps);
  const {position,uv}=geometry.attributes;
  const scale=2**(z-image.z),ds=dem?2**(z-dem.z):1;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=1-uv.getY(i);
    const h=sample(dem?.data,(x%ds+u)/ds,(y%ds+v)/ds);
    const p=point((x+u)/n,(y+v)/n,base+h);
    position.setXYZ(i,p.x,p.y,p.z);
    uv.setXY(i,(x%scale+u)/scale,1-(y%scale+v)/scale);
  }
  geometry.computeVertexNormals();
  // Skirts cover subpixel gaps between independently sampled height tiles.
  const edge=[],stride=steps+1;
  for(let i=0;i<steps;i++)edge.push(i);
  for(let i=0;i<steps;i++)edge.push(i*stride+steps);
  for(let i=0;i<steps;i++)edge.push(position.count-1-i);
  for(let i=0;i<steps;i++)edge.push((steps-i)*stride);
  const indices=Array.from(geometry.index.array);
  for(const name of ['position','normal','uv']){
    const attr=geometry.attributes[name],size=attr.itemSize;
    const out=new Float32Array((attr.count+edge.length)*size);
    out.set(attr.array);
    edge.forEach((idx,i)=>{
      for(let k=0;k<size;k++)out[(attr.count+i)*size+k]=attr.array[idx*size+k]*(name==='position' ? .99991 : 1);
    });
    geometry.setAttribute(name,new T.BufferAttribute(out,size));
  }
  edge.forEach((a,i)=>{
    const j=(i+1)%edge.length,b=edge[j],c=position.count+i,d=position.count+j;
    indices.push(a,b,c,b,d,c);
  });
  geometry.setIndex(indices);
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({
    map:image.data,roughness:1,emissiveMap:image.data,emissive:0x909090,side:T.DoubleSide
  }));
  mesh.userData={image,dem};
  return mesh;
}

export function createTerrain(scene,host,invalidate){
  const group=new T.Group();
  scene.add(group);
  const credit=document.createElement('small');
  credit.style.cssText='position:absolute;right:8px;bottom:4px;font:10px system-ui;color:white;background:#08111dcc;pointer-events:none;padding:2px 5px';
  credit.textContent='Imagery © Esri & contributors · Elevation © Mapzen / AWS';
  credit.hidden=true;
  host.append(credit);
  const cache=new Map(),pending=new Map(),meshes=new Map(),failures=new Map();
  const frustum=new T.Frustum(),matrix=new T.Matrix4();
  let wanted=new Map(),disposed=false,previous='',retry,last=0;
  function release(mesh){
    group.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  async function load(job){
    const {id,z,x,y,dem}=job,controller=new AbortController();
    pending.set(id,controller);
    let bitmap;
    try{
      const url=dem?'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key(z,x,y)+'.png':
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'+key(z,y,x);
      const response=await fetch(url,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(14000)])});
      if(!response.ok || response.headers.get('blank-tile')==='true')throw Error();
      bitmap=await createImageBitmap(await response.blob(),{imageOrientation:dem?'none':'flipY',colorSpaceConversion:'none'});
      if(disposed||controller.signal.aborted||!wanted.has(id))return;
      const data=dem?decode(bitmap):new T.Texture(bitmap);
      if(!dem){
        data.colorSpace=T.SRGBColorSpace;
        data.anisotropy=2;
        data.needsUpdate=true;
        bitmap=null;
      }
      cache.set(id,{data,z,dem});
      previous='';
      invalidate();
    }catch{
      if(!controller.signal.aborted&&!disposed){
        failures.set(id,Date.now()+30000);
        if(!retry)retry=setTimeout(()=>{retry=null;previous='';invalidate();},30500);
      }
    }finally{
      bitmap?.close();
      pending.delete(id);
      if(!disposed)pump();
    }
  }
  function pump(){
    for(const job of wanted.values()){
      if(pending.size>=6)break;
      if(!pending.has(job.id)&&!cache.has(job.id)&&!(failures.get(job.id)>Date.now()))load(job);
    }
  }
  function trim(){
    for(const [id,item] of cache){
      if(!disposed && cache.size<=112)break;
      if(!disposed && wanted.has(id))continue;
      if(!item.dem){item.data.dispose();item.data.image.close();}
      cache.delete(id);
    }
    for(const id of failures.keys())if(!wanted.has(id))failures.delete(id);
  }
  function height(lon,lat){
    const u=wrap(lon/360+.5),v=mercator(lat);
    let h=0;
    for(let z=12;z>=6;z--){
      const x=u*2**z,y=v*2**z;
      const item=cache.get('d'+key(z,Math.floor(x),Math.floor(y)));
      if(item){h=sample(item.data,x%1,y%1);break;}
    }
    return base-1+h;
  }
  function update(camera,view,enabled,time){
    const altitude=view.radius-1;
    enabled=enabled&&altitude<1.55&&Math.abs(view.lat)<85.05;
    group.visible=enabled;
    credit.hidden=!enabled;
    const signature=enabled?[...camera.matrixWorld.elements,camera.aspect,host.clientHeight,altitude].join(','):'off';
    if(signature===previous)return;
    if(enabled&&time-last<65)return true;
    previous=signature;last=time;
    const tiles=[];
    if(enabled){
      const cos=Math.cos(view.lat*Math.PI/180);
      const target=host.clientHeight*2*Math.PI/(512*Math.tan(camera.fov*Math.PI/360));
      const z=T.MathUtils.clamp(Math.ceil(Math.log2(T.MathUtils.clamp(target,12,24)*cos/altitude)),4,17);
      const n=2**z,u=wrap(view.lon/360+.5),v=mercator(view.lat);
      const centerHeight=height(view.lon,view.lat)-base+1;
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      // Traverse only nodes near the view, including wrapped date-line neighbors.
      function visit(level,x,y){
        const count=2**level,cx=(x+.5)/count,cy=(y+.5)/count;
        const dx=Math.abs(cx-u),distance=Math.hypot(Math.min(dx,1-dx),cy-v);
        if(distance>18/n+.71/count)return;
        if(level>=3){
          const span=Math.cos(latitude(cy))/count;
          const r=4.6*span+Math.min(.001,span*2);
          if(!frustum.intersectsSphere(new T.Sphere(point(cx,cy,base+centerHeight),r)))return;
        }
        if(level===z || (level>=Math.max(3,z-3) && distance*count>1.85)){
          tiles.push({z:level,x,y,distance,id:key(level,x,y)});
          return;
        }
        for(let i=0;i<4;i++)visit(level+1,2*x+i%2,2*y+(i>>1));
      }
      visit(0,0,0);
      tiles.sort((a,b)=>a.distance-b.distance);
      tiles.splice(64);
    }
    wanted=new Map();
    function request(tile,z,dem,priority){
      const divisor=2**(tile.z-z),x=Math.floor(tile.x/divisor),y=Math.floor(tile.y/divisor);
      const id=(dem?'d':'i')+key(z,x,y);
      if(!wanted.has(id))wanted.set(id,{id,z,x,y,dem,priority});
      const entry=cache.get(id);
      if(entry){cache.delete(id);cache.set(id,entry);}
      return entry;
    }
    const keep=new Set();
    let built=0,remaining=false;
    for(const tile of tiles){
      const z=tile.z;
      const rank=tile.distance*2**z;
      let image=request(tile,z,false,1+rank),dem;
      if(z>=6)dem=request(tile,Math.min(z,12),true,1.35+rank);
      for(let l=z-1;l>=3;l--){
        const divisor=2**(z-l),suffix=key(l,Math.floor(tile.x/divisor),Math.floor(tile.y/divisor));
        if(!image && (cache.has('i'+suffix)||l===Math.max(3,z-2)))image=request(tile,l,false,rank*.3);
        if(!dem && l<=12 && cache.has('d'+suffix))dem=request(tile,l,true,1);
      }
      if(!image)continue;
      keep.add(tile.id);
      const old=meshes.get(tile.id);
      if(old?.userData.image===image&&old.userData.dem===dem)continue;
      if(built>=8 && !old){remaining=true;continue;}
      built++;
      if(old)release(old);
      const mesh=patch(tile,image,dem);
      meshes.set(tile.id,mesh);
      group.add(mesh);
    }
    for(const [id,mesh] of meshes)if(!keep.has(id)){release(mesh);meshes.delete(id);}
    wanted=new Map([...wanted].sort((a,b)=>a[1].priority-b[1].priority));
    for(const [id,c] of pending)if(!wanted.has(id))c.abort();
    trim();pump();
    if(remaining)previous="";
    return remaining;
  }
  function dispose(){
    disposed=true;clearTimeout(retry);
    for(const c of pending.values())c.abort();
    for(const mesh of meshes.values())release(mesh);
    scene.remove(group);credit.remove();trim();
  }
  return {height,update,dispose};
}
