import {topics} from './topics.js';
import {isArticleBlocked} from './site-blocks.js';
import {topicSections, sectionPage} from './sections.js';
import {articleData, sanitizeArticleHtml} from './articles.js';

const $ = selector => document.querySelector(selector);
const plainClick = event => !event.defaultPrevented && event.button === 0 &&
  !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
const topicHeroes = {
  geography:['Mount Everest from Gokyo Ri','https://commons.wikimedia.org/wiki/File:Mt._Everest_from_Gokyo_Ri_November_5%2C_2012.jpg'],
  history:['Giza pyramid complex','https://commons.wikimedia.org/wiki/File:Pyramids_of_the_Giza_Necropolis.jpg'],
  sea:['Great Barrier Reef from orbit','https://commons.wikimedia.org/wiki/File:ISS-45_StoryOfWater%2C_Great_Barrier_Reef%2C_Australia.jpg'],
  land:['Grand Canyon','https://commons.wikimedia.org/wiki/File:Canyon_River_Tree_%28165872763%29.jpeg'],
};

function dashboardEntry(url, home) {
  if (!url || !home) return false;
  const entry = new URL(url);
  const dashboard = new URL(home);
  return entry.origin === dashboard.origin &&
    (entry.pathname === dashboard.pathname || entry.pathname === new URL('index.html', dashboard).pathname);
}

