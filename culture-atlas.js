import {getPlaceData} from './place-data.js';
import {query} from './city-data.js';

const L = window.L;
const atlas = document.getElementById('culture-atlas');
const status = document.getElementById('culture-status');
const countryPicker = document.getElementById('culture-country');
const statePicker = document.getElementById('culture-state');
const stateControl = document.getElementById('culture-state-control');
const mapNode = document.getElementById('culture-map');
const profile = document.getElementById('culture-profile');
const profileName = document.getElementById('culture-profile-name');
const cards = document.getElementById('culture-cards');
const reading = document.getElementById('culture-reading');
const placeCalendarLink = document.getElementById('culture-place-calendar');
const festivalSearch = document.getElementById('festival-search');
const festivalCountry = document.getElementById('festival-country');
const festivalStateControl = document.getElementById('festival-state-control');
const festivalState = document.getElementById('festival-state');
const festivalMonth = document.getElementById('festival-month');
const festivalCount = document.getElementById('festival-count');
const festivalList = document.querySelector('.festival-list');
const festivalMonthView = document.getElementById('festival-month-view');
const festivalGrid = document.getElementById('festival-grid');
const festivalGridTitle = document.getElementById('festival-grid-title');
const festivalGridNote = document.getElementById('festival-grid-note');
const festivalPrevMonth = document.getElementById('festival-prev-month');
const festivalNextMonth = document.getElementById('festival-next-month');
const festivalClearDate = document.getElementById('festival-clear-date');
const festivalDatesByState = new WeakMap();
const festivalYear = 2027;
const dateName = new Intl.DateTimeFormat('en',{dateStyle:'long',timeZone:'UTC'});
let gridMonth = 1;
let selectedDate;

const monthName = new Intl.DateTimeFormat('en',{month:'long',timeZone:'UTC'});
const calendarCountries = new Map([['IND','India']]);
const calendarStates = new Map([['34','Bihar']]);
let calendarPlace;

function calendarMonth(month) {
  return monthName.format(new Date(Date.UTC(2000,month-1,1)));
}

function eventDates(event, state) {
  return festivalDatesByState.get(event)?.[state] || event.dataset.dates?.split(' ').filter(Boolean) || [];
}

function festivalDayName(day) {
  return dateName.format(new Date(day + 'T00:00:00Z'));
}

function renderFestivalGrid(events, state) {
  const dates = new Map();
  for (const event of events) {
    const summary = event.querySelector('summary');
    const name = summary.firstChild.textContent.trim();
    for (const day of eventDates(event,state)) {
      if (Number(day.slice(5,7)) !== gridMonth) continue;
      if (!dates.has(day)) dates.set(day,[]);
      dates.get(day).push(name);
    }
  }
  festivalMonthView.hidden = false;
  const place = calendarStates.get(state) || calendarCountries.get(festivalCountry.value);
  festivalGridTitle.textContent = calendarMonth(gridMonth) + ' ' + festivalYear + (place ? ' · ' + place : '');
  festivalPrevMonth.disabled = gridMonth === 1;
  festivalNextMonth.disabled = gridMonth === 12;
  festivalClearDate.hidden = !selectedDate;
  const pending = events.some(event => event.dataset.datePending === 'true' &&
    event.dataset.months.split(' ').includes(String(gridMonth)));
  festivalGridNote.textContent = dates.size
    ? 'Select a marked date for festival details. A number on a date shows how many events it has.'
    : pending ? 'Date pending. The festival list shows the usual timing and a source for updates.'
      : 'No dated events match this month. Festivals with seasonal timing can still appear below.';
  festivalGrid.replaceChildren();
  for (const weekday of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']) {
    const header = document.createElement('span');
    header.className = 'festival-weekday';
    header.textContent = weekday;
    festivalGrid.append(header);
  }
  const first = new Date(Date.UTC(festivalYear,gridMonth-1,1));
  const start = (first.getUTCDay()+6)%7;
  const length = new Date(Date.UTC(festivalYear,gridMonth,0)).getUTCDate();
  for (let offset = 0; offset < start; offset++) festivalGrid.append(document.createElement('span'));
  for (let day = 1; day <= length; day++) {
    const iso = new Date(Date.UTC(festivalYear,gridMonth-1,day)).toISOString().slice(0,10);
    const marked = dates.get(iso);
    const cell = document.createElement(marked ? 'button' : 'span');
    cell.className = 'festival-day';
    cell.textContent = String(day);
    if (marked) {
      cell.type = 'button';
      cell.setAttribute('aria-label',festivalDayName(iso) + ' · ' + marked.join(', '));
      cell.setAttribute('aria-pressed',String(iso === selectedDate));
      const names = document.createElement('span');
      names.className = 'festival-day-name';
      names.textContent = marked[0] + (marked.length > 1 ? ' +' + (marked.length-1) : '');
      const total = document.createElement('span');
      total.className = 'festival-day-total';
      total.setAttribute('aria-hidden','true');
      total.textContent = String(marked.length);
      cell.append(names,total);
      cell.addEventListener('click',() => {
        selectedDate = iso;
        showFestivalResults();
        festivalCount.focus();
      });
    }
    festivalGrid.append(cell);
  }
}

