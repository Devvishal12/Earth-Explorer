import {getPlaceData,findPlaceCountry} from './place-data.js';
import {query} from './city-data.js';

const picker = document.getElementById('politics-country');
const governmentFilter = document.getElementById('politics-government-filter');
const legend = document.getElementById('politics-legend');
const reset = document.getElementById('politics-reset');
const status = document.getElementById('politics-status');
const panel = document.getElementById('politics-facts');
const heading = document.getElementById('politics-country-name');
const government = document.getElementById('politics-government');
const legislature = document.getElementById('politics-legislature');
const elections = document.getElementById('politics-elections');
const leaderCells = ['state','government'].map(role => document.getElementById('politics-' + role + '-leader'));
const electionDates = ['last','next'].map(when => document.getElementById('politics-' + when + '-election'));
const slider = document.getElementById('politics-slider');
const prevCard = document.getElementById('politics-prev-card');
const nextCard = document.getElementById('politics-next-card');
const cardPosition = document.getElementById('politics-card-position');
const stateCard = document.getElementById('politics-india-states');
const statePicker = document.getElementById('politics-india-state');
const stateLeaders = document.getElementById('politics-india-leaders');
const stateElection = document.getElementById('politics-india-election');
const source = document.getElementById('politics-source');
const animated = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const archive = 'https://github.com/factbook/factbook.json/blob/144d6977b2b01ac1cbd220de754c0a005616760b/';
const wikidata = 'https://www.wikidata.org';
const baseStyle = {color:'#a2b3c0',weight:1,fillOpacity:.9,dashArray:null};
const selectedStyle = {color:'#fff3ce',weight:2.5,fillOpacity:1};
const categories = {
  republic:['Republics','#329b98'],
  monarchy:['Monarchies','#d38a48'],
  communist:['Communist party-led states','#b76093'],
  transition:['Military or transitional governments','#a58ad0'],
  other:['Other forms or territories','#799555'],
  missing:['No government data','#596476'],
};
const missing = 'Not listed in the source.';
const world = [[-60,-180],[84,180]];
const visibleCards = () => [...slider.children].filter(card => !card.hidden);

function currentCardIndex() {
  return Math.round(slider.scrollLeft / (slider.clientWidth || 1));
}

function syncCardNavigation() {
  const cards = visibleCards();
  const index = Math.min(currentCardIndex(),cards.length-1);
  const text = (index + 1) + ' / ' + cards.length + ' · ' + cards[index].getAttribute('aria-label');
  if (cardPosition.value !== text) cardPosition.value = text;
  prevCard.disabled = index === 0;
  nextCard.disabled = index === cards.length-1;
}

function goToCard(index) {
  const destination = Math.max(0,Math.min(visibleCards().length-1,index));
  slider.scrollTo({left:slider.clientWidth * destination,behavior:animated ? 'smooth' : 'auto'});
}

