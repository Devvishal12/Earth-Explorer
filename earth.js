import {topics} from './topics.js';

const $ = selector => document.querySelector(selector);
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
