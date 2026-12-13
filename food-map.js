import {getPlaceData,findPlaceCountry,getCountryRegions} from './place-data.js';
import {query} from './city-data.js';

const section = document.getElementById('food-map');
const mapNode = document.getElementById('food-map-canvas');
const countryPicker = document.getElementById('food-country');
const regionPicker = document.getElementById('food-region');
const status = document.getElementById('food-status');
const regionStatus = document.getElementById('food-region-status');
const profile = document.getElementById('food-profile');
const title = document.getElementById('food-title');
const cards = document.getElementById('food-cards');
const wiki = 'https://en.wikipedia.org';
const world = [[-58,-166],[80,176]];
const countriesStyle = {color:'#cfbc9d',weight:1,fillColor:'#745043',fillOpacity:.82};
const regionsStyle = {color:'#f2cb9e',weight:1,fillColor:'#985c42',fillOpacity:.8};
const selectedStyle = {color:'#ffe39f',weight:2.5,fillColor:'#bd7936',fillOpacity:.9};

function wikiLink(article,fragment) {
  return wiki + '/wiki/' + encodeURIComponent(article.replaceAll(' ','_')) +
    (fragment ? '#' + encodeURIComponent(fragment.replaceAll(' ','_')) : '');
}

function link(text,url) {
  const a = document.createElement('a');
  a.textContent = text;
  a.href = url;
  return a;
}

function feature(id,name,coordinates) {
  return {type:'Feature',id,properties:{name},geometry:{type:'MultiPolygon',coordinates}};
}

function mapLayer(L,features,style,choose) {
  return L.geoJSON(features,{style,onEachFeature(shape,layer) {
    const label = document.createElement('span');
    label.textContent = shape.properties.name;
    layer.bindTooltip(label,{sticky:true});
    layer.on('click',() => choose(shape.id));
    layer.on('add',() => {
      const path = layer.getElement();
      if (!path) return;
      path.setAttribute('role','button');
      path.setAttribute('aria-label',shape.properties.name);
      path.setAttribute('tabindex','0');
      path.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          choose(shape.id);
        }
      };
    });
  }});
}

async function articlePages(titles,signal,intro = true) {
  const {query:result} = await query(wiki,{
    action:'query',titles:titles.join('|'),redirects:'1',prop:'extracts|pageimages|pageprops',
    explaintext:'1',exsectionformat:'wiki',
    ...(intro ? {exintro:'1',exsentences:'3',exlimit:'max'} : {}),
    piprop:'thumbnail|name',pithumbsize:'480',
  },signal);
  const names = new Map([...(result?.normalized || []),...(result?.redirects || [])].map(({from,to}) => [from,to]));
  const pages = new Map((result?.pages || []).filter(page =>
    !page.missing && page.pageprops?.disambiguation === undefined).map(page => [page.title,page]));
  return titles.map(name => {
    for (const visited = new Set(); names.has(name) && !visited.has(name);) {
      visited.add(name);
      name = names.get(name);
    }
    return pages.get(name);
  });
}

function addPhoto(card,page,description,eager = false,captionText) {
  const photo = page?.thumbnail?.source;
  const file = page?.pageimage;
  if (!photo || !file || !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(photo) ||
      /\b(map|flag|logo|coat of arms)\b/i.test(file.replaceAll('_',' '))) return;
  const figure = document.createElement('figure');
  const image = document.createElement('img');
  image.alt = description;
  image.decoding = 'async';
  image.loading = eager ? 'eager' : 'lazy';
  const caption = document.createElement('figcaption');
  const host = photo.includes('/commons/') ? 'https://commons.wikimedia.org' : wiki;
  if (captionText) caption.append(captionText + ' · ');
  caption.append(link('Photo credit and license',host + '/wiki/File:' + encodeURIComponent(file.replaceAll(' ','_'))));
  image.addEventListener('error',() => {
    const original = new URL(photo);
    original.hostname = 'upload.wikimedia.org';
    original.search = '';
    if (original.pathname.includes('/thumb/')) {
      original.pathname = original.pathname.replace('/thumb/','/').replace(/\/[^/]+$/,'');
    }
    if (image.src !== original.href) image.src = original.href;
    else image.remove();
  });
  figure.append(image,caption);
  image.src = photo;
  card.prepend(figure);
}