function showFestivalResults() {
  const {value:month} = festivalMonth;
  const {value:country} = festivalCountry;
  const {value:state} = festivalState;
  const terms = festivalSearch.value.normalize('NFC').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = [...festivalList.children].filter(event => {
    const states = (event.dataset.state || '').split(' ');
    const text = event.dataset.search || event.querySelector('summary').textContent;
    return (!country || country === event.dataset.country) && (!state || states.includes(state)) &&
      terms.every(term => text.normalize('NFC').toLowerCase().includes(term));
  });
  if (month) gridMonth = Number(month);
  else if (!selectedDate) {
    const firstMatch = matches.flatMap(event => eventDates(event,state)).sort()[0];
    const seasonalMonth = matches[0]?.dataset.months.split(' ')[0];
    gridMonth = Number(firstMatch?.slice(5,7) || seasonalMonth || 1);
  }
  const visibleEvents = new Set(matches.filter(event =>
    selectedDate ? eventDates(event,state).includes(selectedDate) :
      !month || event.dataset.months.split(' ').includes(month)));
  for (const event of festivalList.children) {
    event.hidden = !visibleEvents.has(event);
    if (event.hidden) event.open = false;
    else if (selectedDate) event.open = true;
  }
  const visible = visibleEvents.size;
  const total = visible ? visible + (visible === 1 ? ' festival' : ' festivals') : 'No festivals listed for these filters.';
  festivalCount.textContent = selectedDate ? festivalDayName(selectedDate) + ' · ' + total : total;
  renderFestivalGrid(matches,state);
}

function filterFestivals() {
  selectedDate = undefined;
  showFestivalResults();
}

function showMonth(month) {
  festivalMonth.value = month;
  filterFestivals();
}

festivalPrevMonth.addEventListener('click',() => showMonth(gridMonth-1));
festivalNextMonth.addEventListener('click',() => showMonth(gridMonth+1));
festivalClearDate.addEventListener('click',() => {
  showMonth(gridMonth);
  festivalCount.focus();
});

