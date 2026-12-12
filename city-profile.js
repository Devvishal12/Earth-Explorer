import {kashmirRegion} from './kashmir-regions.js';
import {pageUrl, link, imageFigure, parseDocument, sectionPhoto, parseArticle, showSection, appendPlaceFigures} from './wiki-profile.js';
import {cityArticle, query} from './city-data.js';
import {renderLandmarkMap} from './landmark-map.js';
import {getCountryRegions, getPlaceData} from './place-data.js';

const $ = selector => document.querySelector(selector);
const wiki = 'https://en.wikipedia.org';
const wikidata = 'https://www.wikidata.org';
const format = new Intl.NumberFormat('en');
const params = new URLSearchParams(location.search);
const code = params.get('country');
const index = params.get('city');
const cc = params.get('cc');
const placeId = params.get('place');

const landmarks = {
  Q987: ['India Gate', 'Rashtrapati Bhavan', 'National Museum, New Delhi'],
  Q1156: ['Gateway of India', 'Chhatrapati Shivaji Terminus', 'Elephanta Caves'],
  Q1490: ['Sensō-ji', 'Tokyo Skytree', 'Meiji Shrine'],
  Q90: ['Eiffel Tower', 'Louvre', 'Notre-Dame de Paris'],
  Q84: ['Tower of London', 'Palace of Westminster', 'Tower Bridge'],
  Q60: ['Statue of Liberty', 'Central Park', 'Empire State Building'],
};

async function population(entity) {
  const target = $('#city-population');
  try {
    const data = await query(wikidata,{action:'wbgetclaims', entity, property:'P1082'},AbortSignal.timeout(12000));
    const options = (data.claims?.P1082 || []).filter(claim => claim.rank !== 'deprecated').map(claim => {
      const amount = Number(claim.mainsnak?.datavalue?.value?.amount);
      const time = claim.qualifiers?.P585?.[0]?.datavalue?.value?.time;
      return {amount, year: Number(time?.match(/^\+(\d+)-/)?.[1]) || 0, preferred:claim.rank === 'preferred'};
    }).filter(entry => Number.isFinite(entry.amount) && entry.amount >= 0);
    options.sort((a,b) => b.preferred - a.preferred || b.year - a.year);
    const best = options[0];
    if (best) {
      target.textContent = format.format(best.amount);
      target.append(link((best.year ? best.year + ' · ' : '') + 'Wikidata', wikidata + '/wiki/' + entity + '#P1082'));
      return;
    }
  } catch { /* Keep the profile usable when external sources are unavailable. */ }
  target.textContent = 'Population data unavailable';
}

async function placeCards(article, entity, sections) {
  const copy = $('#places p');
  const grid = $('.city-place-grid');
  try {
    if (landmarks[entity]) {
      const data = await query(wiki,{
        action:'query', prop:'pageimages', piprop:'thumbnail|name', pithumbsize:'720', titles:landmarks[entity].join('|'),
      },AbortSignal.timeout(12000));
      for (const place of data.query?.pages || []) {
        if (place.missing) continue;
        const item = document.createElement('article');
        const figure = place.thumbnail && place.pageimage && imageFigure(place.thumbnail.source,place.pageimage,place.title);
        if (figure) item.append(figure);
        const name = document.createElement('h3');
        name.append(link(place.title,pageUrl(place.title)));
        item.append(name);
        grid.append(item);
      }
    } else {
      const entry = sections.find(item => /^(tourism|landmarks|places of interest|visitor attractions|sites of interest|historic sites|sights|points of interest)/i.test(item.line));
      if (entry) {
        const doc = parseDocument((await parseArticle(article.title,'text',entry.index)).text);
        appendPlaceFigures(doc, grid);
        $('#places').append(link('Read the places section',pageUrl(article.title) + '#' + encodeURIComponent(entry.anchor)));
      }
    }
  } catch { /* The travel guide lookup remains available below. */ }
  if (!grid.childElementCount) {
    try {
      const travel = 'https://en.wikivoyage.org';
      const base = {action:'parse', page:article.title, redirects:'1'};
      const index = await query(travel,{...base, prop:'sections'},AbortSignal.timeout(10000));
      const heading = index.parse?.sections?.find(section => section.line === 'See');
      if (heading) {
        const data = await query(travel,{...base, prop:'text', section:heading.index},AbortSignal.timeout(10000));
        if (data.parse?.text) {
          appendPlaceFigures(parseDocument(data.parse.text),grid);
          if (grid.childElementCount) $('#places').append(link('Read the travel guide',
            travel + '/wiki/' + encodeURIComponent(data.parse.title.replaceAll(' ', '_')) + '#See'));
        }
      }
    } catch { /* Retain the travel guide search link when images are unavailable. */ }
  }
  if (grid.childElementCount) copy.hidden = true;
  else {
    copy.textContent = 'A photo gallery is unavailable for this city.';
    $('#places').append(link('Look up the city on Wikivoyage','https://en.wikivoyage.org/wiki/Special:Search?search=' + encodeURIComponent(article.title)));
  }
}