document.getElementById('politics-open-history').addEventListener('click',() => {
  const card = document.getElementById('politics-history-card');
  goToCard(visibleCards().indexOf(card));
  slider.focus({preventScroll:true});
});
slider.addEventListener('scroll',syncCardNavigation,{passive:true});
prevCard.addEventListener('click',() => goToCard(currentCardIndex()-1));
nextCard.addEventListener('click',() => goToCard(currentCardIndex()+1));
slider.addEventListener('keydown',event => {
  if (event.target !== slider || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  goToCard(currentCardIndex() + (event.key === 'ArrowRight' ? 1 : -1));
});

function governmentCategory(id, description) {
  if (!description) return 'missing';
  if (/communist/i.test(description)) return 'communist';
  if (/^formerly\b|military regime|^in transition/i.test(description)) return 'transition';
  if (/\brepublic\b/i.test(description) || ['ARM','MHL','RUS'].includes(id)) return 'republic';
  if (/monarch(?:y|ies)|co-principality/i.test(description)) return 'monarchy';
  return 'other';
}

function countryFeature(country) {
  return {
    type:'Feature', id:country.id,
    properties:{name:country.name},
    geometry:{type:'MultiPolygon',coordinates:country.polygons.map(([,polygon]) => polygon)},
  };
}

function appendSource(cell, title, url) {
  if (!url) return;
  const link = document.createElement('a');
  link.href = url;
  link.textContent = title;
  cell.append(document.createElement('br'),link);
}

const commons = 'https://commons.wikimedia.org';
const portraitLookups = new Map();

function portraitLookup(key, load) {
  if (!portraitLookups.has(key)) {
    portraitLookups.set(key,Promise.resolve().then(load).catch(() => {
      portraitLookups.delete(key);
      return null;
    }));
  }
  return portraitLookups.get(key);
}

const leaderDialog = document.getElementById('politics-leader-profile');
const leaderProfileName = document.getElementById('politics-leader-name');
const leaderProfilePhoto = document.getElementById('politics-leader-photo');
const leaderProfileCredit = document.getElementById('politics-leader-photo-credit');
const leaderProfileBio = document.getElementById('politics-leader-bio');
const leaderProfileParties = document.getElementById('politics-leader-parties');
const leaderProfileTerms = document.getElementById('politics-leader-terms');
let leaderProfileRequest;

leaderDialog.addEventListener('close',() => {
  if (!leaderDialog.open) leaderProfileRequest?.abort();
});

function profileClaims(person, property) {
  return (person.claims?.[property] || []).filter(claim =>
    claim.rank !== 'deprecated' && claim.mainsnak?.datavalue?.value?.id);
}

function officeDate(claim, property) {
  const value = claim.qualifiers?.[property]?.[0]?.datavalue?.value;
  const date = /^\+(\d{4})-(\d{2})-(\d{2})T/.exec(value?.time || '');
  if (!date || value.precision < 9) return '';
  if (value.precision === 9) return date[1];
  const month = value.precision >= 10 ? date[2] : '01';
  const day = value.precision >= 11 ? date[3] : '01';
  const timestamp = new Date(date[1] + '-' + month + '-' + day + 'T00:00:00Z');
  return Number.isNaN(timestamp.valueOf()) ? '' : new Intl.DateTimeFormat('en',{
    year:'numeric',month:'short',...(value.precision >= 11 ? {day:'numeric'} : {}),timeZone:'UTC',
  }).format(timestamp);
}

function isCurrentOffice(office, id, label = '') {
  if (office?.id) return office.id === id;
  return Boolean(office?.region && label.toLowerCase() === 'chief minister of ' + office.region.toLowerCase());
}

function renderProfileClaims(container, claims, labels, person, property, currentOffice) {
  container.textContent = claims.length ? '' : 'Unknown';
  if (claims.length) {
    const list = document.createElement('ul');
    const seen = new Set();
    for (const claim of claims) {
      const id = claim.mainsnak.datavalue.value.id;
      const label = labels?.[id]?.labels?.en?.value;
      const from = officeDate(claim,'P580');
      const to = officeDate(claim,'P582');
      const incumbent = property === 'P39' && isCurrentOffice(currentOffice,id,label) && !to;
      const dates = from || to || incumbent ? (from || 'Unknown start') + ' – ' +
        (to || (incumbent ? 'Present' : 'End date not recorded')) : '';
      const key = id + '|' + dates;
      if (seen.has(key)) continue;
      seen.add(key);
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = wikidata + '/wiki/' + id;
      link.textContent = label || 'View Wikidata record';
      item.append(link);
      if (dates) item.append(' · ' + dates);
      else if (property === 'P39') item.append(' · Dates not recorded');
      list.append(item);
    }
    container.append(list);
  }
  appendSource(container,'Wikidata · ' + (property === 'P39' ? 'Office records' : 'Party records'),
    wikidata + '/wiki/' + person.id + '#' + property);
  if (property === 'P39') appendSource(container,'Current office source',currentOffice?.source);
}

async function openLeaderProfile(name, personRequest, photo, credit, currentOffice) {
  leaderProfileRequest?.abort();
  const request = new AbortController();
  leaderProfileRequest = request;
  const {signal} = request;
  leaderProfileName.textContent = name;
  leaderProfilePhoto.hidden = leaderProfileCredit.hidden = !photo;
  if (photo) {
    leaderProfilePhoto.src = photo.src;
    leaderProfilePhoto.alt = photo.alt;
    leaderProfileCredit.href = credit.href;
  } else {
    leaderProfilePhoto.removeAttribute('src');
  }
  leaderProfileBio.textContent = leaderProfileParties.textContent = leaderProfileTerms.textContent = 'Loading…';
  if (!leaderDialog.open) leaderDialog.showModal();
  const person = await personRequest;
  if (signal.aborted) return;
  if (!person) {
    leaderProfileBio.textContent = 'Biography unavailable.';
    leaderProfileParties.textContent = leaderProfileTerms.textContent = 'Unknown';
    return;
  }
  const fetchSignal = AbortSignal.any([signal,AbortSignal.timeout(10000)]);
  const title = person.sitelinks?.enwiki?.title;
  const parties = profileClaims(person,'P102');
  const positions = profileClaims(person,'P39');
  if (currentOffice?.id && !positions.some(claim => claim.mainsnak.datavalue.value.id === currentOffice.id)) {
    positions.push(...currentOffice.claims);
  }
  const ids = [...new Set([...parties,...positions].map(claim => claim.mainsnak.datavalue.value.id))];
  const batches = [];
  for (let index = 0; index < ids.length; index += 40) {
    batches.push(query(wikidata,{
      action:'wbgetentities',ids:ids.slice(index,index+40).join('|'),props:'labels',languages:'en',
    },fetchSignal));
  }
  const showBio = async () => {
    const source = title && 'https://en.wikipedia.org/wiki/' + encodeURIComponent(title.replaceAll(' ','_'));
    try {
      const result = title && await query('https://en.wikipedia.org',{
        action:'query',titles:title,prop:'extracts',redirects:'1',exintro:'1',explaintext:'1',exsentences:'3',
      },fetchSignal);
      if (signal.aborted) return;
      leaderProfileBio.textContent = result?.query?.pages?.[0]?.extract?.trim() || 'Biography unavailable.';
    } catch {
      if (signal.aborted) return;
      leaderProfileBio.textContent = 'Biography unavailable.';
    }
    appendSource(leaderProfileBio,'Wikipedia · Biography and references',source);
  };
  const biography = showBio();
  const results = await Promise.allSettled(batches);
  if (signal.aborted) return;
  const labels = Object.assign({},...results.flatMap(result => result.status === 'fulfilled' ? [result.value.entities] : []));
  const officeFirst = claim => {
    const id = claim.mainsnak.datavalue.value.id;
    const name = labels[id]?.labels?.en?.value || '';
    if (isCurrentOffice(currentOffice,id,name)) return 0;
    return /\b(prime minister|chief minister|head of state|president of|governor|chancellor|premier)\b/i.test(name) ? 1 : 2;
  };
  positions.sort((a,b) => officeFirst(a)-officeFirst(b) ||
    (b.qualifiers?.P580?.[0]?.datavalue?.value?.time || '').localeCompare(a.qualifiers?.P580?.[0]?.datavalue?.value?.time || ''));
  renderProfileClaims(leaderProfileParties,parties,labels,person,'P102');
  renderProfileClaims(leaderProfileTerms,positions,labels,person,'P39',currentOffice);
  await biography;
}

function appendPortrait(cell, name, entity, currentOffice) {
  if (!name || name === 'Unknown' || name.startsWith('President’s Rule')) return;
  const label = name.replace(/\s*\((?:acting|Governor-General)\)$/i,'');
  const figure = document.createElement('figure');
  figure.className = 'politics-portrait';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'View profile';
  button.setAttribute('aria-label','View profile of ' + label);
  figure.append(button);
  cell.append(figure);
  let profilePhoto;
  let profileCredit;
  const person = entity ? Promise.resolve(entity) : portraitLookup('person:' + label,async () => {
    const results = await query(wikidata,{
      action:'wbgetentities',sites:'enwiki',titles:label,props:'claims|sitelinks',sitefilter:'enwiki',redirects:'yes',
    },AbortSignal.timeout(9000));
    const match = Object.values(results.entities || {}).find(item => item.claims);
    return match?.claims.P31?.some(claim => claim.mainsnak?.datavalue?.value?.id === 'Q5') ? match : null;
  });
  button.addEventListener('click',() => openLeaderProfile(label,person,profilePhoto,profileCredit,currentOffice));
  person.then(async item => {
    const images = (item?.claims?.P18 || []).filter(claim => claim.rank !== 'deprecated' && claim.mainsnak?.datavalue?.value);
    const file = (images.find(claim => claim.rank === 'preferred') || images[0])?.mainsnak.datavalue.value;
    if (!file || !figure.isConnected) return;
    const info = await portraitLookup('photo:' + file,async () => {
      const result = await query(commons,{
        action:'query',titles:'File:' + file,redirects:'1',prop:'imageinfo',iiprop:'url',iiurlwidth:'320',
      },AbortSignal.timeout(9000));
      return result.query?.pages?.[0]?.imageinfo?.[0];
    });
    if (!info?.thumburl || !figure.isConnected) return;
    const photo = document.createElement('img');
    photo.alt = 'Portrait of ' + label;
    photo.width = 120;
    photo.height = 144;
    photo.decoding = 'async';
    const credit = document.createElement('a');
    credit.href = info.descriptionurl || commons + '/wiki/File:' + encodeURIComponent(file.replaceAll(' ','_'));
    credit.textContent = 'Photo credit and license';
    const caption = document.createElement('figcaption');
    caption.append(credit);
    photo.addEventListener('load',() => {
      profilePhoto = photo;
      profileCredit = credit;
      button.replaceChildren(photo);
      figure.append(caption);
    },{once:true});
    photo.src = info.thumburl;
  });
}

function currentOfficeholders(claims, property, today) {
  const dates = (claim,key) => (claim.qualifiers?.[key] || [])
    .map(snak => snak.datavalue?.value?.time?.slice(1,11)).filter(Boolean);
  const candidates = (claims?.[property] || []).filter(claim =>
    claim.rank !== 'deprecated' &&
    dates(claim,'P580').every(date => date <= today) &&
    dates(claim,'P582').every(date => date > today) &&
    claim.mainsnak?.datavalue?.value?.id);
  const preferred = candidates.filter(claim => claim.rank === 'preferred');
  const ranked = preferred.length ? preferred : candidates;
  const latest = ranked.flatMap(claim => dates(claim,'P580')).sort().at(-1);
  const selected = latest && !preferred.length
    ? ranked.filter(claim => dates(claim,'P580').includes(latest))
    : ranked;
  return [...new Set(selected.map(claim => claim.mainsnak.datavalue.value.id))];
}

async function loadPoliticalEntity(country, signal) {
  const result = await query(wikidata,{
    action:'wbgetentities', sites:'enwiki', titles:country.article.replaceAll('_',' '), redirects:'yes', props:'claims',
  },signal);
  return Object.values(result.entities || {}).find(item => item.claims);
}

async function renderLeaders(entityRequest, cells, cancellation, signal) {
  const officeProperties = ['P35','P6'];
  const titleProperties = ['P1906','P1313'];
  let entity;
  cells.forEach(cell => { cell.textContent = 'Checking officeholders…'; });
  try {
    entity = await entityRequest;
    const today = new Date().toISOString().slice(0,10);
    const groups = officeProperties.map(property => currentOfficeholders(entity?.claims,property,today));
    const titles = titleProperties.map(property => currentOfficeholders(entity?.claims,property,today)[0]);
    const ids = [...new Set([...groups.flat(),...titles.filter(Boolean)])];
    const people = ids.length ? await query(wikidata,{
      action:'wbgetentities',ids:ids.join('|'),props:'labels|claims|sitelinks',sitefilter:'enwiki',languages:'en',languagefallback:'1',
    },signal) : {};
    if (cancellation.aborted) return;
    cells.forEach((cell,index) => {
      const names = groups[index].map(id => people.entities?.[id]?.labels?.en?.value).filter(Boolean);
      const title = people.entities?.[titles[index]]?.labels?.en?.value;
      cell.textContent = names.length
        ? (title ? title + ' · ' : '') + names.join(' and ')
        : 'Current officeholder not listed.';
      appendSource(cell,'Wikidata',entity && wikidata + '/wiki/' + entity.id + '#' + officeProperties[index]);
      groups[index].forEach(id => {
        const office = titles[index];
        const claims = office ? (entity?.claims?.[officeProperties[index]] || [])
          .filter(claim => claim.rank !== 'deprecated' && claim.mainsnak?.datavalue?.value?.id === id)
          .map(claim => ({...claim,mainsnak:{datavalue:{value:{id:office}}}})) : [];
        appendPortrait(cell,people.entities?.[id]?.labels?.en?.value,people.entities?.[id],
          {id:office,claims,source:entity && wikidata + '/wiki/' + entity.id + '#' + officeProperties[index]});
      });
    });
  } catch {
    if (cancellation.aborted) return;
    cells.forEach((cell,index) => {
      cell.textContent = 'Current officeholder could not be verified.';
      if (entity) appendSource(cell,'Wikidata',wikidata + '/wiki/' + entity.id + '#' + officeProperties[index]);
    });
  }
}

const historyEvent = document.getElementById('politics-history-event');
const historyFilter = document.getElementById('politics-history-filter');
const historyFilterControl = document.getElementById('politics-history-filter-control');
const historyDate = document.getElementById('politics-history-date');
const historyCoverage = document.getElementById('politics-history-coverage');
const historyResult = document.getElementById('politics-history-result');
const historyLeaders = ['state','government'].map(role => document.getElementById('politics-history-' + role));

function datedOfficeholders(claims, property, day) {
  const date = (claim,key) => claim.qualifiers?.[key]?.[0]?.datavalue?.value;
  const candidates = (claims?.[property] || []).flatMap(claim => {
    const person = claim.mainsnak?.datavalue?.value?.id;
    const start = date(claim,'P580');
    const end = date(claim,'P582');
    if (!person || claim.rank === 'deprecated' || start?.precision !== 11 ||
        (end && end.precision !== 11)) return [];
    const from = start.time.slice(1,11);
    if (from > day || (end && end.time.slice(1,11) <= day)) return [];
    return [{person,from}];
  });
  const latest = candidates.map(entry => entry.from).sort().at(-1);
  return [...new Set(candidates.filter(entry => entry.from === latest).map(entry => entry.person))];
}

async function renderPoliticalHistory(country, archiveRequest, latest, path, entityRequest, cancellation) {
  const today = new Date().toISOString().slice(0,10);
  historyCoverage.textContent = 'Loading election history…';
  historyEvent.disabled = true;
  historyEvent.replaceChildren();
  historyResult.replaceChildren();
  historyDate.max = today;
  historyDate.removeAttribute('min');
  historyFilterControl.hidden = true;
  historyFilter.value = '';
  historyFilter.onchange = null;
  historyDate.value = today;
  historyDate.onchange = null;
  historyEvent.onchange = null;
  historyLeaders.forEach(cell => { cell.textContent = 'Checking dated records…'; });
  const archiveByCountry = await archiveRequest;
  if (cancellation.aborted) return;
  const data = archiveByCountry[country.id === 'KOS' ? 'XKX' : country.id];
  const india = country.id === 'IND';
  const presidencies = data?.presidentialTerms;
  if (presidencies) historyDate.min = '1776-07-04';
  const electionSources = india ? [
    ['Election Commission of India','https://www.eci.gov.in/statistical-reports'],
    ['Lok Sabha · Leaders of the Opposition','https://sansad.in/ls/about/leader-of-opposition'],
    ['Indian general elections chronology','https://en.wikipedia.org/wiki/List_of_Indian_general_elections'],
  ] : [['ParlGov · Elections and cabinets','https://www.parlgov.org/data/']];
  const officeSources = data?.officeSources || (india ? [
    ['Former Presidents of India','https://www.presidentofindia.gov.in/former-presidents'],
    ['Former Prime Ministers of India','https://www.pmindia.gov.in/en/former-prime-ministers/'],
  ] : []);
  const rows = (data?.elections || []).map(([date,winner,government,opposition,outside,state,primeMinister,label,url,summary,kind,extra]) => ({
    day:date.length === 10 ? date : '',
    year:date.slice(0,4),winner,government,opposition,outside,state,primeMinister,summary,kind,
    label:(label || date) + ' · ' + (kind || 'Election'),
    details:extra?.fields,
    sources:url ? [
      [kind === 'House composition' ? 'U.S. House · Party division' : url.includes('data.ipu.org') ? 'IPU Parline · Election archive' : 'Election results and references',url],
      ...(extra?.sources || []),
    ] : electionSources,
  }));
  const recorded = latest?.date?.split(/\s+(?:–|-|to)\s+/i).at(-1);
  const stamp = recorded && !/^\d{4}$/.test(recorded) ? Date.parse(recorded) : NaN;
  const day = Number.isFinite(stamp) ? new Date(stamp).toISOString().slice(0,10) : '';
  const year = /\b\d{4}\b/.exec(latest?.date || '')?.[0];
  if (latest?.date && (day || year) && (day || year) <= today &&
      !rows.some(row => row.kind !== 'Presidential election' && (day ? row.day === day || (!row.day && row.year === day.slice(0,4)) || (india && row.year === year) : row.year === year))) {
    const parties = (latest.parties || []).filter(([name,seats]) => seats > 0 && !/^(other|independent|vacan)/i.test(name));
    const high = Math.max(0,...parties.map(([,seats]) => seats));
    const winners = parties.filter(([,seats]) => seats === high);
    const alignment = latest.alignment;
    rows.push({
      day, year, kind:presidencies ? 'Congress' : undefined, label:latest.date + ' · Recorded election',
      winner:winners.map(([name,seats]) => name + ' · ' + seats + ' seats').join(' / '),
      government:alignment?.government?.join(' · '),
      opposition:alignment?.oppositionLabel ? alignment.opposition?.join(' · ') : null,
      oppositionTotal:alignment?.opposition?.join(' · '),
      sources:[
        [latest.url ? 'IPU Parline' : 'World Factbook archive', latest.url || (path && archive + path)],
        ['Government and opposition sources',alignment?.source],
        ...(alignment?.additionalSources || []),
      ],
    });
  }
  for (const [day,label,state,primeMinister,url,summary] of data?.milestones || []) {
    rows.push({day,year:day.slice(0,4),label:day.slice(0,4) + ' · ' + label,state,primeMinister,
      milestone:true,kind:'Milestone',details:summary ? [['Historical context',summary]] : [],
      sources:[['Historical source',url || (india && 'https://sansad.in/ls/about/history')]]});
  }
  for (const [day,name,party] of presidencies || []) {
    rows.push({day,year:day.slice(0,4),label:day.slice(0,4) + ' · ' + name + ' takes office',
      milestone:true,kind:'Presidential tenure',details:[['Administration',name + ' · ' + party]],
      sources:officeSources});
  }
  rows.sort((a,b) => (b.day || b.year).localeCompare(a.day || a.year));
  historyCoverage.textContent = data?.scope || (india
    ? 'Independence in 1947, republic in 1950 and Lok Sabha elections from 1951–52. Election entries show the first post-election administration.'
    : data
      ? 'Recorded national elections, ' + rows.at(-1).year + '–' + rows[0].year + '. Party results, cabinet alignment and officeholders appear where the sources record them.'
      : 'The timeline shows any available recent election. Earlier officeholders can be looked up by date when dated records are available.');
  function filterEvents() {
    const kind = historyFilter.value;
    const options = rows.flatMap((row,index) => !kind || row.kind === kind ||
      (kind === 'Congress' && row.kind === 'House composition') ? [new Option(row.label,index)] : []);
    historyEvent.replaceChildren(...(options.length ? options : [new Option('No dated election record available','')]));
    historyEvent.disabled = !options.length;
    showEvent();
  }

  let lookup = 0;
  async function showOfficeholders() {
    const day = historyDate.value;
    const ticket = ++lookup;
    if (presidencies && day && day <= today) {
      const index = presidencies.findLastIndex(([start]) => start <= day);
      const term = presidencies[index];
      historyLeaders[0].textContent = term ? term[1] + ' · ' + term[2] : 'Federal presidency not yet in office';
      historyLeaders[1].textContent = term ? 'The president also serves as head of government.' : 'No separate federal executive under the Confederation.';
      if (term) {
        const period = document.createElement('small');
        period.textContent = term[0] + ' to ' + (presidencies[index+1]?.[0] || 'Present');
        historyLeaders[0].append(document.createElement('br'),period);
        appendPortrait(historyLeaders[0],term[1]);
      }
      historyLeaders.forEach((cell,role) => appendSource(cell,...officeSources[role]));
      return;
    }
    const known = rows.find(row => row.day === day && row.state && row.primeMinister);
    if (known || !day || day > today) {
      historyLeaders.forEach((cell,index) => {
        cell.textContent = (index ? known?.primeMinister : known?.state) || 'Unknown';
        if (known) {
          if (officeSources[index]) appendSource(cell,...officeSources[index]);
          appendPortrait(cell,index ? known.primeMinister : known.state);
        }
      });
      return;
    }
    historyLeaders.forEach(cell => { cell.textContent = 'Checking dated records…'; });
    let entity;
    let names = {};
    let groups = [[],[]];
    try {
      entity = await entityRequest;
      groups = ['P35','P6'].map(property => day === today
        ? currentOfficeholders(entity?.claims,property,day)
        : datedOfficeholders(entity?.claims,property,day));
      const ids = [...new Set(groups.flat())];
      if (ids.length && !cancellation.aborted && ticket === lookup) {
        const result = await query(wikidata,{
          action:'wbgetentities',ids:ids.join('|'),props:'labels|claims|sitelinks',sitefilter:'enwiki',languages:'en',languagefallback:'1',
        },AbortSignal.any([cancellation,AbortSignal.timeout(12000)]));
        names = result.entities || {};
      }
    } catch {
      // A missing record or request must never substitute the current leader for a historical one.
    }
    if (cancellation.aborted || ticket !== lookup) return;
    historyLeaders.forEach((cell,index) => {
      cell.textContent = groups[index].map(id => names[id]?.labels?.en?.value).filter(Boolean).join(' and ') || 'Unknown';
      appendSource(cell,'Wikidata · Officeholder records',entity && wikidata + '/wiki/' + entity.id + (index ? '#P6' : '#P35'));
      groups[index].forEach(id => appendPortrait(cell,names[id]?.labels?.en?.value,names[id]));
    });
  }

  function showEvent() {
    const row = historyEvent.value ? rows[Number(historyEvent.value)] : undefined;
    historyResult.replaceChildren();
    const fields = row && !row.milestone ? [
      [row.kind === 'Presidential election' ? 'Elected president' : row.kind === 'House composition' ? 'Largest group in the House' : 'Most seats won',row.winner],
      ...(['Presidential election','House composition'].includes(row.kind) || presidencies
        ? [] : [['Ruling party or coalition',row.government],['Official opposition',row.opposition]]),
      ...(row.summary ? [[row.kind === 'House composition' ? 'House seat counts' : 'Election summary',row.summary]] : []),
      ...(row.outside ? [['Largest party outside the first cabinet',row.outside]] : []),
      ...(row.oppositionTotal && !row.opposition ? [['Opposition seats',row.oppositionTotal]] : []),
    ] : [];
    fields.push(...(row?.details || []));
    for (const [label,value] of fields) {
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value || 'Unknown';
      historyResult.append(term,detail);
    }
    if (row?.sources?.some(([,url]) => url)) {
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = 'Sources';
      for (const [label,url] of row.sources) appendSource(detail,label,url);
      historyResult.append(term,detail);
    }
    historyDate.value = row?.day || (row ? '' : today);
    showOfficeholders();
  }
  historyDate.onchange = showOfficeholders;
  historyEvent.onchange = showEvent;
  if (presidencies) {
    historyFilterControl.hidden = false;
    historyFilter.onchange = filterEvents;
  }
  filterEvents();
}

function hasFutureDate(text) {
  const year = /\b(20\d{2})\b/.exec(text || '');
  if (!year) return false;
  const end = /^\s*\d{4}\s*$/.test(text) ? Date.UTC(Number(year[1]),11,31) : Date.parse(text);
  if (!Number.isFinite(end)) return Number(year[1]) > new Date().getFullYear();
  const date = /^\s*[a-z]+\s+\d{4}\s*$/i.test(text)
    ? new Date(new Date(end).getFullYear(),new Date(end).getMonth()+1,0).getTime()
    : end;
  return date >= new Date().setHours(0,0,0,0);
}

function recordedElection(record) {
  const archived = record?.archive;
  const ipu = record?.ipu;
  const endDate = value => Date.parse(value?.split(/\s+(?:-|–|to)\s+/i).at(-1));
  return ipu?.date && !(endDate(archived?.date) > endDate(ipu.date)) ? ipu : archived;
}

function renderSeatChart(cell, election, scale) {
  const parties = election?.parties || [];
  if (!parties.length) return;
  const chart = document.createElement('div');
  chart.className = 'election-bars';
  if (election.voteNote) {
    const note = document.createElement('small');
    note.textContent = election.voteNote;
    chart.append(note);
  }
  function seatList(rows) {
    const list = document.createElement('ul');
    list.className = 'seat-list';
    for (const [party,seats,votes] of rows) {
      const item = document.createElement('li');
      const caption = document.createElement('div');
      caption.className = 'seat-caption';
      const name = document.createElement('strong');
      name.textContent = party;
      const value = document.createElement('span');
      value.textContent = seats + (seats === 1 ? ' seat' : ' seats') +
        (votes == null ? '' : ' · ' + votes.toLocaleString('en',{maximumFractionDigits:2}) + '% of votes');
      caption.append(name,value);
      const track = document.createElement('span');
      track.className = 'seat-track';
      track.setAttribute('aria-hidden','true');
      const bar = document.createElement('i');
      bar.style.width = seats / scale * 100 + '%';
      track.append(bar);
      item.append(caption,track);
      list.append(item);
    }
    return list;
  }
  chart.append(seatList(parties.slice(0,6)));
  if (parties.length > 6) {
    const more = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Show all ' + parties.length + ' listed results';
    more.append(summary,seatList(parties.slice(6)));
    chart.append(more);
  }
  appendSource(chart,'Party results and vote share',election.voteSource);
  cell.append(chart);
}

const stateHistory = document.getElementById('politics-state-history');
const stateHistoryTitle = document.getElementById('politics-state-history-title');
const stateHistoryCoverage = document.getElementById('politics-state-history-coverage');
const stateHistoryElection = document.getElementById('politics-state-history-election');
const stateHistoryDetails = document.getElementById('politics-state-history-details');
let stateHistoryArchive;

async function renderStateHistory(id, state, isIndia, isSelected) {
  stateHistoryTitle.textContent = state.name + ' · Political history';
  stateHistoryCoverage.textContent = 'Loading recorded elections…';
  stateHistoryElection.disabled = true;
  stateHistoryElection.replaceChildren();
  stateHistoryElection.onchange = null;
  stateHistoryDetails.replaceChildren();
  if (isIndia) stateHistoryArchive ??= getPlaceData('state-politics-history.json').catch(() => ({}));
  const data = isIndia ? (await stateHistoryArchive)[id] : null;
  if (!isSelected()) return;
  const latest = state.election;
  const rows = data?.elections || [];
  const format = new Intl.DateTimeFormat('en',{month:'short',year:'numeric',timeZone:'UTC'});
  const label = date => format.format(new Date(date + '-01T00:00:00Z'));
  const showDetails = fields => {
    stateHistoryDetails.replaceChildren();
    for (const [title,value,sourceTitle,sourceUrl,showPortrait] of fields) {
      const term = document.createElement('dt');
      const description = document.createElement('dd');
      term.textContent = title;
      description.textContent = value || 'Unknown';
      appendSource(description,sourceTitle,sourceUrl);
      stateHistoryDetails.append(term,description);
      if (showPortrait) appendPortrait(description,value);
    }
  };
  if (!rows.length) {
    stateHistoryCoverage.textContent = 'No historical series available. The latest recorded election appears here when available.';
    stateHistoryElection.add(new Option(latest?.year || 'No recorded election'));
    if (latest?.parties?.length) {
      const most = Math.max(...latest.parties.map(([,seats]) => seats));
      const winners = latest.parties.filter(([,seats]) => seats === most);
      showDetails([
        ['Most seats won',winners.map(([party,seats]) => party + ' · ' + seats + ' seats').join(' / '),'Election results',latest.source],
        ['Official opposition'],
        ['Head of government after election'],
      ]);
    }
    return;
  }
  stateHistoryCoverage.textContent = rows.length + ' recorded elections, ' + label(rows.at(-1)[0]) +
    ' to ' + label(rows[0][0]) + '. Officeholders are shown for the date listed when available.';
  stateHistoryElection.replaceChildren(...rows.map(([date],index) => new Option(label(date),index)));
  stateHistoryElection.disabled = false;
  function showElection() {
    const [date,snapshot,total,winners,chief,opposition,source,parties,chiefSource] = rows[Number(stateHistoryElection.value)];
    const [sourceLabel,sourceUrl] = source === 'eci'
      ? ['Bihar assembly election results','https://en.wikipedia.org/wiki/' + date.slice(0,4) + '_Bihar_Legislative_Assembly_election']
      : source === 'recent'
        ? ['ECI results · statistical report data','https://github.com/in-rolls/eci_results#indian-election-results-after-tcpd']
        : ['TCPD · Lok Dhaba assembly archive','https://github.com/tcpd/tcpd-ld-data-archive/tree/main/downloads/All_States'];
    const government = data.governments?.[date];
    showDetails([
      ['Most seats won by a party',winners.map(([party,seats]) => party + ' · ' + seats + ' seats').join(' / '),sourceLabel,sourceUrl],
      ...(government ? [['Government formed',government[0],'Coalition result',government[1]]] : []),
      ['Seats recorded',String(total),'ECI statistical reports','https://www.eci.gov.in/statistical-reports'],
      ['Official opposition' + (snapshot ? ' · ' + snapshot : ''),opposition,'Opposition officeholder chronology',data.opposition],
      ['Chief minister' + (snapshot ? ' · ' + snapshot : ''),chief,chiefSource ? 'Election and government formation' : 'Chief minister chronology',chiefSource || data.cm,true],
    ]);
    const title = document.createElement('dt');
    title.textContent = source === 'eci' ? 'Selected party results' : 'Seats by party';
    const seats = document.createElement('dd');
    renderSeatChart(seats,{parties},Math.max(1,...parties.map(([,count]) => count)));
    stateHistoryDetails.append(title,seats);
  }
  stateHistoryElection.onchange = showElection;
  showElection();
}

function mountStatePolitics(indiaRecords, regionalPolitics, directory) {
  const mapNode = document.getElementById('politics-india-map');
  const mapStatus = document.getElementById('politics-india-map-status');
  const filter = document.getElementById('politics-india-ruling-filter');
  const stateLegend = document.getElementById('politics-india-legend');
  const ruling = document.getElementById('politics-state-ruling');
  const rulingLabel = document.getElementById('politics-regional-ruling-label');
  const filterLabel = document.getElementById('politics-regional-filter-label');
  const chief = document.getElementById('politics-chief-minister');
  const governor = document.getElementById('politics-governor');
  const result = document.getElementById('politics-state-election');
  const leadersTitle = document.getElementById('politics-india-leaders-title');
  const electionTitle = document.getElementById('politics-india-election-title');
  const cardTitle = document.getElementById('politics-regions-title');
  const chiefLabel = document.getElementById('politics-regional-leader-label');
  const governorLabel = document.getElementById('politics-regional-governor-label');
  const electionLabel = document.getElementById('politics-regional-election-label');
  const stateLayers = new Map();
  const indiaGroups = {
    nda:['NDA and affiliated state alliances','#d48640'],
    india:['INDIA and affiliated state alliances','#389d9a'],
    aap:['AAP','#699bed'],
    zpm:['ZPM','#809a54'],
    tvk:['TVK-led','#bc608a'],
  };
  let groups;
  let records;
  let states = {};
  let regionCountry;
  let countryCode;
  let countryRequest;
  let resizeObserver;
  const groupFor = id => states[id]?.ruling?.group || 'unknown';
  const styleForState = id => ({color:'#b2c6d0',weight:1,fillColor:groups[groupFor(id)][1],fillOpacity:.85});
  function renderLegend() {
    filter.replaceChildren(new Option('All states and regions',''));
    stateLegend.replaceChildren();
    for (const [key,[name,color]] of Object.entries(groups)) {
      filter.add(new Option(name,key));
      const item = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'politics-swatch';
      swatch.style.setProperty('--category-color',color);
      swatch.setAttribute('aria-hidden','true');
      item.append(swatch,name);
      stateLegend.append(item);
    }
  }
  let selectedLayer;
  let map;
  function applyStateFilter() {
    const previous = statePicker.value;
    const visible = Object.entries(states).filter(([id]) => !filter.value || groupFor(id) === filter.value);
    const ids = new Set(visible.map(([id]) => id));
    statePicker.replaceChildren(new Option('Choose a state or region',''),...visible.map(([id,state]) => new Option(state.name,id)));
    statePicker.disabled = !visible.length;
    if (map) {
      for (const [id,layer] of stateLayers) {
        if (ids.has(id)) layer.addTo(map);
        else layer.remove();
      }
      mapStatus.textContent = visible.length ? visible.length + ' regions shown. Select a region to open its details.' :
        'No regions match this filter.';
    }
    selectState(ids.has(previous) ? previous : '',false);
  }
  function selectState(id, navigate = true) {
    const state = states[id];
    statePicker.value = state ? id : '';
    stateHistory.hidden = stateLeaders.hidden = stateElection.hidden = !state || stateCard.hidden;
    if (selectedLayer) selectedLayer.setStyle(styleForState(selectedLayer.feature.id));
    selectedLayer = stateLayers.get(id);
    selectedLayer?.setStyle({color:'#fff3ce',weight:2.5,fillOpacity:1}).bringToFront();
    syncCardNavigation();
    if (!state) return;
    const request = countryRequest;
    renderStateHistory(id,state,countryCode === 'IN',() => countryRequest === request && statePicker.value === id);
    leadersTitle.textContent = state.name + ' · Leaders';
    electionTitle.textContent = state.name + (countryCode === 'IN' ? ' · Vidhan Sabha' : ' · Elections');
    ruling.textContent = state.ruling?.label || 'Unknown';
    if (state.ruling) appendSource(ruling,'Government alignment · ' + records.checked,state.ruling.source || records.cmSource);
    chief.textContent = state.cm || 'Unknown';
    governor.textContent = state.governor || 'Unknown';
    if (state.cm) appendSource(chief,'Officeholder source · ' + records.checked,state.leaderSource || records.cmSource);
    if (state.governor) appendSource(governor,'Governor directory · ' + records.checked,records.governorSource);
    appendPortrait(chief,state.cm,undefined,countryCode === 'IN'
      ? {region:state.name,source:state.leaderSource || records.cmSource}
      : undefined);
    if (!governor.hidden) appendPortrait(governor,state.governor);
    const election = state.election;
    result.textContent = election?.parties?.length
      ? election.year + ' general election · ' + election.parties.reduce((sum,[,seats]) => sum + seats,0) + ' seats reported'
      : 'Unknown';
    appendSource(result,'Election results source',election?.source);
    const scale = Math.max(1,...(election?.parties || []).map(([,seats]) => seats));
    renderSeatChart(result,election,scale);
    if (navigate) {
      goToCard(visibleCards().indexOf(stateHistory));
      slider.focus({preventScroll:true});
      slider.scrollIntoView({block:"nearest",behavior:animated ? "smooth" : "auto"});
    }
  }
  statePicker.addEventListener('change',() => selectState(statePicker.value));
  filter.addEventListener('change',applyStateFilter);

  async function loadMap() {
    const L = window.L;
    const request = countryRequest;
    mapStatus.textContent = 'Loading regional boundaries…';
    try {
      const boundaries = await getPlaceData('state-boundaries/' + countryCode + '.json',request.signal);
      if (request.signal.aborted) return;
      if (countryCode !== 'IN') {
        states = Object.fromEntries(boundaries.map(([id,name]) => [id,{name,...records.states?.[id]}]));
      }
      const idsByName = new Map(Object.entries(states).map(([id,{name}]) => [name,id]));
      const features = boundaries.flatMap(([boundaryId,name,,polygons]) => {
        const id = countryCode === 'IN' ? idsByName.get(name) : boundaryId;
        return id && polygons.length ? [{type:'Feature',id,properties:{name},geometry:{type:'MultiPolygon',coordinates:polygons}}] : [];
      });
      applyStateFilter();
      if (!L || !features.length) {
        mapStatus.textContent = 'Regional map unavailable. Use the region list where available.';
        return;
      }
      mapNode.hidden = false;
      map = L.map(mapNode,{scrollWheelZoom:false,zoomSnap:.25,maxZoom:8});
      const outline = L.geoJSON(countryFeature(regionCountry),{
        interactive:false,style:{color:'#72929e',weight:1,fillColor:'#273d58',fillOpacity:.75},
      }).addTo(map);
      L.geoJSON(features,{
        style:feature => styleForState(feature.id),
        onEachFeature(feature,layer) {
          stateLayers.set(feature.id,layer);
          const label = document.createElement('span');
          label.textContent = feature.properties.name + ' · ' + (states[feature.id].ruling?.label || 'Unknown');
          layer.bindTooltip(label,{sticky:true});
          layer.on('click',() => selectState(feature.id));
          layer.on('add',() => {
            const path = layer.getElement();
            path.setAttribute('role','button');
            path.setAttribute('aria-label',feature.properties.name);
            path.setAttribute('tabindex','0');
            path.onkeydown = event => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              selectState(feature.id);
            };
          });
        },
      }).addTo(map);
      const bounds = outline.getBounds();
      const fit = () => {
        if (request.signal.aborted || !mapNode.clientWidth || !bounds.isValid()) return;
        map.invalidateSize({pan:false});
        map.fitBounds(bounds,{padding:[12,12],animate:false});
      };
      resizeObserver = new ResizeObserver(fit);
      resizeObserver.observe(mapNode);
      fit();
      map.attributionControl.setPrefix(false).addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a>');
      applyStateFilter();
    } catch {
      if (request.signal.aborted) return;
      mapNode.hidden = true;
      mapStatus.textContent = 'Regional boundaries unavailable for this country.';
    }
  }
  return country => {
    if (regionCountry?.id === country?.id) return;
    regionCountry = country;
    countryRequest?.abort();
    resizeObserver?.disconnect();
    map?.remove();
    map = undefined;
    mapNode.hidden = true;
    stateLayers.clear();
    selectedLayer = undefined;
    statePicker.value = '';
    countryCode = country && findPlaceCountry(directory,country.id)?.[0];
    stateCard.hidden = !countryCode;
    stateHistory.hidden = stateLeaders.hidden = stateElection.hidden = true;
    if (!countryCode) return;
    countryRequest = new AbortController();
    records = (countryCode === 'IN' ? indiaRecords : regionalPolitics[countryCode]) || {};
    states = countryCode === 'IN' ? records.states || {} : {};
    groups = {...(countryCode === 'IN' ? indiaGroups : records.groups),unknown:['Unknown','#596476']};
    const isIndia = countryCode === 'IN';
    cardTitle.textContent = isIndia ? 'Indian states' : country.name + ' · States and regions';
    stateCard.setAttribute('aria-label',isIndia ? 'Indian states' : 'States and regions');
    chiefLabel.textContent = isIndia ? 'Chief minister' : records.leaderTitle || 'Regional leader';
    rulingLabel.textContent = filterLabel.textContent = records.rulingTitle || 'Ruling party or alliance';
    governorLabel.hidden = governor.hidden = !isIndia;
    electionLabel.textContent = isIndia ? 'Latest Vidhan Sabha general election' : 'Latest regional election';
    renderLegend();
    applyStateFilter();
    loadMap();
  };
}