function foodCard(name,description,source,sourceLabel = 'Read source') {
  const card = document.createElement('article');
  const heading = document.createElement('h4');
  const text = document.createElement('p');
  heading.textContent = name;
  text.textContent = description;
  const reference = link(sourceLabel,source);
  reference.dataset.foodSource = '';
  card.append(heading,text,reference);
  cards.append(card);
  return card;
}

const dishDialog = document.getElementById('dish-profile');
const dishTitle = document.getElementById('dish-profile-title');
const dishPlace = document.getElementById('dish-profile-place');
const dishPhoto = document.getElementById('dish-profile-photo');
const dishDetails = document.getElementById('dish-profile-details');
const dishSources = document.getElementById('dish-profile-sources');
let dishRequest;

dishDialog.addEventListener('close',() => {
  if (!dishDialog.open) dishRequest?.abort();
});

const dishFields = [
  ['ingredients','Ingredients',/ingredients|composition|components/i, /\b(?:ingredients include|is made (?:from|with|of)|main ingredients|typically consists of)\b/i],
  ['method','How it’s made',/preparation|cooking method|recipe/i,/\b(?:is prepared by|traditionally prepared|is cooked by|is then (?:fried|baked|steamed|roasted|boiled))\b/i],
  ['history','History',/history|origins?|etymology/i,/\b(?:originated|dates back|first recorded|developed in|introduced in|earliest known)\b/i],
  ['occasions','Festivals and occasions',/festival|celebration|tradition|occasions/i,/\b(?:festival|weddings?|celebrations?|breakfast|street food|everyday meal|lunchtime)\b/i],
];

function sourceProfile(extract) {
  const headings = [...extract.matchAll(/^=+\s*([^=\n]+?)\s*=+\s*\n([\s\S]*?)(?=^=+\s*[^=\n]+?\s*=+\s*$|(?![\s\S]))/gm)];
  return Object.fromEntries(dishFields.map(([key,,headingPattern,sentencePattern]) => {
    const heading = headings.find(([,label,text]) => headingPattern.test(label) && text.trim().length >= 28);
    const sentence = extract.split(/(?<=[.!?])\s+|\n+/).find(part => sentencePattern.test(part));
    const text = (heading?.[2] || sentence || '').trim().replace(/\s+/g,' ');
    const excerpt = text.length > 520 ? text.slice(0,520).replace(/\s+\S*$/,'') + '…' : text;
    return [key,excerpt];
  }));
}

function renderDishDetails(data,loading = false) {
  dishDetails.replaceChildren();
  for (const [key,label] of dishFields) {
    const panel = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = label;
    const value = data?.[key];
    panel.append(heading);
    if (Array.isArray(value)) {
      const steps = document.createElement('ol');
      for (const step of value) {
        const item = document.createElement('li');
        item.textContent = step;
        steps.append(item);
      }
      panel.append(steps);
    } else {
      const body = document.createElement('p');
      body.textContent = value || (loading ? 'Checking sources…' : 'Details unavailable from the sources checked.');
      panel.append(body);
    }
    dishDetails.append(panel);
  }
}

