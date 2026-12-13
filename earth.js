import {topics} from './topics.js';

const $ = selector => document.querySelector(selector);
const plainClick = event => !event.defaultPrevented && event.button === 0 &&
  !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
function node(tag,text,className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}
const nav = $('#earth-nav');
for (const [slug,topic] of Object.entries(topics)) {
  const link = node('a',topic.title);
  link.href = slug + '.html';
  if (document.body.dataset.topic === slug) link.setAttribute('aria-current','page');
  nav?.append(link);
}
const topic = topics[document.body.dataset.topic];
if (topic) {
  const back = $('.page-head .back');
  const previous = document.referrer && new URL(document.referrer);
  if (back && previous) {
    const dashboard = new URL(back.href);
    const index = new URL('index.html', dashboard);
    if (previous.origin === dashboard.origin &&
        (previous.pathname === dashboard.pathname || previous.pathname === index.pathname)) {
      back.addEventListener('click', event => {
        if (!plainClick(event) || history.length < 2) return;
        event.preventDefault();
        history.back();
      });
    }
  }
  if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
    if ('onpagereveal' in window) {
      window.addEventListener('pagereveal', event => {
        if (!event.viewTransition) document.body.classList.add('atlas-entering');
      }, {once:true});
    } else {
      document.body.classList.add('atlas-entering');
    }
  }
  $('#entries').replaceChildren(...topic.entries.map(([title,group,description,source],index)=>{
    const item = node('article',null,'entry');
    item.id = 'entry-' + index;
    const link = node('a','Read source ↗');
    link.href = source;
    item.append(node('p',group,'kicker'),node('h2',title),node('p',description),link);
    return item;
  }));
  document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
const search = $('#earth-search');
if (search) {
  const cards = $('#earth-cards');
  const records = Object.entries(topics);
  const results = $('#search-results');
  cards.replaceChildren(...records.map(([slug,section])=>{
    const link = node('a',null,'tile');
    link.href = slug+'.html';
    const image = node('img');
    image.src = 'assets/' + slug + '.webp';
    image.alt = '';
    image.loading = 'lazy';
    const copy = node('div', null, 'tile-copy');
    copy.append(node('h3',section.title),node('p',section.summary));
    link.append(image,copy);
    return link;
  }));
  cards.addEventListener('click', event => {
    const card = event.target.closest('.tile');
    if (!card || !plainClick(event)) return;
    history.replaceState({...history.state, atlasReturn:{
      path:card.pathname, scroll:window.scrollY, width:window.innerWidth,
      offset:card.getBoundingClientRect().top,
    }}, '');
  });

  function restoreAtlas(event) {
    const snapshot = history.state?.atlasReturn;
    const traversal = window.navigation?.activation?.navigationType === 'traverse' ||
      performance.getEntriesByType('navigation')[0]?.type === 'back_forward' || event.persisted;
    if (!snapshot || !traversal) return;
    const card = [...cards.querySelectorAll('.tile')].find(link => link.pathname === snapshot.path);
    if (!card) return;

    const scroll = window.innerWidth === snapshot.width ? snapshot.scroll :
      window.scrollY + card.getBoundingClientRect().top - Math.min(snapshot.offset, window.innerHeight / 2);
    window.scrollTo({top:scroll, behavior:'instant'});
    card.focus({preventScroll:true});

    if (!matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    if (event.viewTransition) {
      const root = document.documentElement;
      root.classList.add('atlas-returning');
      const clearReturn = () => root.classList.remove('atlas-returning');
      event.viewTransition.finished.then(clearReturn, clearReturn);
    } else {
      $('#atlas').animate([{opacity:.65,transform:'translateY(-6px)'},{opacity:1,transform:'translateY(0)'}],
        {duration:220,easing:'ease-out'});
    }
  }

  window.addEventListener('onpagereveal' in window ? 'pagereveal' : 'pageshow', restoreAtlas);
  const allEntries = records.flatMap(([slug,section])=>section.entries.map(([title,group,description],index)=>({
    title,group,description,section:section.title,href:slug+'.html#entry-'+index
  })));
  search.addEventListener('input',()=>{
    const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = terms.length ? allEntries.filter(entry=>terms.every(term=>
      [entry.title,entry.group,entry.description,entry.section].join(' ').toLowerCase().includes(term))) : [];
    results.hidden = !terms.length;
    const status = node('p',matches.length ? `${matches.length} matching ${matches.length===1?'entry':'entries'}` : 'No matches. Try a place or topic.');
    status.setAttribute('role','status');
    results.replaceChildren(status,...matches.map(entry=>{
      const link = node('a',`${entry.title} · ${entry.section}`);
      link.href = entry.href;
      return link;
    }));
  });
}