function renderElectionDates(record, path, [last,next], scale) {
  const archived = record?.archive;
  const ipu = record?.ipu;
  const previous = recordedElection(record);
  last.textContent = [previous?.date,previous?.parties?.length ? '' : previous?.result].filter(Boolean).join(' · ') ||
    (previous?.parties?.length ? 'Party results' : 'Election result not listed.');
  const sourceFor = (cell, entry) => {
    if (entry?.url) appendSource(cell,'IPU Parline',entry.url);
    else if (path && entry) appendSource(cell,'World Factbook archive',archive + path);
  };
  sourceFor(last,previous);
  const alignment = previous?.alignment;
  const list = document.createElement('ul');
  list.className = 'politics-alignment';
  for (const [role,bloc] of [
    ['Ruling party or coalition',alignment?.government],
    ['Opposition total',alignment?.oppositionLabel ? null : alignment?.opposition],
    ...(alignment?.oppositionLabel ? [[alignment.oppositionLabel,alignment.opposition]] : []),
    ['Other elected seats',alignment?.other],
  ]) {
    if (role === 'Other elected seats' && !bloc) continue;
    const item = document.createElement('li');
    item.textContent = bloc
      ? role + ' · ' + bloc[0] + ' · ' + bloc[1] + (bloc[1] === 1 ? ' seat' : ' seats')
      : role + ' · Unknown';
    list.append(item);
  }
  last.append(list);
  appendSource(last,'Government and opposition sources',alignment?.source);
  for (const [label,url] of alignment?.additionalSources || []) appendSource(last,label,url);
  renderSeatChart(last,previous,scale);
  const expected = previous === ipu && ipu?.next ? ipu : archived;
  next.textContent = hasFutureDate(expected?.next)
    ? expected.next + ' · Expected'
    : 'No upcoming date verified in the available sources.';
  sourceFor(next,expected);
}

