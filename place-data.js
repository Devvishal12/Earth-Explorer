export async function getPlaceData(path) {
  const response = await fetch('assets/' + path);
  if (!response.ok) throw new Error('Place catalog unavailable');
  return response.json();
}

export function getCountryRegions(country) {
  if (!/^[A-Z]{2}$/.test(country || '')) throw new Error('Invalid country code');
  return getPlaceData('places/' + country + '.json');
}

export function normalizePlaceName(text = '') {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
}
