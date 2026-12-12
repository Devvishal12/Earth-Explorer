import {getCountryRegions, getPlaceData, normalizePlaceName} from './place-data.js';

const $ = selector => document.querySelector(selector);
const country = $('#places-country');
const region = $('#places-region');
const search = $('#places-search');
const status = $('#places-status');
const list = $('#places-list');
const previous = $('#places-previous');
const next = $('#places-next');
const pageSize = 60;
let choices = [];
let groups = [];
let page = 0;
let request = 0;
const initial = new URLSearchParams(location.search);

function updateUrl() {
  const url = new URL(location.href);
  const selected = choices[Number(region.value)];
  url.search = new URLSearchParams(country.value ? {country:country.value} : {});
  if (selected) url.searchParams.set('region',selected[0]);
  history.replaceState(null,'',url);
}

function render() {
  updateUrl();
  const selected = choices[Number(region.value)];
  const profile = $('#places-state-profile');
  profile.hidden = !selected;
  if (selected) profile.href = 'state.html?' + new URLSearchParams({country:country.value,region:selected[0]});
  const rows = selected?.[2] || [];
  const term = normalizePlaceName(search.value);
  const filtered = term ? rows.filter(row => [row[1],row[8]].some(name => normalizePlaceName(name).includes(term))) : rows;
  const pages = Math.ceil(filtered.length / pageSize);
  list.replaceChildren(...filtered.slice(page*pageSize,(page+1)*pageSize).map(row => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = 'city.html?' + new URLSearchParams({cc:country.value,place:String(row[0])});
    link.textContent = row[1];
    item.append(link);
    return item;
  }));
  if (selected) status.textContent = filtered.length ?
    new Intl.NumberFormat('en').format(filtered.length) + ' places in ' + selected[1] :
    'No places match your search in ' + selected[1] + '.';
  else if (groups.length) status.textContent = 'Select a state or region to see its cities.';
  $('#places-pagination').hidden = pages <= 1;
  previous.disabled = page === 0;
  next.disabled = page + 1 >= pages;
  $('#places-page').textContent = 'Page ' + (page+1) + ' of ' + pages;
}

async function chooseCountry(preselected) {
  const current = ++request;
  groups = [];
  choices = [];
  region.replaceChildren(new Option('Choose a state or region',''));
  region.disabled = true;
  search.value = '';
  search.disabled = true;
  page = 0;
  render();
  if (!country.value) {
    status.textContent = 'Select a country to browse its regions.';
    return;
  }
  if (!Number(country.selectedOptions[0].dataset.count)) {
    status.textContent = 'No places in this country are listed in the catalog.';
    return;
  }
  status.textContent = 'Loading states and regions…';
  try {
    const result = await getCountryRegions(country.value);
    if (request !== current) return;
    groups = result;
    choices = [null,...groups];
    region.append(...groups.map((group,i) => new Option(group[1], String(i+1))));
    region.disabled = false;
    const match = groups.findIndex(group => group[0] === preselected);
    if (match >= 0) {
      region.value = String(match+1);
      search.disabled = false;
    }
    render();
  } catch {
    if (request === current) status.textContent = 'Country catalog could not load. Select the country again to retry.';
  }
}

country.addEventListener('change', () => chooseCountry());
region.addEventListener('change', () => {
  search.value = '';
  search.disabled = !region.value;
  page = 0;
  render();
});
search.addEventListener('input', () => { page = 0; render(); });
previous.addEventListener('click', () => {page--; render(); list.querySelector('a')?.focus();});
next.addEventListener('click', () => {page++; render(); list.querySelector('a')?.focus();});

try {
  const catalog = await getPlaceData('place-catalog.json');
  country.append(...catalog.map(([code,name,,count]) => {
    const option = new Option(name,code);
    option.dataset.count = count;
    return option;
  }));
  country.disabled = false;
  const selected = initial.get('country');
  if (catalog.some(([code]) => code === selected)) country.value = selected;
  chooseCountry(initial.get('region'));
} catch {
  status.textContent = 'The country directory could not be loaded.';
}
