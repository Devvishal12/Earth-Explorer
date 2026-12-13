export async function getPlaceData(path, signal) {
  const response = await fetch('assets/' + path, {signal});
  if (!response.ok) throw new Error('Place catalog unavailable');
  return response.json();
}

export function findPlaceCountry(directory, id) {
  const iso = {KOS:'XKX',SDS:'SSD',PSX:'PSE'}[id] || id;
  return directory.find(entry => entry[2] === iso);
}

export function getCountryRegions(country, signal) {
  if (!/^[A-Z]{2}$/.test(country || '')) throw new Error('Invalid country code');
  return getPlaceData('places/' + country + '.json', signal);
}

export function normalizePlaceName(text = '') {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
}
