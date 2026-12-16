(() => {
  const key = 'earth-explorer-theme';
  const system = matchMedia('(prefers-color-scheme: dark)');

  function storedTheme() {
    try {
      const stored = localStorage.getItem(key);
      return stored === 'dark' || stored === 'light' ? stored : null;
    } catch {
      return null;
    }
  }

  let choice = storedTheme();

  function applyTheme() {
    const mode = choice || (system.matches ? 'dark' : 'light');
    const changed = document.documentElement.dataset.theme !== mode;
    document.documentElement.dataset.theme = mode;
    const button = document.querySelector('[data-theme-toggle]');
    if (button) {
      button.setAttribute('aria-pressed', String(mode === 'dark'));
      button.title = mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    }
    if (changed) window.dispatchEvent(new Event('earth-theme-change'));
  }

  applyTheme();

  async function addMobileNavigation() {
    const header = document.querySelector('.atlas-bar, body[data-topic] > header .bar, .map-header');
    const controls = header?.querySelector('nav, .atlas-header-actions, .map-header-actions');
    if (!controls || typeof window.HTMLDialogElement?.prototype.showModal !== 'function') return;
    const {topics} = await import('./topics.js');
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'atlas-mobile-menu';
    menu.textContent = 'Menu';
    menu.setAttribute('aria-controls', 'atlas-mobile-drawer');
    menu.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-haspopup', 'dialog');

    const drawer = document.createElement('dialog');
    drawer.id = 'atlas-mobile-drawer';
    drawer.setAttribute('aria-labelledby', 'atlas-drawer-title');
    const heading = document.createElement('div');
    heading.className = 'atlas-drawer-heading';
    const title = document.createElement('h2');
    title.id = 'atlas-drawer-title';
    title.textContent = 'Earth Explorer';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.autofocus = true;
    heading.append(title, close);

    const links = document.createElement('nav');
    links.setAttribute('aria-label', 'Mobile navigation');
    const pages = [
      ['./', 'Dashboard'], ['globe.html', '3D Globe'], ['places.html', 'City directory'],
      ...Object.entries(topics).map(([slug, topic]) => [slug + '.html', topic.title]),
    ];
    for (const [href, label] of pages) {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = label;
      if (link.pathname === location.pathname ||
          (href === './' && location.pathname === new URL('index.html', link.href).pathname)) {
        link.setAttribute('aria-current', 'page');
      }
      links.append(link);
    }

    drawer.append(heading, links);
    document.body.append(drawer);
    controls.insertBefore(menu, controls.matches('nav') ? controls.lastElementChild : null);
    document.body.classList.add('atlas-mobile-ready');
    menu.addEventListener('click', () => {
      drawer.showModal();
      menu.setAttribute('aria-expanded', 'true');
    });
    close.addEventListener('click', () => drawer.close());
    drawer.addEventListener('click', event => {
      if (event.target === drawer) drawer.close();
    });
    drawer.addEventListener('close', () => menu.setAttribute('aria-expanded', 'false'));
    window.addEventListener('pageshow', event => {
      if (event.persisted && drawer.open) drawer.close();
    });
    matchMedia('(max-width: 800px)').addEventListener('change', event => {
      if (!event.matches && drawer.open) drawer.close();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();
    addMobileNavigation().catch(() => {});
    document.querySelector('[data-theme-toggle]')?.addEventListener('click', () => {
      choice = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, choice); } catch { /* Keep the current page preference. */ }
      applyTheme();
    });
  }, {once:true});
  system.addEventListener('change', () => { if (!choice) applyTheme(); });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      choice = storedTheme();
      applyTheme();
    }
  });
})();

