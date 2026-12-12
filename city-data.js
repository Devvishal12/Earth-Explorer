import {normalizePlaceName} from './place-data.js';

export async function query(host, params, signal) {
  const url = new URL('/w/api.php', host);
  url.search = new URLSearchParams({origin:'*', format:'json', formatversion:'2', ...params});
  const response = await fetch(url, {signal});
  if (!response.ok) throw new Error('City details unavailable');
  return response.json();
}

export async function cityArticle(city, signal, localName) {
  const [label,longitude,latitude,,entity] = city;
  const wikipedia = 'https://en.wikipedia.org';
  const fields = {
    action:'query', redirects:'1', prop:'extracts|pageimages|pageprops|coordinates', exintro:'1',
    explaintext:'1', exsentences:'2', piprop:'thumbnail|name', pithumbsize:'720',
  };
  const lookup = async title => (await query(wikipedia, {...fields,titles:title}, signal)).query?.pages?.[0];

  if (localName !== undefined) {
    const closeEnough = page => page && !page.missing && page.pageprops?.disambiguation === undefined &&
      page.coordinates?.some(({lat,lon}) => {
        const dx = ((lon-longitude+540)%360-180)*Math.cos(latitude*Math.PI/180);
        return Math.hypot(dx,lat-latitude)*111 < 30;
      });
    const names = [...new Set([label,localName].filter(Boolean))];
    const direct = (await query(wikipedia,{...fields,titles:names.join('|')},signal)).query?.pages?.find(closeEnough);
    if (direct) return direct;
    const nearby = await query(wikipedia,{
      action:'query', generator:'geosearch', ggscoord:latitude+'|'+longitude, ggsradius:'10000',
      ggslimit:'45', ggsnamespace:'0', prop:'coordinates|pageprops',
    },signal);
    const expected = names.map(normalizePlaceName);
    const match = nearby.query?.pages?.find(page => closeEnough(page) &&
      expected.includes(normalizePlaceName(page.title.split(/[,(]/)[0])));
    return match ? lookup(match.title) : undefined;
  }

  let page = await lookup(label);
  if (entity && page?.pageprops?.wikibase_item !== entity) {
    const data = await query('https://www.wikidata.org', {
      action:'wbgetentities', ids:entity, props:'sitelinks', sitefilter:'enwiki',
    }, signal);
    const title = data.entities?.[entity]?.sitelinks?.enwiki?.title;
    if (!title) return undefined;
    page = await lookup(title);
  }
  if (page?.missing || page?.pageprops?.disambiguation !== undefined || (entity && page?.pageprops?.wikibase_item !== entity)) return undefined;
  return page;
}

