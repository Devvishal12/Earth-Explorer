import {getPlaceData} from './place-data.js';
import {findPlaces} from './landmark-map.js';

// Coordinates are in longitude, latitude order.
const featured = {
  IND:[
    ['Rashtrapati Bhavan',77.19972,28.61444],
    ['Taj Mahal',78.04206,27.174976],
    ['Red Fort',77.238736,28.655879],
  ],
  FRA:[['Eiffel Tower',2.29450,48.85826],['Arc de Triomphe',2.29503,48.87378]],
  GBR:[['Palace of Westminster',-.12464,51.49948],['Tower Bridge',-.0753,51.5056],['Buckingham Palace',-.14194,51.50083]],
  USA:[['United States Capitol',-77.00906,38.88994],['Statue of Liberty',-74.04444,40.68917],['Empire State Building',-73.9856,40.7483]],
  JPN:[['Tokyo Tower',139.74543,35.65858]],
  AUS:[['Parliament House',149.12442,-35.30750],['Sydney Opera House',151.21514,-33.85681]],
  EGY:[['Great Pyramid of Giza',31.13420,29.97917],['Great Sphinx of Giza',31.13758,29.97526]],
  BRA:[['National Congress of Brazil',-47.86417,-15.79980]],
  CHN:[['Hall of Supreme Harmony',116.39058,39.91698],['Temple of Heaven',116.4066,39.8822]],
  ITA:[['Colosseum',12.49224,41.89021],['Pantheon',12.4768,41.8986]],
  DEU:[['Reichstag Building',13.37614,52.51862],['Brandenburg Gate',13.3777,52.5163]],
  ARE:[['Burj Khalifa',55.27429,25.19720]],
};
const capitals = getPlaceData('country-cities.json').catch(() => ({}));

export async function discoverCountryLandmarks(country,isInside,signal) {
  const area = {name:country.name,point:country.center,landmark:false};
  if (featured[country.id]?.length) return {
    landmarks:featured[country.id].map(([name,lon,lat]) => ({name,point:[lon,lat],landmark:true})),
    fallback:area,
  };
  const data = await capitals;
  const capital = data[country.id]?.find(entry => entry[3] && isInside(entry[1],entry[2]));
  if (!capital || signal.aborted) return {landmarks:[],fallback:area};
  const [name,longitude,latitude] = capital;
  const fallback = {name,point:[longitude,latitude],landmark:false};
  try {
    const nearby = await findPlaces({latitude,longitude},AbortSignal.any([signal,AbortSignal.timeout(5500)]));
    const landmarks = [];
    for (const place of nearby) {
      const {lat,lon} = place.coordinates[0];
      if (isInside(lon,lat) && /\b(?:museum|palace|temple|tower|cathedral|monument|city hall|government house|church|mosque|basilica|building|national assembly|gate|fort)\b/i.test(place.title)) {
        landmarks.push({name:place.title,point:[lon,lat],landmark:true});
      }
    }
    return {landmarks,fallback};
  } catch {
    return {landmarks:[],fallback};
  }
}
