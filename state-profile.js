import {kashmirRegion} from './kashmir-regions.js';
import {wikidata, statePopulation, stateCapitals} from './state-facts.js';
import {getCountryRegions,getPlaceData} from './place-data.js';
import {query} from './city-data.js';
import {pageUrl,link,imageFigure,parseDocument,parseArticle,showSection,appendPlaceFigures} from './wiki-profile.js';

const $ = selector => document.querySelector(selector);
const wiki = 'https://en.wikipedia.org';
const params = new URLSearchParams(location.search);
const country = params.get('country');
const region = params.get('region');
const format = new Intl.NumberFormat('en');
const famous = {
  Q1191:['Ajanta Caves','Ellora Caves','Gateway of India'],
  Q99:['Yosemite National Park','Golden Gate Bridge','Joshua Tree National Park'],
  Q1490:['Sensō-ji','Tokyo Skytree','Meiji Shrine'],
  Q1185:['Hampi','Mysore Palace','Gol Gumbaz'],
  Q1186:['Munnar','Alappuzha','Periyar National Park'],
};

function renderMap(rows, cityCountry = country) {
  const surface = $('#state-city-map');
  if (!window.L?.markerClusterGroup || !rows.length) {
    $('#state-map-note').textContent = 'Map unavailable. Use the city list to open a profile.';
    return;
  }
  const L = window.L;
  surface.hidden = false;
  const map = L.map(surface,{scrollWheelZoom:false,maxZoom:19});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  const clusters = L.markerClusterGroup({
    chunkedLoading:true,showCoverageOnHover:false,
    iconCreateFunction:cluster => L.divIcon({className:'state-city-cluster',html:String(cluster.getChildCount()),iconSize:[36,36]}),
  });
  const bounds = L.latLngBounds([]);
  const firstLongitude = rows[0][3];
  const cityIcon = L.divIcon({className:'state-city-pin',html:'',iconSize:[16,16]});
  const markers = rows.map(([id,name,latitude,longitude]) => {
    const lon = firstLongitude + (((longitude-firstLongitude+540)%360)-180);
    const point = [latitude,lon];
    bounds.extend(point);
    const marker = L.marker(point,{icon:cityIcon,title:name,alt:name});
    marker.on('click',() => {
      location.href = 'city.html?' + new URLSearchParams({cc:cityCountry,place:String(id)});
    });
    return marker;
  });
  map.fitBounds(bounds,{padding:[20,20],maxZoom:10});
  clusters.addLayers(markers);
  map.addLayer(clusters);
}

function showAdminSeat(rows) {
  const seats = rows.filter(row => row[7]==='PPLA');
  const target = $('#state-capital');
  target.textContent = seats.length ? seats.map(row => row[1]).join(', ') : 'Unavailable';
  if (seats.length) target.append(link('Administrative seat · GeoNames','https://www.geonames.org/'+seats[0][0]+'/'));
}

async function stateFacts(entity, data) {
  const facts = data.claims || {};
  const population = statePopulation(facts);
  const pop = $('#state-population');
  pop.textContent = population ? format.format(population.amount) : 'Unavailable';
  if (population) pop.append(link((population.year ? population.year+' · ' : '')+'Wikidata',wikidata+'/wiki/'+entity+'#P1082'));

  try {
    const labels = await stateCapitals(facts);
    if (labels.length) {
      $('#state-capital').textContent = labels.join(', ');
      $('#state-capital').append(link('Wikidata',wikidata+'/wiki/'+entity+'#P36'));
    }
  } catch { /* Keep the GeoNames administration seat. */ }
}

async function regionPlaces(entity,title,sections) {
  const grid = $('#state-places');
  const status = $('#state-places-status');
  try {
    if (famous[entity]) {
      const result = await query(wiki,{
        action:'query',redirects:'1',prop:'pageimages',piprop:'thumbnail|name',pithumbsize:'720',titles:famous[entity].join('|'),
      },AbortSignal.timeout(12000));
      for (const place of result.query?.pages || []) {
        if (place.missing) continue;
        const card = document.createElement('article');
        const photo = place.thumbnail && place.pageimage && imageFigure(place.thumbnail.source,place.pageimage,place.title);
        if (photo) card.append(photo);
        const heading = document.createElement('h3');
        heading.append(link(place.title,pageUrl(place.title)));
        card.append(heading);
        grid.append(card);
      }
    } else {
      const entry = sections.find(item => /^(tourism|tourist attractions|landmarks|places of interest|historic sites)/i.test(item.line));
      if (entry) {
        const section = await parseArticle(title,'text',entry.index);
        if (section?.text) appendPlaceFigures(parseDocument(section.text),grid);
      }
    }
  } catch { /* Keep the travel guide available. */ }
  if (grid.childElementCount) status.hidden = true;
  else {
    status.textContent = 'No landmark gallery is available for this region. ';
    status.append(link('Look up the region on Wikivoyage','https://en.wikivoyage.org/wiki/Special:Search?search='+encodeURIComponent(title)));
  }
}