function shareTopicPhoto(transition, element) {
  if (!transition || !element) return;
  element.style.viewTransitionName = 'atlas-topic-photo';
  const clearName = () => { element.style.viewTransitionName = ''; };
  transition.finished.then(clearName, clearName);
}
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
  const sectionSlug = document.body.dataset.section;
  const back = $('.page-head .back');
  let hero = $('main .topic-photo');
  const heroInfo = topicHeroes[document.body.dataset.topic];
  if (!hero && heroInfo) {
    const [caption, source] = heroInfo;
    hero = node('figure', null, 'topic-photo');
    const credit = node('a', 'Photo credits and license');
    credit.href = source;
    const figcaption = node('figcaption');
    figcaption.append(caption, ' · ', credit);
    hero.append(figcaption);
  }
  if (hero && !sectionSlug) {
    hero.querySelector('img')?.remove();
    $('.page-head')?.after(hero);
  }
  if (back) {
    if (sectionSlug) {
      back.textContent = '← Back to ' + topic.title;
    } else {
      back.textContent = '← Back to dashboard';
      let changedSection = false;
      window.addEventListener('hashchange', () => { changedSection = true; });
      back.addEventListener('click', event => {
        if (!plainClick(event) || history.length < 2) return;
        const navigation = window.navigation;
        if (navigation?.currentEntry) {
          const entries = navigation.entries();
          let index = navigation.currentEntry.index - 1;
          // Skip section anchors in this topic before looking for the dashboard entry.
          while (index >= 0 && entries[index]?.url && new URL(entries[index].url).pathname === location.pathname) index--;
          const entry = entries[index];
          if (dashboardEntry(entry?.url, back.href)) {
            event.preventDefault();
            navigation.traverseTo(entry.key).finished.catch(() => location.assign(back.href));
          }
        } else if (!changedSection && dashboardEntry(document.referrer, back.href)) {
          event.preventDefault();
          history.back();
        }
      });
    }
  }
  if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
    if ('onpagereveal' in window) {
      window.addEventListener('pagereveal', event => {
        if (!event.viewTransition) document.body.classList.add('atlas-entering');
      });
    } else {
      document.body.classList.add('atlas-entering');
    }
  }
  $('#entries')?.replaceChildren(...topic.entries.filter(entry => !isArticleBlocked(articleData(entry).title)).map((entry,index)=>{
    const {title,group,description,source,image,body} = articleData(entry);
    const item = node('article',null,'entry');
    item.id = 'entry-' + index;
    if (group) item.append(node('p',group,'kicker'));
    item.append(node('h2',title));
    if (image) {
      const figure = node('figure',null,'entry-image');
      const img = document.createElement('img');
      img.src = image;
      img.alt = title;
      img.loading = 'lazy';
      figure.append(img);
      item.append(figure);
    }
    if (description) item.append(node('p',description));
    if (body) {
      const bodyBox = node('div',null,'entry-body');
      bodyBox.innerHTML = sanitizeArticleHtml(body);
      item.append(bodyBox);
    }
    if (source) {
      const link = node('a','Read source ↗');
      link.href = source;
      item.append(link);
    }
    return item;
  }));
  if (sectionSlug) {
    const sectionNav = $('#section-nav');
    const list = topicSections[document.body.dataset.topic] || [];
    if (sectionNav) {
      const links = node('ul');
      for (const entry of list) {
        const item = node('li');
        const link = node('a', entry.title);
        link.href = sectionPage(document.body.dataset.topic, entry.slug);
        if (entry.slug === sectionSlug) link.setAttribute('aria-current','page');
        item.append(link);
        links.append(item);
      }
      sectionNav.replaceChildren(links);
    }
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } else {
    const main = $('main.shell');
    const sections = [...main.querySelectorAll('section[aria-labelledby], #entries')]
      .filter(section => !section.closest('[hidden], dialog'));
    const destinations = sections.length === 1 && sections[0].id === 'entries'
      ? [...sections[0].children] : sections;
    const previousOutline = $('.page-head :is(.geo-jump,.history-jump,.culture-jumps)');
    const previousLabels = new Map();
    for (const link of previousOutline?.querySelectorAll('a[href^="#"]') || []) {
      const target = document.getElementById(link.hash.slice(1));
      if (!target || destinations.includes(target)) continue;
      previousLabels.set(target, link.textContent);
      destinations.push(target);
    }
    destinations.sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    if (destinations.length) {
      const outline = node('nav', null, 'topic-outline');
      outline.setAttribute('aria-label', 'On this page');
      const dropdown = node('details', null, 'topic-outline-mobile');
      const desktopLinks = node('ul');
      const mobileLinks = node('ul');
      for (const section of destinations) {
        const heading = document.getElementById(section.getAttribute('aria-labelledby')) ||
          section.querySelector('h2');
        const label = previousLabels.get(section) ||
          (section.id === 'entries' ? section.getAttribute('aria-label') : heading?.textContent);
        if (!label) continue;
        if (!section.id) section.id = heading.id + '-section';
        section.classList.add('topic-anchor');
        for (const list of [desktopLinks, mobileLinks]) {
          const item = node('li');
          const link = node('a', label.trim());
          link.href = '#' + encodeURIComponent(section.id);
          item.append(link);
          list.append(item);
        }
      }
      dropdown.append(node('summary', 'On this page'), mobileLinks);
      mobileLinks.addEventListener('click', event => {
        if (plainClick(event) && event.target.closest('a')) dropdown.open = false;
      });
      const sidebar = node('div', null, 'topic-outline-desktop');
      sidebar.append(node('p', 'On this page'), desktopLinks);
      outline.append(sidebar, dropdown);
      const layout = node('div', null, 'topic-layout');
      const content = node('div', null, 'topic-content');
      const firstSection = (hero || $('.page-head')).nextElementSibling;
      previousOutline?.remove();
      main.insertBefore(layout, firstSection);
      while (layout.nextElementSibling) content.append(layout.nextElementSibling);
      layout.append(outline, content);
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  }
}
const storyTrack = $('#featured-stories-track');
if (storyTrack) {
  const controls = $('.featured-stories-controls');
  const counter = controls.querySelector('output');
  const count = storyTrack.children.length;
  const currentStory = () => Math.round(storyTrack.scrollLeft / storyTrack.clientWidth);
  controls.hidden = false;
  controls.addEventListener('click', event => {
    const step = event.target.closest('[data-story-step]');
    if (!step) return;
    const next = (currentStory() + Number(step.dataset.storyStep) + count) % count;
    storyTrack.scrollTo({
      left:next * storyTrack.clientWidth,
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  });
  storyTrack.addEventListener('scroll', () => {
    const label = `${currentStory() + 1} / ${count}`;
    if (counter.value !== label) counter.value = label;
  }, {passive:true});

  const dayLength = 24 * 60 * 60 * 1000;
  const firstStoryMorning = Date.parse('2026-12-14T06:00:00+05:30');
  let featuredDay;
  let nextMorningTimer;
  function refreshDailyStory() {
    clearTimeout(nextMorningTimer);
    const now = Date.now();
    const day = Math.floor((now - firstStoryMorning) / dayLength);
    if (day !== featuredDay) {
      featuredDay = day;
      const index = ((day % count) + count) % count;
      storyTrack.scrollTo({left:index * storyTrack.clientWidth, behavior:'instant'});
      counter.value = `${index + 1} / ${count}`;
    }
    const nextMorning = firstStoryMorning + (day + 1) * dayLength;
    nextMorningTimer = setTimeout(refreshDailyStory, nextMorning - now);
  }
  refreshDailyStory();
  window.addEventListener('pageshow', refreshDailyStory);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshDailyStory();
  });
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
  window.addEventListener('pageswap', event => {
    const destination = event.activation?.entry?.url;
    const path = history.state?.atlasReturn?.path;
    if (!destination || !path) return;
    const target = new URL(destination);
    if (target.origin !== location.origin || target.pathname !== path || target.hash) return;
    const card = [...cards.querySelectorAll('.tile')].find(link => link.pathname === path);
    shareTopicPhoto(event.viewTransition, card?.querySelector('img'));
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
      shareTopicPhoto(event.viewTransition, card.querySelector('img'));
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
  if ('onpagereveal' in window) {
    window.addEventListener('pageshow', event => requestAnimationFrame(() => {
      if (document.activeElement?.pathname !== history.state?.atlasReturn?.path) restoreAtlas(event);
    }));
  }
  const allEntries = records.flatMap(([slug,section])=>section.entries
    .filter(entry=>!isArticleBlocked(articleData(entry).title))
    .map((entry,index)=>({...articleData(entry),section:section.title,index}))
    .map(({title,group,description,section:sectionTitle,index})=>({
      title,group,description,section:sectionTitle,href:sectionPage(slug,'articles') + '#entry-' + index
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