async function load() {
  const directoryCity = cc !== null || placeId !== null;
  let city, localName, regionLabel, directoryPopulation;
  if (directoryCity) {
    if (!/^\d+$/.test(placeId || '')) throw new Error();
    const [regions,nations] = await Promise.all([getCountryRegions(cc),getPlaceData('place-catalog.json')]);
    const group = regions.find(([, , rows]) => rows.some(row => row[0] === Number(placeId)));
    if (!group) throw new Error();
    const row = group[2].find(entry => entry[0] === Number(placeId));
    const [id,name,lat,lon,pop,tz,elevation,feature,ascii] = row;
    city = [name,lon,lat,feature === 'PPLC',null];
    localName = ascii;
    directoryPopulation = pop;
    const disputed = kashmirRegion(cc,group[0]);
    regionLabel = disputed ? disputed.name + ' · Administered by Pakistan, claimed by India' :
      [group[1],nations.find(entry => entry[0] === cc)?.[1]].filter(Boolean).join(', ');
    $('#city-back').href = 'places.html?' + new URLSearchParams({country:cc,region:group[0]});
    $('#city-back').textContent = '← Back to cities in ' + group[1];
    const stateLink = $('#city-state-link');
    stateLink.href = 'state.html?' + new URLSearchParams({country:cc,region:group[0]});
    stateLink.textContent = 'View ' + group[1] + ' profile';
    stateLink.hidden = false;
    const facts = $('#city-geo-facts');
    const source = 'https://www.geonames.org/' + id + '/';
    const placeFacts = [
      ['Coordinates',lat.toFixed(4) + '°, ' + lon.toFixed(4) + '°'],
      ['Time zone',tz],
      ['Elevation',elevation === null ? '' : format.format(elevation) + ' m'],
    ];
    for (const [label,value] of placeFacts) {
      if (!value) continue;
      const title = document.createElement('dt');
      title.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value;
      facts.append(title,detail);
    }
    facts.append(link('GeoNames record',source));
    facts.hidden = false;
    const geoPopulation = $('#city-population');
    geoPopulation.textContent = pop === null ? 'Population data unavailable' : format.format(pop);
    if (pop !== null) geoPopulation.append(link('GeoNames · year not specified',source));
  } else {
    if (!/^[A-Z0-9]{3}$/.test(code || '') || !/^\d+$/.test(index || '')) throw new Error();
    const catalog = await getPlaceData('country-cities.json');
    city = catalog[code]?.[Number(index)];
    if (!city) throw new Error();
    $('#city-back').href = 'globe.html?' + new URLSearchParams({country:code});
    $('#city-back').textContent = '← Back to country map';
  }
  const [name,longitude,latitude,capital, entity] = city;
  $('#city-location').textContent = regionLabel || (capital ? 'Capital city' : 'City profile');
  $('#city-title').textContent = name;
  document.title = name + ' | Earth Explorer';
  $('#city-profile-body').hidden = false;
  if (entity) population(entity);
  else if (!directoryCity) $('#city-population').textContent = 'Population data unavailable';

  let article;
  try { article = await cityArticle(city, AbortSignal.timeout(12000), localName); } catch { /* Show available facts. */ }
  const resolvedEntity = entity || article?.pageprops?.wikibase_item;
  if (directoryCity && directoryPopulation === null && resolvedEntity) population(resolvedEntity);
  renderLandmarkMap({name, latitude, longitude, titles:landmarks[resolvedEntity]}, {imageFigure, pageUrl, sectionPhoto, parseDocument, parseArticle});
  $('#city-lede').textContent = article?.extract?.trim() || 'No matching article was found. Location facts are shown below.';
  if (!article) {
    for (const p of document.querySelectorAll('#history p, #culture p, #places p')) p.textContent = 'Details unavailable.';
    return;
  }
  if (article.thumbnail && article.pageimage && !/\b(flag|logo|locator map)\b/i.test(article.pageimage.replaceAll('_',' '))) {
    const photo = imageFigure(article.thumbnail.source, article.pageimage, 'View of ' + name);
    if (photo) {
      const hero = $('#city-hero');
      hero.replaceChildren(...photo.childNodes);
      hero.hidden = false;
    }
  }
  let sections = [];
  try { sections = (await parseArticle(article.title,'sections'))?.sections || []; } catch { /* Links stay available. */ }
  const additional = [
    ['geography',/^(geography|geographic setting)/i],
    ['economy',/^(economy|economic activity)/i],
    ['transport',/^(transport|transportation|infrastructure)/i],
  ].filter(([,pattern]) => sections.some(item => pattern.test(item.line)));
  for (const [slug] of additional) {
    $('#' + slug).hidden = false;
    $('.city-section-nav a[href="#' + slug + '"]').hidden = false;
  }
  await Promise.allSettled([
    ...additional.map(([section,pattern]) => showSection(article,sections,section,pattern)),
    showSection(article,sections,'history',/^(history|historical background)/i),
    showSection(article,sections,'culture',/^(culture|arts and culture|cultural life)/i),
    placeCards(article,resolvedEntity,sections),
  ]);
}

load().catch(() => { $('#city-lede').textContent = 'City profile unavailable. Choose a city from the city directory or globe.'; });