async function showDish(name,location,entry,card) {
  dishRequest?.abort();
  dishRequest = new AbortController();
  const cancellation = dishRequest.signal;
  dishTitle.textContent = name;
  dishPlace.textContent = location;
  dishPhoto.replaceChildren();
  dishSources.replaceChildren();
  renderDishDetails(entry,!entry);

  const photo = card.querySelector('figure:has(img)');
  if (entry?.photo) {
    addPhoto(dishPhoto,entry.photo,entry.photoCaption || 'Photo or illustration of ' + name,true,entry.photoCaption);
  } else if (photo) {
    const preview = photo.cloneNode(true);
    const image = preview.querySelector('img');
    if (image) {
      image.loading = 'eager';
      image.addEventListener('error',() => image.remove(),{once:true});
    }
    dishPhoto.append(preview);
  }

  const article = entry?.article || name;
  const startingLink = card.querySelector('a[data-food-source]')?.href || wikiLink(article);
  if (entry?.source) dishSources.append(link('Recipe or cultural reference',entry.source));
  if (startingLink !== entry?.source) dishSources.append(link('Dish article',startingLink));
  if (!dishDialog.open) dishDialog.showModal();
  dishDialog.scrollTop = 0;

  if (entry && dishPhoto.childElementCount) return;
  try {
    const signal = AbortSignal.any([cancellation,AbortSignal.timeout(12000)]);
    const [page] = await articlePages([article],signal,Boolean(entry));
    if (cancellation.aborted) return;
    if (page && !dishPhoto.childElementCount) addPhoto(dishPhoto,page,'Photo or illustration of ' + name,true);
    if (!entry) renderDishDetails(sourceProfile(page?.extract || ''));
    if (page) {
      const finalLink = wikiLink(page.title);
      if (finalLink !== startingLink && finalLink !== entry?.source) dishSources.append(link('Source article',finalLink));
    }
  } catch {
    if (!cancellation.aborted && !entry) renderDishDetails(null);
  }
}

function enableDishProfile(card,name,location,entry) {
  const heading = card.querySelector('h4');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'dish-profile-trigger';
  button.textContent = name;
  button.setAttribute('aria-label','View dish profile: ' + name);
  button.setAttribute('aria-haspopup','dialog');
  heading.replaceChildren(button);
  const open = () => showDish(name,location,entry,card);
  button.addEventListener('click',open);
  card.addEventListener('click',event => {
    if (event.target.closest('figure img')) {
      button.focus({preventScroll:true});
      open();
    }
  });
}

