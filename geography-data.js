import {getPlaceData} from './place-data.js';

export const countryCatalog = getPlaceData('countries.json').then(countries =>
  countries.sort((a, b) => a.name.localeCompare(b.name))
);

export const populationCatalog = getPlaceData('country-population.json').catch(() => ({}));

const format = new Intl.NumberFormat('en');

export const display = value => Number.isFinite(value) ? format.format(value) : 'Unavailable';

export const density = (country, populations) => {
  const population = populations[country.id]?.[0];
  return Number.isFinite(population) && country.area > 0 ? Math.round(population / country.area) : null;
};