(() => {
  const repeat = (n,make) => Array.from({length:n},(_,i)=>make(i)).join('');
  const path = d => `<path d="${d}"/>`;
  const dots = (count,seed=0) => repeat(count,i =>
    `<circle cx="${(i*137+seed)%480}" cy="${(i*i*31+53*i+seed)%320}" r="${1+i%3}" stroke="none" fill="currentColor"/>`);
  const globe = `<circle cx="240" cy="160" r="122"/>` +
    repeat(4,i=>`<ellipse cx="240" cy="160" rx="${i*30+1}" ry="122"/>`) +
    repeat(7,i=>{
      const y=(i-3)*32,x=Math.sqrt(122**2-y*y);
      return path(`M${240-x} ${160+y} q${x} ${-y*.28} ${2*x} 0`);
    });
  const patterns = window.atlasPatterns = {
    'Topographic lines': () => repeat(15,i=>
      `<g transform="translate(240 160) scale(${.12+i*.06})"><path vector-effect="non-scaling-stroke" d="M-214 22C-200-92-84-34-40-98S156-152 134-70S260 6 196 71S40 85-23 124S-224 122-214 22Z"/></g>`),
    'Globe grid': () => globe,
    'Animated dots': () => repeat(12,i=>repeat(8,j=>`<circle cx="${20+40*i}" cy="${20+40*j}" r="${1.5+Math.sin(i+j)}" fill="currentColor"/>`)),
    'Paper texture': () => `<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".76" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="480" height="320" filter="url(#grain)"/>`,
    'Topic-wise patterns': () => {
      const page = location.pathname.split('/').pop().split('.')[0];
      const name = {history:'Vintage atlas',politics:'World map watermark',culture:'Globe grid',sea:'Ocean currents',land:'Geological layers',mysteries:'Constellation',geography:'Topographic lines'}[page];
      return patterns[name || 'Topographic lines']();
    },
    'Constellation': () => dots(32,13)+path('M26 71L73 95 132 55 183 126 114 163 73 95M260 214L299 132 340 194 453 161 401 270 340 194')+
      [[26,71],[73,95],[132,55],[183,126],[114,163],[260,214],[299,132],[340,194],[453,161],[401,270]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3" fill="currentColor"/>`).join(''),
    'Aurora': () => `<linearGradient id="a"><stop stop-color="#28b5aa"/><stop offset=".5" stop-color="#5c80ee"/><stop offset="1" stop-color="#28b5aa"/></linearGradient><g stroke="url(#a)">`+
      repeat(52,i=>path(`M0 ${90+i*2}c160 ${-180+i*5} 320 ${180-i*5} 480 0`))+'</g>',
    'Vintage atlas': () => globe + `<g transform="translate(240 160)">`+
      repeat(8,i=>`<g transform="rotate(${45*i}) scale(${i%2 ? .53 : 1})"><path d="M-13 0L0-137 13 0Z"/><path fill="currentColor" d="M0 0V-137L13 0Z"/></g>`)+
      '<text y="-142" text-anchor="middle" fill="currentColor" stroke="none">N</text></g>',
    'Ocean currents': () => repeat(16,i=>path(`M0 ${10+20*i}q60 -21 120 0t120 0t120 0t120 0`)),
    'Magnetic field': () => repeat(12,i=>`<ellipse cx="${240+(i%2?1:-1)*(12+Math.floor(i/2)*17)}" cy="160" rx="${24+Math.floor(i/2)*18}" ry="${69+Math.floor(i/2)*14}"/>`),
    'Satellite orbit': () => '<circle cx="240" cy="160" r="55"/>'+repeat(3,i=>`<g transform="rotate(${i*60} 240 160)"><ellipse cx="240" cy="160" rx="162" ry="71"/><circle cx="402" cy="160" r="6" fill="currentColor"/></g>`),
    'Geological layers': () => repeat(14,i=>path(`M0 ${i*23+8}l80 -8 80 17 51 -3 6 ${i%3*4} 91 -12 90 9 82 ${-3-i%3*4}`)),
    'Interactive particles': () => dots(65,41)+dots(30,78),
    'World map watermark': () => '<g fill="currentColor" stroke-linejoin="round">'+path('M19 75L56 48 102 52 131 36 154 63 123 93 104 119 116 145 93 132 64 99 54 72ZM135 34L193 27 170 63 153 67ZM113 146L143 139 177 163 152 211 134 245 129 205 107 172ZM209 94L236 60 270 64 302 43 386 54 449 68 398 85 384 123 355 140 363 167 335 135 311 155 296 119 269 129 254 97 233 103ZM210 111L253 107 279 150 294 146 266 190 247 220 227 166 191 151 191 130ZM369 201L412 179 435 221 417 236 386 221 363 225ZM49 285L161 272 272 280 356 260 429 283 325 296 155 293Z')+'</g>',
    'Weather system': () => repeat(3,i=>`<g transform="translate(${i*150+15} ${[40,176,82][i]})">`+
      path('M24 61a19 19 0 1 1 2-38a30 30 0 0 1 56 8a16 16 0 1 1 2 30ZM0 81H83q23 0 15-11M13 96H53q23 0 15 12')+'</g>')
  };

  document.addEventListener('DOMContentLoaded',()=>{
    const body=document.body;
    if(body.classList.contains('globe-home'))return;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const layer=document.createElement('div');
    layer.setAttribute('aria-hidden','true');
    layer.style.cssText='position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:-1';
    const tile=layer.appendChild(document.createElement('div'));
    tile.style.cssText='position:absolute;inset:-40px -40px -40px -520px';
    let motion,follow;
    function render(){
      const root=document.documentElement;
      const css=getComputedStyle(root);
      const get=name=>css.getPropertyValue('--site-pattern-'+name).trim();
      const dark=root.dataset.theme==='dark';
      if(!get('kind') && !get('dark') && !get('opacity') && !get('night-opacity') && !get('speed'))return;
      const separate=dark && get('dark') && get('dark')!=='auto';
      const name=separate?get('dark'):get('kind');
      const speed=reduced.matches?0:Number(get('speed')||1);
      const alpha=Number(get(dark?'night-opacity':'opacity') || (dark?21:16))/100;
      motion?.cancel();
      follow?.abort();
      tile.style.transition='none';
      tile.style.transform='';
      if(!layer.isConnected){
        body.style.isolation='isolate';
        body.prepend(layer);
      }
      body.style.backgroundImage='none';
      const art=Object.hasOwn(patterns,name) && patterns[name]();
      tile.style.inset=art?'-40px -40px -40px -520px':'0';
      if(art){
        const color=css.getPropertyValue('--ink').trim() || (dark?'#fff':'#111');
        const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" color="${color}" stroke="currentColor" fill="none" stroke-width="1.2">${art}</svg>`;
        tile.style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
        tile.style.backgroundSize='480px 320px';
        tile.style.opacity=alpha;
      }else{
        const prefix=separate?'night-':'';
        tile.style.backgroundImage=get(prefix+'image')||'none';
        tile.style.backgroundSize=get(prefix+'size')||'auto';
        tile.style.opacity=Math.min(1,alpha/(dark ? .21 : .16));
      }
      const sample=document.getElementById('atlas-pattern-sample');
      if(sample){
        const swatch=tile.cloneNode();
        sample.replaceChildren(swatch);
        if(speed && alpha && art && name!=='Paper texture'){
          swatch.animate([{transform:'translateX(0)'},{transform:'translateX(480px)'}],
            {duration:60000/speed,iterations:Infinity});
        }
      }
      if(!speed || !alpha || !art || name==='Paper texture')return;
      if(name==='Interactive particles' && matchMedia('(pointer:fine)').matches){
        follow=new AbortController();
        tile.style.transition='transform '+Math.round(380/speed)+'ms ease-out';
        window.addEventListener('pointermove',event=>{
          tile.style.transform=`translate3d(${(event.clientX/innerWidth-.5)*64}px,${(event.clientY/innerHeight-.5)*64}px,0)`;
        },{signal:follow.signal});
      }else{
        tile.style.transition='none';
        motion=tile.animate([{transform:'translateX(0)'},{transform:'translateX(480px)'}],
          {duration:60000/speed,iterations:Infinity});
      }
    }
    render();
    reduced.addEventListener('change',render);
    window.addEventListener('earth-theme-change',render);
    window.addEventListener('atlas-pattern-preview',render);
  });
})();