function showAdministration({title,summary,sources,claimTitle,claim,claimSources}) {
  $('#administration-tab').hidden = false;
  $('#administration').hidden = false;
  $('#administration-heading').textContent = title;
  $('#administration-summary').textContent = summary;
  $('#territorial-claim-heading').textContent = claimTitle;
  $('#territorial-claim').textContent = claim;
  for (const [selector,entries] of [['#administration-sources',sources],['#territorial-claim-sources',claimSources]]) {
    $(selector).append(...entries.flatMap((entry,index) => index ? [' · ',link(...entry)] : [link(...entry)]));
  }
}

function renderArunachalProfile() {
  const history = $('#history');
  history.querySelector('p').textContent = 'The 1914 Simla Conference produced the McMahon Line in the eastern Himalayas. India treats the line as its boundary with China. Chinese forces advanced south of the line during the 1962 Sino-Indian War and later withdrew. The region, formerly known as the North-East Frontier Agency (NEFA), became the Union Territory of Arunachal Pradesh in 1972 and a state on 20 February 1987.';
  history.append(link('Britannica · Arunachal Pradesh history','https://www.britannica.com/place/Arunachal-Pradesh/History'));
  showAdministration({
    title:'India’s current administration',
    summary:'India administers Arunachal Pradesh as a state in its northeast. Itanagar is the state capital. The state has a governor, a chief minister who leads the state government, and an elected Legislative Assembly.',
    sources:[
      ['Itanagar district administration','https://itanagar.nic.in/about-district/'],
      ['Britannica · Government and society','https://www.britannica.com/place/Arunachal-Pradesh/Government-and-society'],
    ],
    claimTitle:'China’s territorial claim',
    claim:'China disputes the McMahon Line and claims most of Arunachal Pradesh, including Tawang. India rejects that claim and treats Arunachal Pradesh as an integral part of India. The claim concerns sovereignty over territory that India currently administers.',
    claimSources:[
      ['Britannica · The McMahon Line and the dispute','https://www.britannica.com/place/What-was-the-McMahon-Line'],
      ['Survey of India · Political map','https://surveyofindia.gov.in/pages/political-map-of-india'],
    ],
  });
}

function renderDisputedRegion(profile) {
  $('#state-country').textContent = 'Kashmir region · Disputed territory';
  $('#state-status').textContent = 'Claimed by India and currently administered by ' + (profile.administrator || 'Pakistan') + '.';
  if (profile.seat) {
    $('#state-capital').textContent = profile.seat;
    $('#state-capital').append(link(...profile.administrationSource));
  }
  $('#major-cities-tab').hidden = !profile.cities?.length;
  showAdministration({
    title:'Current administration',
    summary:profile.administration,
    sources:[profile.administrationSource],
    claimTitle:'India’s territorial claim',
    claim:profile.claim || 'India claims this territory as part of the former princely state of Jammu and Kashmir. The Earth Explorer India map shows India’s territorial claim.',
    claimSources:[['Survey of India map','https://surveyofindia.gov.in/pages/political-map-of-india']],
  });
  const history = $('#history');
  history.querySelector('p').textContent = profile.history;
  history.append(link(...(profile.historySource || ['Britannica · Kashmir history','https://www.britannica.com/place/Kashmir-region-Indian-subcontinent'])));
  const major = $('#major-cities');
  major.hidden = !profile.cities?.length;
  for (const [id,city] of profile.cities || []) {
    const item = document.createElement('li');
    item.append(link(city,'city.html?' + new URLSearchParams({cc:'PK',place:String(id)})));
    major.querySelector('ul').append(item);
  }
}

function unavailable(message, disputed, hasCuratedHistory = !!disputed) {
  if (!disputed) $('#state-status').textContent = message;
  $('#state-population').textContent = 'Unavailable';
  for (const selector of hasCuratedHistory ? ['#culture p','#state-places-status'] : ['#history p','#culture p','#state-places-status']) $(selector).textContent = 'No verified source is available for this section.';
}

