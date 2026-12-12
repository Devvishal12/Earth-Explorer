import {query} from './city-data.js';

const wikipedia = 'https://en.wikipedia.org';
const landmarkCategories = /museums?|monuments?|landmarks?|tourist attractions|heritage sites|historic (sites|houses)|palaces|forts |temples |cathedrals|urban parks|botanical gardens|art galleries/i;
const $ = selector => document.querySelector(selector);

export async function findPlaces({titles, latitude, longitude}, signal = AbortSignal.timeout(14000)) {
  const common = {action:'query', redirects:'1', piprop:'thumbnail|name', pithumbsize:'720',
    exintro:'1', explaintext:'1', exsentences:'2'};
  const parameters = titles ? {
    prop:'coordinates|pageimages|extracts', titles:titles.join('|'),
  } : {
    prop:'coordinates|pageimages|categories', generator:'geosearch',
    ggscoord:latitude + '|' + longitude, ggsradius:'10000', ggslimit:'45', ggsnamespace:'0', cllimit:'max', clshow:'!hidden',
  };
  const data = await query(wikipedia,{...common,...parameters},signal);
  const redirects = new Map(data.query?.redirects?.map(({from,to}) => [from,to]));
  const order = titles?.map(title => redirects.get(title) || title);
  return (data.query?.pages || []).filter(place => place.coordinates?.length &&
    (titles || landmarkCategories.test(place.title) || place.categories?.some(category => landmarkCategories.test(category.title))))
    .sort((a,b) => order ? order.indexOf(a.title) - order.indexOf(b.title) : (a.index || 0) - (b.index || 0))
    .slice(0,9);
}

async function loadPlace(place, signal) {
  if (place.extract) return place;
  const data = await query(wikipedia,{
    action:'query', prop:'pageimages|extracts', pageids:String(place.pageid), piprop:'thumbnail|name', pithumbsize:'720',
    exintro:'1', explaintext:'1', exsentences:'2',
  },signal);
  return data.query?.pages?.[0] || place;
}

export async function renderLandmarkMap(city, helpers) {
  const status = $('#landmark-status');
  const surface = $('#landmark-canvas');
  const select = $('#landmark-select');
  const card = $('#landmark-card');
  const photos = $('#landmark-photos');
  try {
    if (!window.L) throw new Error('Map library unavailable');
    const places = await findPlaces(city);
    if (!places.length) {
      status.textContent = 'No mapped landmarks are available for this city.';
      return;
    }

    const L = window.L;
    surface.hidden = false;
    const map = L.map(surface,{scrollWheelZoom:false,maxZoom:19}).setView([city.latitude,city.longitude],13);
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    tiles.on('tileerror', () => {
      surface.classList.add('map-tiles-unavailable');
    });
    const points = places.map(place => [place.coordinates[0].lat,place.coordinates[0].lon]);
    const pins = places.map((place, index) => {
      const icon = L.divIcon({className:'landmark-pin',html:String(index + 1),iconSize:[28,28],iconAnchor:[14,14]});
      const marker = L.marker(points[index],{icon,title:place.title,alt:place.title}).addTo(map);
      marker.getElement().setAttribute('aria-label',place.title);
      marker.getElement().setAttribute('aria-pressed','false');
      marker.getElement().setAttribute('aria-controls','landmark-card');
      select.add(new Option(place.title,String(index)));
      return marker;
    });
    map.fitBounds(points,{padding:[24,24],maxZoom:15});
    $('#landmark-picker').hidden = false;
    status.textContent = 'Select a marker to see its photos, short info and history.';
    let active;
    let request;

    async function show(index) {
      if (!places[index]) return;
      request?.abort();
      request = new AbortController();
      const current = request;
      const signal = AbortSignal.any([current.signal,AbortSignal.timeout(15000)]);
      pins[active]?.getElement().setAttribute('aria-pressed','false');
      active = index;
      pins[index].getElement().setAttribute('aria-pressed','true');
      select.value = String(index);
      const place = places[index];
      card.hidden = false;
      $('#landmark-title').textContent = place.title;
      $('#landmark-source').href = helpers.pageUrl(place.title);
      $('#landmark-intro').textContent = 'Loading place details…';
      $('#landmark-history').textContent = 'Loading history…';
      photos.replaceChildren();
      if (place.thumbnail && place.pageimage) {
        const image = helpers.imageFigure(place.thumbnail.source,place.pageimage,place.title);
        if (image) photos.append(image);
      }

      const intro = async () => {
        try {
          const article = await loadPlace(place,signal);
          if (request !== current) return;
          $('#landmark-intro').textContent = article.extract?.trim() || 'A short introduction is unavailable.';
          if (!photos.childElementCount && article.thumbnail && article.pageimage) {
            const figure = helpers.imageFigure(article.thumbnail.source,article.pageimage,place.title);
            if (figure) photos.prepend(figure);
          }
        } catch {
          if (request === current) $('#landmark-intro').textContent = 'Place details could not be loaded.';
        }
      };
      const history = async () => {
        try {
          const index = await helpers.parseArticle(place.title,'sections',undefined,signal);
          const entry = index?.sections?.find(item => /^(history|historical background|construction|origins|early history|establishment)\b/i.test(item.line));
          const data = entry && await helpers.parseArticle(place.title,'text',entry.index,signal);
          if (request !== current) return;
          if (data?.text) {
            const doc = helpers.parseDocument(data.text);
            const paragraph = [...doc.querySelectorAll('p')].find(p => !p.closest('table,figure,aside') && p.textContent.trim().length > 65);
            if (paragraph) {
              paragraph.querySelectorAll('.reference,.mw-editsection').forEach(ref => ref.remove());
              const sentences = [...new Intl.Segmenter('en',{granularity:'sentence'}).segment(paragraph.textContent.trim())];
              $('#landmark-history').textContent = sentences.slice(0,3).map(item => item.segment).join('').trim();
              const figure = helpers.sectionPhoto(doc,place.title + ' · ' + entry.line);
              if (figure && ![...photos.querySelectorAll('figure a')].some(a => a.href === figure.querySelector('a').href)) photos.append(figure);
              return;
            }
          }
          $('#landmark-history').textContent = 'A separate history summary is unavailable. Open the place article for more.';
        } catch {
          if (request === current) $('#landmark-history').textContent = 'History could not be loaded. Open the place article for more.';
        }
      };
      await Promise.allSettled([intro(),history()]);
    }

    pins.forEach((pin,index) => pin.on('click', () => show(index)));
    select.addEventListener('change', () => {
      if (select.value === '') return;
      const index = Number(select.value);
      map.panTo(points[index]);
      show(index);
    });
  } catch {
    surface.hidden = true;
    status.textContent = 'The landmark map is unavailable. You can still browse the places below.';
  }
}