function addFestival(record) {
  const {stateId,state,name,months,when,where,history,source,photo} = record;
  const entry = document.createElement('details');
  entry.dataset.country = record.countryId || 'IND';
  if (stateId) entry.dataset.state = [stateId,...(record.stateIds || [])].join(' ');
  entry.dataset.months = (record.months2027 || months).join(' ');
  if (record.dates2027) entry.dataset.dates = record.dates2027.join(' ');
  if (record.datePending) entry.dataset.datePending = 'true';
  if (record.datesByState) festivalDatesByState.set(entry,record.datesByState);
  entry.dataset.search = [name,state,record.country,record.regions,where,...(record.aliases || [])].filter(Boolean).join(' ');
  const title = document.createElement('summary');
  const subtitle = document.createElement('small');
  subtitle.textContent = (state || record.country) + ' · ' +
    (record.months2027 || months).map(calendarMonth).join('–') + (record.datePending ? ' · Date pending' : '');
  title.append(name,subtitle);
  entry.append(title);
  entry.addEventListener('toggle',() => {
    if (!entry.open || entry.childElementCount > 1) return;
    const body = document.createElement('div');
    body.className = 'festival-details';
    const figure = document.createElement('figure');
    if (photo) {
      const image = document.createElement('img');
      image.alt = record.photoCaption || 'Festival photograph of ' + name;
      image.decoding = 'async';
      const credit = document.createElement('figcaption');
      if (record.photoCaption) credit.append(record.photoCaption + ' · ');
      appendLink(credit,'Photo credit and license',photo[1]);
      image.addEventListener('error',() => {
        if (photo[2] && image.src !== photo[2]) image.src = photo[2];
        else image.remove();
      });
      figure.append(image,credit);
      image.src = photo[0];
    }
    const info = document.createElement('div');
    const facts = document.createElement('dl');
    const details = [
      ['2027 dates',record.datePending ? 'Date pending' : record.date2027,record.dateSource],
      [record.date2027 ? 'Traditional timing' : 'Usual timing',when],
      ['Where',where],
      ['Known regional celebrations',record.regions],
    ];
    for (const [label,value,url] of details) {
      if (!value) continue;
      const term = document.createElement('dt');
      term.textContent = label;
      const definition = document.createElement('dd');
      definition.textContent = value;
      if (url) {
        definition.append(' ');
        appendLink(definition,record.dateSourceLabel || 'Date source',url);
      }
      facts.append(term,definition);
    }
    const summary = document.createElement('p');
    summary.textContent = history;
    info.append(facts,summary);
    appendLink(info,'Festival history and references',source);
    body.append(figure,info);
    entry.append(body);
  });
  if (stateId) calendarStates.set(stateId,state);
  if (record.countryId) calendarCountries.set(record.countryId,record.country);
  festivalList.append(entry);
}

for (let month = 1; month <= 12; month++) {
  festivalMonth.add(new Option(calendarMonth(month),month));
}
festivalMonth.disabled = false;
festivalMonth.addEventListener('change',filterFestivals);
festivalSearch.addEventListener('input',filterFestivals);
function updateCalendarFilters() {
  const international = festivalCountry.value && festivalCountry.value !== 'IND';
  festivalStateControl.hidden = Boolean(international);
  if (international) festivalState.value = '';
  filterFestivals();
}

festivalCountry.addEventListener('change',() => {
  festivalState.value = '';
  festivalMonth.value = '';
  updateCalendarFilters();
});
festivalState.addEventListener('change',() => {
  if (festivalState.value) festivalCountry.value = 'IND';
  updateCalendarFilters();
});
placeCalendarLink.querySelector('a').addEventListener('click',() => {
  const state = calendarStates.has(calendarPlace);
  festivalCountry.value = state ? 'IND' : calendarPlace || '';
  festivalState.value = state ? calendarPlace : '';
  festivalMonth.value = '';
  festivalSearch.value = '';
  updateCalendarFilters();
});

const calendarData = ['india-festivals.json','world-festivals.json'];
Promise.allSettled(calendarData.map(file => getPlaceData(file))).then(results => {
  results.forEach(result => {
    if (result.status === 'fulfilled') result.value.forEach(addFestival);
  });
  for (const [control,options] of [[festivalCountry,calendarCountries],[festivalState,calendarStates]]) {
    control.append(...[...options].sort((a,b) => a[1].localeCompare(b[1]))
      .map(([id,label]) => new Option(label,id)));
    control.disabled = false;
  }
  placeCalendarLink.hidden = !calendarStates.has(calendarPlace) && !calendarCountries.has(calendarPlace);
  updateCalendarFilters();
  if (results.some(result => result.status === 'rejected')) {
    festivalCount.textContent += ' Some festival records could not load.';
  }
});