async function load() {
  if (!/^[A-Z]{2}$/.test(country || '') || region === null || region.length > 24) throw new Error();
  const disputed = kashmirRegion(country,region);
  const arunachal = country === 'IN' && region === '30';
  const hasCuratedHistory = !!disputed || arunachal;
  const hasCityCatalog = !disputed || !!disputed.geoRegion;
  const cityCountry = disputed?.geoRegion ? 'PK' : country;
  const cityRegion = disputed?.geoRegion || region;
  const [regions,nations,entities] = await Promise.all([
    hasCityCatalog ? getCountryRegions(cityCountry).catch(() => []) : [],getPlaceData('place-catalog.json'),getPlaceData('region-entities.json').catch(() => ({})),
  ]);
  const entry = regions.find(group => group[0]===cityRegion);
  const entityKey = country+'.'+region;
  let boundary;
  if (!disputed && (!entry || !entities[entityKey])) {
    const candidates = await getPlaceData('state-boundaries/'+country+'.json').catch(() => []);
    boundary = candidates.find(item => item[0] === region);
  }
  if (!entry && !boundary && !disputed) throw new Error();
  const name = disputed?.name || entry?.[1] || boundary[1];
  const rows = entry?.[2] || [];
  $('#state-title').textContent = name;
  $('#state-country').textContent = nations.find(item=>item[0]===country)?.[1] || 'Region profile';
  document.title = name+' | Earth Explorer';
  $('#state-city-list').href = 'places.html?' + new URLSearchParams({country:cityCountry,region:cityRegion});
  $('#state-back').href = disputed ? 'globe.html?country=IND' : $('#state-city-list').href;
  if (disputed) $('#state-back').textContent = '← Back to the India map';
  $('#state-body').hidden = false;
  if (disputed) renderDisputedRegion(disputed);
  else showAdminSeat(rows);
  if (arunachal) renderArunachalProfile();
  if (!hasCityCatalog) {
    for (const selector of ['.city-stats','#state-map','#culture','#places','a[href="#state-map"]','a[href="#culture"]','a[href="#places"]']) {
      $(selector).hidden = true;
    }
    return;
  }
  renderMap(rows,cityCountry);

  const entity = disputed?.entity || entities[entityKey] || boundary?.[2];
  if (!entity) {
    unavailable('City locations are available. A verified regional reference could not be matched.',disputed,hasCuratedHistory);
    return;
  }
  let data;
  try {
    const result = await query(wikidata,{action:'wbgetentities',ids:entity,props:'claims|sitelinks',sitefilter:'enwiki'},AbortSignal.timeout(14000));
    data = result.entities?.[entity];
    if (!data) throw new Error();
  } catch {
    unavailable('Regional references could not load. The city map is available.',disputed,hasCuratedHistory);
    return;
  }
  const facts = stateFacts(entity,data);
  const title = data.sitelinks?.enwiki?.title;
  if (!title) {
    if (!disputed) $('#state-status').textContent = 'A reference article is unavailable.';
    for (const selector of hasCuratedHistory ? ['#culture p','#state-places-status'] : ['#history p','#culture p','#state-places-status']) $(selector).textContent = 'A reference article is unavailable.';
    await facts;
    return;
  }
  const [article,outline] = await Promise.allSettled([
    query(wiki,{action:'query',prop:'extracts|pageimages',titles:title,exintro:'1',explaintext:'1',exsentences:'2',
      piprop:'thumbnail|name',pithumbsize:'1000'},AbortSignal.timeout(13000)),
    parseArticle(title,'sections'),
  ]);
  const page = article.value?.query?.pages?.[0];
  if (!disputed) $('#state-status').textContent = page?.extract?.trim() || '';
  $('#state-status').append(' ',link('Region article',pageUrl(title)));
  if (page?.thumbnail && page.pageimage && !/\b(flag|coat of arms|locator map|seal)\b/i.test(page.pageimage.replaceAll('_',' '))) {
    const figure = imageFigure(page.thumbnail.source,page.pageimage,name);
    if (figure) {
      const hero = $('#state-hero');
      hero.replaceChildren(...figure.childNodes);
      hero.hidden = false;
    }
  }
  const sections = outline.value?.sections || [];
  await Promise.allSettled([
    facts,
    hasCuratedHistory ? undefined : showSection({title},sections,'history',/^(history|historical background)/i),
    showSection({title},sections,'culture',/^(culture|arts and culture|cultural life)/i),
    regionPlaces(entity,title,sections),
  ]);
}

load().catch(() => { $('#state-status').textContent = 'Region unavailable. Choose a state or region from the city directory.'; });
