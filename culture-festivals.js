import {getPlaceData} from './place-data.js';
import {isPlaceBlocked} from './site-blocks.js';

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

function appendLink(container,text,url) {
  const link = document.createElement('a');
  link.href = url;
  link.textContent = text;
  container.append(link);
}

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

const calendarData = ['india-festivals.json','world-festivals.json'];
Promise.allSettled(calendarData.map(file => getPlaceData(file))).then(results => {
  results.forEach(result => {
    if (result.status === 'fulfilled') result.value.filter(record => !isPlaceBlocked(record.name)).forEach(addFestival);
  });
  for (const [control,options] of [[festivalCountry,calendarCountries],[festivalState,calendarStates]]) {
    control.append(...[...options].sort((a,b) => a[1].localeCompare(b[1]))
      .map(([id,label]) => new Option(label,id)));
    control.disabled = false;
  }
  const requested = new URLSearchParams(location.search).get('place');
  if (requested) {
    if (calendarStates.has(requested)) {
      festivalCountry.value = 'IND';
      festivalState.value = requested;
    } else if (calendarCountries.has(requested)) {
      festivalCountry.value = requested;
      festivalState.value = '';
    }
  }
  updateCalendarFilters();
  if (results.some(result => result.status === 'rejected')) {
    festivalCount.textContent += ' Some festival records could not load.';
  }
});