const encyclopedia = 'https://en.wikipedia.org';
const heritageSources = {
  'Durga Puja in Kolkata':'https://ich.unesco.org/en/RL/durga-puja-in-kolkata-00703',
  'Washoku':'https://ich.unesco.org/en/RL/washoku-traditional-dietary-cultures-of-the-japanese-notably-for-the-celebration-of-new-year-00869',
  'Yoga':'https://ich.unesco.org/en/RL/yoga-01163',
  'Kumbh Mela':'https://ich.unesco.org/en/RL/kumbh-mela-01258',
  'Capoeira':'https://ich.unesco.org/en/RL/capoeira-circle-00892',
};
const themes = [
  ['Festivals',/festival|celebration|holiday|carnival|observance/i],
  ['Food',/cuisine|gastronomy|food|culinary/i],
  ['Languages',/language|multilingual/i],
  ['Art',/^(?:the )?arts?$|visual art|painting|music|dance|literature|crafts|architecture|theatre|theater/i],
  ['Traditions',/tradition|custom|folklore|intangible heritage|religion|ceremon/i],
];
const boundsWorld = [[-58,-166],[80,176]];
const baseStyle = {color:'#a1b7a7',weight:1,fillColor:'#426b61',fillOpacity:.82};
const activeStyle = {color:'#fbdd91',weight:2,fillColor:'#9b7135',fillOpacity:.9};
const countryLayers = new Map();
const stateLayers = new Map();
let selection;
let statesRequest;

function articleUrl(title) {
  return encyclopedia + '/wiki/' + encodeURIComponent(title.replaceAll(' ','_'));
}

function appendLink(container,text,url) {
  const link = document.createElement('a');
  link.href = url;
  link.textContent = text;
  container.append(link);
}

function feature(id,name,coordinates) {
  return {type:'Feature',id,properties:{name},geometry:{type:'MultiPolygon',coordinates}};
}

function optionsFor(rows, prompt) {
  return [new Option(prompt,''),...rows.map(({id,name}) => new Option(name,id))];
}

function shapeLayer(rows, layers, select, style) {
  return L.geoJSON(rows,{style,onEachFeature(shape,layer) {
    const {id,properties:{name}} = shape;
    layers.set(id,layer);
    const label = document.createElement('span');
    label.textContent = name;
    layer.bindTooltip(label,{sticky:true});
    layer.on('click',() => select(id));
    layer.on('add',() => {
      const path = layer.getElement();
      if (!path) return;
      path.setAttribute('role','button');
      path.setAttribute('aria-label',name);
      path.setAttribute('tabindex','0');
      path.onkeydown = event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        select(id);
      };
    });
  }});
}

function bestArticle(response) {
  return response.query?.pages?.find(page => !page.missing && page.pageprops?.disambiguation === undefined);
}

function extractByTheme(extract, title) {
  const sections = [...extract.matchAll(/^=+\s*([^=\n]+?)\s*=+\s*\n([\s\S]*?)(?=^=+\s*[^=\n]+?\s*=+\s*$|(?![\s\S]))/gm)];
  return themes.map(([,pattern]) => {
    const match = sections.find(([,heading,body]) => pattern.test(heading) && body.trim().length >= 40);
    if (!match) return null;
    const heading = match[1].trim();
    const text = match[2].trim().replace(/\s+/g,' ');
    const excerpt = text.length <= 420 ? text : text.slice(0,420).replace(/\s+\S*$/,'') + '…';
    return {title:heading,text:excerpt,source:articleUrl(title) + '#' + encodeURIComponent(heading.replaceAll(' ','_'))};
  });
}

async function referenceArticle(title, signal) {
  const response = await query(encyclopedia,{
    action:'query',titles:title.replaceAll('_',' '),redirects:'1',prop:'extracts|pageimages|pageprops',
    exsectionformat:'wiki',explaintext:'1',piprop:'thumbnail|name',pithumbsize:'640',
  },signal);
  return bestArticle(response);
}

function attachPhoto(node, page, description) {
  const file = page?.pageimage;
  const src = page?.thumbnail?.source;
  if (!file || !src || /\b(flag|coa|map|logo|coat of arms|location)\b/i.test(file.replaceAll('_',' '))) return;
  if (!/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(src)) return;
  const figure = document.createElement('figure');
  const photo = document.createElement('img');
  photo.alt = description;
  photo.loading = 'lazy';
  photo.decoding = 'async';
  const credit = document.createElement('figcaption');
  const host = src.includes('/commons/') ? 'https://commons.wikimedia.org' : encyclopedia;
  appendLink(credit,'Photo credit and license',host + '/wiki/File:' + encodeURIComponent(file.replaceAll(' ','_')));
  photo.addEventListener('error',() => figure.remove(),{once:true});
  photo.src = src;
  figure.append(photo,credit);
  node.prepend(figure);
}