function renderFacts(country, profile, [name,government,legislature,elections,source]) {
  name.textContent = country.name;
  const [form, parliament, methods, path] = profile || [];
  government.textContent = form || missing;
  legislature.textContent = parliament || missing;
  elections.textContent = missing;
  if (methods?.length) {
    const list = document.createElement('ul');
    for (const [chamber,method] of methods) {
      const item = document.createElement('li');
      item.textContent = chamber ? chamber + ' · ' + method : method;
      list.append(item);
    }
    elections.replaceChildren(list);
  }
  if (path) {
    const link = document.createElement('a');
    link.href = archive + path;
    link.textContent = 'World Factbook archive';
    source.replaceChildren(link);
  } else {
    source.textContent = 'No archived political profile is available for this selection.';
  }
}

async function mountPolitics() {
  const [countries, profiles, electionRecords, statePolitics, regionalPolitics, directory] = await Promise.all([
    getPlaceData('countries.json'),
    getPlaceData('politics-profiles.json').catch(() => null),
    getPlaceData('politics-elections.json').catch(() => ({})),
    getPlaceData('india-state-politics.json').catch(() => null),
    getPlaceData('regional-politics.json').catch(() => ({})),
    getPlaceData('place-catalog.json').catch(() => []),
  ]);
  const setRegionalCountry = mountStatePolitics(statePolitics,regionalPolitics,directory);
  countries.sort((a,b) => a.name.localeCompare(b.name));
  const countryById = new Map(countries.map(country => [country.id,country]));
  const categoryById = new Map(countries.map(({id}) => [id,governmentCategory(id,profiles?.[id]?.[0])]));
  const styleFor = id => ({...baseStyle,fillColor:categories[categoryById.get(id)][1]});
  for (const [key,[label,color]] of Object.entries(categories)) {
    governmentFilter.append(new Option(label,key));
    const item = document.createElement('li');
    const swatch = document.createElement('span');
    swatch.className = 'politics-swatch';
    swatch.style.setProperty('--category-color',color);
    swatch.setAttribute('aria-hidden','true');
    item.append(swatch,label);
    legend.append(item);
  }
  governmentFilter.disabled = !profiles;
  picker.disabled = false;

  let map;
  let active;
  let profileRequest;
  let historyArchive;
  const layers = new Map();
  function select(id) {
    profileRequest?.abort();
    if (active) active.setStyle(styleFor(active.feature.id));
    active = layers.get(id);
    const country = countryById.get(id);
    picker.value = country ? id : '';
    panel.hidden = !country;
    setRegionalCountry(country);
    if (country) {
      slider.scrollLeft = 0;
      syncCardNavigation();
    }
    map?.invalidateSize({pan:false});
    if (!country) {
      if (map) map.fitBounds(world,{animate:animated});
      return;
    }
    profileRequest = new AbortController();
    const cancellation = profileRequest.signal;
    const signal = AbortSignal.any([cancellation,AbortSignal.timeout(12000)]);
    const entity = loadPoliticalEntity(country,signal);
    const record = electionRecords[id];
    const path = profiles?.[id]?.[3];
    const latest = recordedElection(record);
    renderFacts(country,profiles?.[id],[heading,government,legislature,elections,source]);
    renderLeaders(entity,leaderCells,cancellation,signal);
    const scale = Math.max(1,...(latest?.parties || []).map(([,seats]) => seats));
    renderElectionDates(record,path,electionDates,scale);
    historyArchive ??= getPlaceData('politics-history.json').catch(() => ({}));
    renderPoliticalHistory(country,historyArchive,latest,path,entity,cancellation);
    if (!active) return;
    active.setStyle({...styleFor(id),...selectedStyle}).bringToFront();
    const bounds = active.getBounds();
    if (bounds.isValid() && bounds.getEast()-bounds.getWest() < 175) {
      map.fitBounds(bounds,{maxZoom:7,padding:[22,22],animate:animated});
    } else {
      map.setView([country.center[1],country.center[0]],2,{animate:animated});
    }
  }

  const L = window.L;
  if (L) {
    map = L.map('politics-map',{scrollWheelZoom:false,minZoom:0,maxZoom:8,zoomSnap:.25}).fitBounds(world);
    L.geoJSON(countries.map(countryFeature),{
      style:feature => styleFor(feature.id),
      onEachFeature(feature,layer) {
        layers.set(feature.id,layer);
        const label = document.createElement('span');
        label.textContent = feature.properties.name;
        layer.bindTooltip(label,{sticky:true});
        layer.on({
          click:() => select(feature.id),
          mouseover:() => { if (layer !== active) layer.setStyle({fillOpacity:1}); },
          mouseout:() => { if (layer !== active) layer.setStyle(styleFor(feature.id)); },
        });
      },
    }).addTo(map);
    map.attributionControl.setPrefix(false).addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a>');
  } else {
    document.getElementById('politics-map').hidden = true;
  }
  function applyFilter() {
    const category = governmentFilter.value;
    const previous = picker.value;
    const visible = countries.filter(({id}) => !category || categoryById.get(id) === category);
    const visibleIds = new Set(visible.map(({id}) => id));
    for (const [id,layer] of layers) {
      if (visibleIds.has(id)) layer.addTo(map);
      else layer.remove();
    }
    picker.replaceChildren(new Option('Choose a country or territory',''),
      ...visible.map(({id,name}) => new Option(name,id)));
    select(visibleIds.has(previous) ? previous : '');
    status.textContent = !profiles ? 'The political profiles could not load. Refresh the page to try again.' :
      visible.length + ' countries and territories shown. ' +
      (map ? 'Click the map or choose from the list.' : 'Choose from the list.');
  }
  applyFilter();
  reset.disabled = false;
  governmentFilter.addEventListener('change',applyFilter);
  picker.addEventListener('change',() => select(picker.value));
  reset.addEventListener('click',() => {
    governmentFilter.value = '';
    picker.value = '';
    applyFilter();
  });
  const requested = new URLSearchParams(location.search).get('country');
  if (countryById.has(requested)) select(requested);
}

mountPolitics().catch(() => {
  status.textContent = 'The country atlas could not load. Refresh the page to try again.';
});
