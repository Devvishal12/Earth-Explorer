const profiles = [
  {
    name:'Crust', depth:'Surface to Moho', heat:'~0–700 °C', thickness:'5–70 km', state:'Solid rock',
    composition:'Oceanic crust is mostly basalt and gabbro. Continental crust contains a wider mix of rocks, including granite.',
    summary:'The crust forms the continents and ocean floors. It is thinnest beneath oceans and thickest beneath large mountain ranges.',
    process:'New oceanic crust forms at spreading ridges. At deep trenches, older oceanic crust sinks into the mantle as part of a tectonic plate.',
    evidence:'Seismic waves speed up at the Moho, the boundary between crust and mantle. Its depth tells scientists how thick the crust is.'
  },
  {
    name:'Mantle',depth:'~35–2,890 km',heat:'~500–4,000 °C',thickness:'~2,855 km',state:'Mostly solid',
    composition:'Magnesium- and iron-rich silicate minerals dominate. Pressure transforms minerals such as olivine into denser structures at depth.',
    summary:'The mantle makes up most of Earth’s volume. Its hot rock can slowly change shape and flow over millions of years.',
    process:'Hot material rises and cooler, denser rock sinks. This circulation transfers heat and interacts with moving tectonic plates. Partial melting supplies magma to many volcanoes.',
    evidence:'Shear waves cross the mantle, showing that most of it is solid. Differences in wave speeds reveal descending slabs and hotter regions.'
  },
  {
    name:'Outer core',depth:'2,890–5,150 km',heat:'~4,000–5,500 °C',thickness:'~2,260 km',state:'Liquid metal',
    composition:'Mostly iron, with nickel and lighter elements. The exact proportions of the lighter elements remain uncertain.',
    summary:'The outer core is a moving ocean of liquid metal wrapped around the solid inner core.',
    process:'As Earth cools, heat and lighter elements released by the growing inner core drive convection. Earth’s rotation organizes these conducting currents, generating the planet’s magnetic field.',
    evidence:'Direct shear waves cannot cross liquid. Their absence on the far side of Earth, together with the bending of compressional waves, reveals this liquid shell.'
  },
  {
    name:'Inner core',depth:'5,150–6,371 km',heat:'~5,000–6,000 °C',thickness:'~1,221 km',state:'Solid metal',
    composition:'Mostly crystalline iron with nickel and smaller amounts of other elements. Pressure at the center reaches about 360 gigapascals.',
    summary:'At Earth’s center, extreme pressure keeps iron solid even at temperatures comparable to the Sun’s visible surface.',
    process:'As the planet loses heat, iron crystallizes at the boundary with the liquid outer core. This gradual growth releases heat and helps power the magnetic field.',
    evidence:'In 1936, Inge Lehmann used unexpected seismic arrivals to infer a distinct inner core. Waves travel at different speeds through it depending on their direction.'
  }
];

export function mountLayerProfile(host,inspect,close,signal){
  const stage=host.closest('#globe');
  const panel=document.createElement('aside');
  panel.className='country-profile';
  panel.id='earth-layer-profile';
  panel.hidden=true;
  panel.setAttribute('aria-labelledby','layer-title');
  panel.innerHTML=`<style>
    #globe.reading-layer :is(#globe-controls,#country-profile,#orbit-label){display:none}
    #globe.reading-layer #orbital-globe{width:calc(100% - min(440px,40%))}
    #earth-layer-profile .country-heading{position:sticky;top:-24px;background:var(--paper);z-index:1;padding:8px 0}
    #earth-layer-profile h2{font:700 2rem/1.15 'Playfair Display',serif;margin:14px 0}
    #earth-layer-profile h3{font-size:1rem;margin:20px 0 6px}
    #earth-layer-profile p:not(.kicker){margin:0;font-size:.91rem;line-height:1.65;color:var(--muted)}
    #earth-layer-profile nav,#earth-layer-profile dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:14px 0}
    #earth-layer-profile button{min-height:35px;padding:6px 8px;background:var(--surface);color:var(--ink);border:1px solid var(--site-card-border);border-radius:8px;font-size:.8rem;box-shadow:none}
    #earth-layer-profile button[aria-pressed=true]{background:#175984;color:white}
    #earth-layer-profile .country-heading button{width:36px;font-size:20px}
    #earth-layer-profile label,#earth-layer-profile dt,#earth-layer-profile small{font-size:.77rem;color:var(--muted)}
    #earth-layer-profile input{width:100%;accent-color:#418ac0}
    #earth-layer-profile dl{padding:12px 0;border-block:1px solid var(--site-card-border);row-gap:14px}
    #earth-layer-profile dd{font-size:.86rem;font-weight:600;margin:3px 0 0}
    #earth-layer-profile a{font-size:.85rem;color:var(--ink);text-decoration:underline}
    @media(max-width:760px){
      #globe.reading-layer:has(#orbit-tools) #orbital-globe{width:100%;height:42%;top:5%}
      #earth-layer-profile .country-heading{top:-18px}
      #globe #earth-layer-profile{height:53%;min-height:0;padding-bottom:calc(24px + env(safe-area-inset-bottom))}
    }
  </style>
  <div class="country-heading"><p class="kicker">Earth layers</p><button type="button" aria-label="Close Earth layers">×</button></div>
  <nav aria-label="Select Earth layer">${profiles.map(p=>`<button type="button">${p.name}</button>`).join('')}</nav>
  <label>Split Earth<input type="range" min="1" max="100" value="100"></label>
  <article></article>
  <h3>Sources</h3>
  <a href="https://pubs.usgs.gov/gip/interior/" target="_blank" rel="noopener">USGS · Inside the Earth ↗</a><br>
  <a href="https://science.nasa.gov/earth/facts/" target="_blank" rel="noopener">NASA · Earth facts ↗</a>`;
  stage.append(panel);
  const buttons=panel.querySelectorAll('nav button'),slider=panel.querySelector('input');
  const exit=panel.querySelector('.country-heading button');
  exit.onclick=close;
  buttons.forEach((button,i)=>button.onclick=()=>inspect(i));
  document.addEventListener('keydown',e=>{
    if(!panel.hidden&&e.key==='Escape'){e.stopImmediatePropagation();close();}
  },{capture:true,signal});
  signal.addEventListener('abort',()=>{stage.classList.remove('reading-layer');panel.remove();});
  return {
    open(change){
      slider.value=100;
      slider.oninput=()=>change(slider.value/100);
      stage.classList.add('reading-layer');
      panel.hidden=false;
      exit.focus({preventScroll:true});
    },
    show(index){
      const p=profiles[index];
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
      const stats=[['Depth',p.depth],['Temperature',p.heat],[index===3?'Radius':'Thickness',p.thickness],['Physical state',p.state]];
      panel.querySelector('article').innerHTML=`<h2 id="layer-title" aria-live="polite">${p.name}</h2><p>${p.summary}</p>
        <dl>${stats.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
        <small>Approximate values. Depth is measured from the surface. The model exaggerates crust thickness.</small>
        <h3>Composition</h3><p>${p.composition}</p><h3>How it works</h3><p>${p.process}</p><h3>How we know</h3><p>${p.evidence}</p>`;
      panel.scrollTop=0;
    },
    hide(){panel.hidden=true;stage.classList.remove('reading-layer');}
  };
}