async function renderProfile(place, curated) {
  selection?.abort();
  selection = new AbortController();
  const cancellation = selection.signal;
  const signal = AbortSignal.any([cancellation,AbortSignal.timeout(14000)]);
  profile.hidden = false;
  profileName.textContent = place.name;
  calendarPlace = place.id;
  placeCalendarLink.hidden = !calendarStates.has(calendarPlace) && !calendarCountries.has(calendarPlace);
  cards.replaceChildren();
  reading.replaceChildren();
  status.textContent = 'Loading culture details for ' + place.name + '…';
  const article = (place.article || place.name).replaceAll('_',' ');
  const subject = 'Culture of ' + place.name;
  const topics = curated[place.id];
  const buildCards = rows => themes.map(([label],index) => {
    const entry = rows[index];
    const card = document.createElement('article');
    const type = document.createElement('h4');
    type.textContent = label;
    card.append(type);
    if (entry) {
      if (entry.title !== label) {
        const title = document.createElement('h5');
        title.textContent = entry.title;
        card.append(title);
      }
      const body = document.createElement('p');
      body.textContent = entry.text;
      card.append(body);
      appendLink(card,'Read source',entry.source);
      const heritage = heritageSources[entry.title];
      if (heritage) {
        card.append(' · ');
        appendLink(card,'UNESCO',heritage);
      }
    } else {
      const body = document.createElement('p');
      body.textContent = 'A dedicated overview is unavailable for this topic.';
      card.append(body);
    }
    cards.append(card);
    return card;
  });

  if (topics) {
    const rows = topics.map(([title,text]) => ({title,text,source:articleUrl(title)}));
    const elements = buildCards(rows);
    status.textContent = place.name + ' selected.';
    appendLink(reading,'Read more about ' + place.name,articleUrl(article));
    try {
      const titles = topics.map(([title]) => title);
      const response = await query(encyclopedia,{
        action:'query',titles:titles.join('|'),redirects:'1',prop:'pageimages|pageprops',
        piprop:'thumbnail|name',pithumbsize:'640',
      },signal);
      if (cancellation.aborted) return;
      const aliases = new Map([...(response.query?.normalized || []),...(response.query?.redirects || [])]
        .map(({from,to}) => [from,to]));
      const pages = new Map((response.query?.pages || []).filter(page =>
        !page.missing && page.pageprops?.disambiguation === undefined).map(page => [page.title,page]));
      elements.forEach((card,index) => {
        const title = titles[index];
        const alias = aliases.get(title) || title;
        const page = pages.get(aliases.get(alias) || alias);
        if (!page) {
          card.querySelector('a').href = articleUrl(article);
          card.querySelector('a').textContent = 'Read the regional overview';
          return;
        }
        card.querySelector('a').href = articleUrl(page.title);
        attachPhoto(card,page,title);
      });
    } catch {
      if (!cancellation.aborted) status.textContent = place.name + ' selected. Some photos could not load.';
    }
    return;
  }

  try {
    const culture = await referenceArticle(subject,signal);
    const cultureRows = extractByTheme(culture?.extract || '',culture?.title || subject);
    const general = cultureRows.some(entry => !entry) ? await referenceArticle(article,signal).catch(() => null) : null;
    if (cancellation.aborted) return;
    const generalRows = extractByTheme(general?.extract || '',general?.title || article);
    const rows = cultureRows.map((entry,index) => entry || generalRows[index]);
    buildCards(rows);
    const image = culture?.thumbnail ? culture : general;
    const photo = document.createElement('div');
    attachPhoto(photo,image,'Image from the article on ' + (image?.title || place.name));
    if (photo.childElementCount) {
      photo.className = 'culture-reference-photo';
      reading.append(photo);
    }
    appendLink(reading,'Read the full article',articleUrl(culture?.title || general?.title || article));
    status.textContent = place.name + (rows.some(Boolean) ? ' selected.' : ' selected. Detailed culture sections are unavailable.');
  } catch {
    if (cancellation.aborted) return;
    buildCards([]);
    appendLink(reading,'Read about ' + place.name,articleUrl(article));
    status.textContent = 'Culture details could not load. Choose the place again to retry.';
  }
}