function cuisineTitles(name,article,region) {
  const base = article.replaceAll('_',' ');
  if (region && /[,(]/.test(base)) return ['Cuisine of ' + base,base + ' cuisine'];
  const short = name.replace(/\s+(?:Province|Prefecture|Oblast|Department|District|Region|State)$/i,'');
  return [...new Set(['Cuisine of ' + base,base + ' cuisine','Cuisine of ' + name,short + ' cuisine'])];
}

async function lookupCuisine(place,signal) {
  const candidates = await articlePages(cuisineTitles(place.name,place.article,place.region),signal).catch(() => []);
  const cuisine = candidates.find(page => page?.extract && /\b(?:cuisine|cooking|gastronomy|food culture)\b/i.test(page.title)
    && (!place.region || !/^(?:list of|street food in)/i.test(page.title)));
  if (cuisine) return {name:cuisine.title,text:cuisine.extract.trim(),url:wikiLink(cuisine.title),photo:cuisine};
  let article = place.article.replaceAll('_',' ');
  if (place.entity && /^Q\d+$/.test(place.entity)) {
    const data = await query('https://www.wikidata.org',{
      action:'wbgetentities',ids:place.entity,props:'sitelinks',sitefilter:'enwiki',
    },signal).catch(() => null);
    article = data?.entities?.[place.entity]?.sitelinks?.enwiki?.title || article;
  }
  const [overview] = await articlePages([article],signal,false);
  const extract = overview?.extract || '';
  const part = [...extract.matchAll(/^=+\s*([^=\n]+?)\s*=+\s*\n([\s\S]*?)(?=^=+\s*[^=\n]+?\s*=+\s*$|(?![\s\S]))/gm)]
    .find(([,heading,text]) => /\b(cuisine|gastronomy|cooking|food culture)\b/i.test(heading) && text.trim().length > 30);
  return part ? {name:'Local cuisine',text:part[2].trim(),url:wikiLink(overview.title,part[1].trim())} : null;
}

const specialArticles = {'US:GA':'Georgia (U.S. state)','CA:10':'Quebec','IN:23':'Punjab, India',
  'IN:01':'Andaman and Nicobar Islands','GB:ne-1159313035':'Aberdeen'};

async function mountFoodMap() {
  const L = window.L;
  if (!L) throw new Error('Map unavailable');
  const [countries,directory,foods,existing,dishData] = await Promise.all([
    getPlaceData('countries.json'),
    getPlaceData('place-catalog.json'),
    getPlaceData('food-profiles.json').catch(() => ({})),
    getPlaceData('culture-profiles.json').catch(() => ({})),
    getPlaceData('dish-details.json').catch(() => ({})),
  ]);
  countries.sort((a,b) => a.name.localeCompare(b.name));
  const byId = new Map(countries.map(country => [country.id,country]));
  const map = L.map(mapNode,{scrollWheelZoom:false,minZoom:0,maxZoom:9,zoomSnap:.25}).fitBounds(world);
  map.attributionControl.setPrefix(false).addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a>');
  let regions = new Map();
  let regionShapes;
  let regionRequest;
  let foodRequest;
  let activeCountry;
  let activeRegion;
  let selectedCountry;

  function focus(layer,center) {
    if (!layer) return;
    const bounds = layer.getBounds();
    if (bounds.isValid() && bounds.getEast()-bounds.getWest() < 175) {
      map.fitBounds(bounds,{maxZoom:8,padding:[20,20],animate:false});
    } else if (center) {
      map.setView([center[1],center[0]],2,{animate:false});
    }
  }

  async function showFood(place,key) {
    foodRequest?.abort();
    foodRequest = new AbortController();
    const cancellation = foodRequest.signal;
    const signal = AbortSignal.any([cancellation,AbortSignal.timeout(16000)]);
    profile.hidden = false;
    title.textContent = place.name + (place.region ? ' · ' + selectedCountry.name : '');
    cards.replaceChildren();
    const profileFood = existing[place.region && selectedCountry.id === 'IND' ? place.id : key]?.[1];
    const dishes = foods[key] || (profileFood ? [profileFood] : null);
    if (dishes) {
      const elements = dishes.map(([name,text]) => {
        const entry = dishData[name];
        const card = foodCard(name,text,wikiLink(entry?.article || name));
        enableDishProfile(card,name,title.textContent,entry);
        if (entry?.photo) addPhoto(card,entry.photo,entry.photoCaption || 'Food associated with ' + name,false,entry.photoCaption);
        return card;
      });
      status.textContent = dishes.length + (dishes.length === 1 ? ' food entry for ' : ' food entries for ') + place.name + '.';
      try {
        const unresolved = dishes.map(([name],index) => ({name,index,entry:dishData[name]}))
          .filter(({entry}) => !entry?.photo);
        if (!unresolved.length) return;
        const pages = await articlePages(unresolved.map(({name,entry}) => entry?.article || name),signal);
        if (cancellation.aborted) return;
        unresolved.forEach(({index,name},position) => {
          const card = elements[index];
          const page = pages[position];
          if (page) {
            card.querySelector('a').href = wikiLink(page.title);
            addPhoto(card,page,'Food associated with ' + name);
          } else {
            const reference = card.querySelector('a');
            reference.href = wiki + '/wiki/Special:Search?search=' + encodeURIComponent(name + ' ' + place.name);
            reference.textContent = 'Search food references';
          }
        });
      } catch {
        // Curated text and article links stay available when the photo service is offline.
      }
      return;
    }
    status.textContent = 'Looking up local food sources for ' + place.name + '…';
    try {
      const found = await lookupCuisine(place,signal);
      if (cancellation.aborted) return;
      if (!found) {
        status.textContent = 'A local cuisine profile is unavailable for ' + place.name + '.';
        foodCard('Explore food references','Look up sources specifically about cuisine in this place.',
          wiki + '/wiki/Special:Search?search=' + encodeURIComponent(place.name + ' ' + (place.region ? selectedCountry.name + ' ' : '') + 'cuisine'),
          'Search local cuisine sources');
        return;
      }
      const text = found.text.replace(/\s+/g,' ');
      const trimmed = text.length > 680 ? text.slice(0,680).replace(/\s+\S*$/,'') + '…' : text;
      const card = foodCard(found.name,trimmed,found.url);
      addPhoto(card,found.photo,'Image from the source on ' + found.name);
      status.textContent = 'Sourced cuisine overview for ' + place.name + '.';
    } catch {
      if (cancellation.aborted) return;
      status.textContent = 'Food sources could not load for ' + place.name + '. Select the place again to retry.';
    }
  }

  function chooseRegion(id) {
    const place = regions.get(id);
    regionPicker.value = place?.id || '';
    activeRegion?.setStyle(regionsStyle);
    activeRegion = place && regionShapes?.getLayers().find(layer => layer.feature.id === id);
    if (!selectedCountry) return;
    if (!place) {
      focus(activeCountry,selectedCountry.center);
      showFood(selectedCountry,selectedCountry.id);
      return;
    }
    activeRegion?.setStyle(selectedStyle).bringToFront();
    focus(activeRegion);
    const iso = findPlaceCountry(directory,selectedCountry.id)?.[0];
    showFood(place,iso + ':' + place.id);
  }

  async function chooseCountry(id) {
    regionRequest?.abort();
    regionRequest = new AbortController();
    const {signal} = regionRequest;
    foodRequest?.abort();
    activeCountry?.setStyle(countriesStyle);
    regionShapes?.remove();
    regionShapes = activeRegion = undefined;
    regions = new Map();
    selectedCountry = byId.get(id);
    countryPicker.value = selectedCountry?.id || '';
    regionPicker.replaceChildren(new Option('Choose a state or region',''));
    regionPicker.disabled = true;
    regionStatus.textContent = '';
    activeCountry = selectedCountry && countryLayer.getLayers().find(layer => layer.feature.id === id);
    if (!selectedCountry) {
      profile.hidden = true;
      status.textContent = 'Select a country or territory on the map.';
      map.fitBounds(world,{animate:false});
      return;
    }
    activeCountry?.setStyle(selectedStyle).bringToFront();
    focus(activeCountry,selectedCountry.center);
    showFood(selectedCountry,id);
    const iso = findPlaceCountry(directory,id)?.[0];
    if (!iso) return;
    regionStatus.textContent = 'Loading states and regions…';
    try {
      let rows = await getPlaceData('state-boundaries/' + iso + '.json',signal).catch(() => []);
      if (!rows.length && !signal.aborted) {
        rows = (await getCountryRegions(iso,signal)).map(([code,name]) => [code,name,null,[]]);
      }
      if (signal.aborted) return;
      const places = rows.map(([id,name,entity,polygons]) => ({
        id,name,entity,polygons,region:true,article:specialArticles[iso + ':' + id] || name,
      })).sort((a,b) => a.name.localeCompare(b.name));
      regions = new Map(places.map(place => [place.id,place]));
      regionPicker.append(...places.map(place => new Option(place.name,place.id)));
      regionPicker.disabled = !places.length;
      const shapes = places.filter(place => place.polygons.length)
        .map(place => feature(place.id,place.name,place.polygons));
      if (shapes.length) regionShapes = mapLayer(L,shapes,regionsStyle,chooseRegion).addTo(map);
      regionStatus.textContent = places.length
        ? places.length + ' states or regions available. Choose a region from the map or list.'
        : 'No subdivisions are listed for this location.';
    } catch {
      if (!signal.aborted) regionStatus.textContent = 'Regional boundaries and catalog could not load.';
    }
  }

  const countryLayer = mapLayer(L,countries.map(country => feature(country.id,country.name,
    country.polygons.map(([,polygon]) => polygon))),countriesStyle,chooseCountry).addTo(map);
  countryPicker.append(...countries.map(country => new Option(country.name,country.id)));
  countryPicker.disabled = false;
  countryPicker.addEventListener('change',() => chooseCountry(countryPicker.value));
  regionPicker.addEventListener('change',() => chooseRegion(regionPicker.value));
  document.getElementById('food-reset').addEventListener('click',() => chooseCountry(''));
  const request = new URLSearchParams(location.search);
  const country = request.get('foodCountry');
  const region = request.get('foodRegion');
  if (country && byId.has(country)) {
    await chooseCountry(country);
    if (countryPicker.value === country && regions.has(region)) chooseRegion(region);
  } else {
    status.textContent = 'Select a country or territory on the map.';
  }
}

const observer = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  mountFoodMap().catch(() => {
    status.textContent = 'The Food Map could not load. Refresh the page to try again.';
  });
},{rootMargin:'240px'});
observer.observe(section);