async function mountAtlas() {
  if (!L) throw new Error('Map unavailable');
  const [countries,curated] = await Promise.all([
    getPlaceData('countries.json'),
    getPlaceData('culture-profiles.json').catch(() => ({})),
  ]);
  countries.sort((a,b) => a.name.localeCompare(b.name));
  const countryById = new Map(countries.map(country => [country.id,country]));
  const map = L.map(mapNode,{scrollWheelZoom:false,zoomSnap:.25,minZoom:0,maxZoom:8}).fitBounds(boundsWorld);
  map.attributionControl.setPrefix(false).addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a>');
  let active;
  let indiaLayer;
  let countryId;
  let stateById;

  function focus(layer,center) {
    active?.setStyle(baseStyle);
    active = layer;
    active?.setStyle(activeStyle).bringToFront();
    const bounds = layer?.getBounds();
    if (bounds?.isValid() && bounds.getEast()-bounds.getWest() < 175) {
      map.fitBounds(bounds,{maxZoom:7,padding:[20,20]});
    } else if (center) {
      map.setView([center[1],center[0]],2);
    }
  }

  function selectState(id) {
    const state = stateById?.get(id);
    statePicker.value = state ? id : '';
    if (!state) {
      if (countryId === 'IND') selectCountry('IND');
      return;
    }
    focus(stateLayers.get(id),state.center);
    renderProfile(state,curated);
  }

  async function selectCountry(id) {
    countryId = id;
    const country = countryById.get(id);
    countryPicker.value = country ? id : '';
    stateControl.hidden = id !== 'IND';
    statePicker.value = '';
    if (!country) {
      selection?.abort();
      profile.hidden = true;
      active?.setStyle(baseStyle);
      active = undefined;
      indiaLayer?.remove();
      map.fitBounds(boundsWorld);
      status.textContent = 'Choose a country or territory to explore.';
      return;
    }
    if (id !== 'IND') indiaLayer?.remove();
    focus(countryLayers.get(id),country.center);
    renderProfile(country,curated);
    if (id !== 'IND') return;
    try {
      statePicker.disabled = true;
      statesRequest ??= getPlaceData('state-boundaries/IN.json').catch(error => {
        statesRequest = undefined;
        throw error;
      });
      const boundaries = await statesRequest;
      if (countryId !== 'IND') return;
      if (!indiaLayer) {
        const rows = boundaries.filter(([key]) => /^\d+$/.test(key))
          .map(([key,name,,polygons]) => feature(key,name,polygons));
        const places = rows.map(({id,properties:{name}}) => ({id,name,
          article:id === '23' ? 'Punjab, India' : id === '01' ? 'Andaman and Nicobar Islands' : name}));
        places.sort((a,b) => a.name.localeCompare(b.name));
        stateById = new Map(places.map(state => [state.id,state]));
        statePicker.replaceChildren(...optionsFor(places,'Choose a state or union territory'));
        indiaLayer = shapeLayer(rows,stateLayers,selectState,() => ({...baseStyle,fillColor:'#527b73'}));
      }
      indiaLayer.addTo(map);
      statePicker.disabled = false;
    } catch {
      if (countryId === 'IND') statePicker.replaceChildren(new Option('State boundaries unavailable',''));
    }
  }

  shapeLayer(countries.map(country => feature(country.id,country.name,country.polygons.map(([,polygon]) => polygon))),
    countryLayers,selectCountry,() => baseStyle).addTo(map);
  countryPicker.replaceChildren(...optionsFor(countries,'Choose a country or territory'));
  countryPicker.disabled = false;
  countryPicker.addEventListener('change',() => selectCountry(countryPicker.value));
  statePicker.addEventListener('change',() => selectState(statePicker.value));
  document.getElementById('culture-reset').addEventListener('click',() => selectCountry(''));
  const requested = new URLSearchParams(location.search).get('country');
  if (countryById.has(requested)) selectCountry(requested);
  else status.textContent = 'Choose a country or territory to explore.';
}

const observer = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  mountAtlas().catch(() => {
    status.textContent = 'Culture map could not load. Refresh the page to try again.';
  });
},{rootMargin:'220px'});
observer.observe(atlas);
