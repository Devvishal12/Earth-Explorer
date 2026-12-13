import {getPlaceData} from './place-data.js';

const picker = document.getElementById('politics-country');
const comparePicker = document.getElementById('politics-compare-country');
const comparison = document.getElementById('politics-comparison');
const comparisonRows = comparison.querySelector('table').rows;
const governmentFilter = document.getElementById('politics-government-filter');
const legend = document.getElementById('politics-legend');
const reset = document.getElementById('politics-reset');
const status = document.getElementById('politics-status');
const panel = document.getElementById('politics-facts');
const heading = document.getElementById('politics-country-name');
const government = document.getElementById('politics-government');
const legislature = document.getElementById('politics-legislature');
const elections = document.getElementById('politics-elections');
const source = document.getElementById('politics-source');
const animated = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const archive = 'https://github.com/factbook/factbook.json/blob/144d6977b2b01ac1cbd220de754c0a005616760b/';
const baseStyle = {color:'#a2b3c0',weight:1,fillOpacity:.9,dashArray:null};
const selectedStyle = {color:'#fff3ce',weight:2.5,fillOpacity:1};
const categories = {
  republic:['Republics','#329b98'],
  monarchy:['Monarchies','#d38a48'],
  communist:['Communist party-led states','#b76093'],
  transition:['Military or transitional governments','#a58ad0'],
  other:['Other forms or territories','#799555'],
  missing:['No government data','#596476'],
};
const missing = 'Not listed in the source.';
const world = [[-60,-180],[84,180]];

function governmentCategory(id, description) {
  if (!description) return 'missing';
  if (/communist/i.test(description)) return 'communist';
  if (/^formerly\b|military regime|^in transition/i.test(description)) return 'transition';
  if (/\brepublic\b/i.test(description) || ['ARM','MHL','RUS'].includes(id)) return 'republic';
  if (/monarch(?:y|ies)|co-principality/i.test(description)) return 'monarchy';
  return 'other';
}

function countryFeature(country) {
  return {
    type:'Feature', id:country.id,
    properties:{name:country.name},
    geometry:{type:'MultiPolygon',coordinates:country.polygons.map(([,polygon]) => polygon)},
  };
}

function renderFacts(country, profile, [name,government,legislature,elections,source]) {
  name.textContent = country.name;
  const [form, parliament, methods, path] = profile || [];
  government.textContent = form || missing;
  legislature.textContent = parliament || missing;
  elections.textContent = missing;
  if (methods?.length) {
    const list = document.createElement('ul');
    for (const [chamber,method] of methods) {
      const item = document.createElement('li');
      item.textContent = chamber ? chamber + ' · ' + method : method;
      list.append(item);
    }
    elections.replaceChildren(list);
  }
  if (path) {
    const link = document.createElement('a');
    link.href = archive + path;
    link.textContent = 'World Factbook archive';
    source.replaceChildren(link);
  } else {
    source.textContent = 'No archived political profile is available for this selection.';
  }
}

async function mountPolitics() {
  const [countries, profiles] = await Promise.all([
    getPlaceData('countries.json'),
    getPlaceData('politics-profiles.json').catch(() => null),
  ]);
  countries.sort((a,b) => a.name.localeCompare(b.name));
  const countryById = new Map(countries.map(country => [country.id,country]));
  const categoryById = new Map(countries.map(({id}) => [id,governmentCategory(id,profiles?.[id]?.[0])]));
  const styleFor = id => ({...baseStyle,fillColor:categories[categoryById.get(id)][1]});
  for (const [key,[label,color]] of Object.entries(categories)) {
    governmentFilter.append(new Option(label,key));
    const item = document.createElement('li');
    const swatch = document.createElement('span');
    swatch.className = 'politics-swatch';
    swatch.style.setProperty('--category-color',color);
    swatch.setAttribute('aria-hidden','true');
    item.append(swatch,label);
    legend.append(item);
  }
  governmentFilter.disabled = !profiles;
  picker.disabled = false;

  let map;
  let active;
  let compared;
  const layers = new Map();
  function select(id) {
    if (active) active.setStyle(styleFor(active.feature.id));
    if (compared) compared.setStyle(styleFor(compared.feature.id));
    active = layers.get(id);
    const country = countryById.get(id);
    picker.value = country ? id : '';
    if (!country || comparePicker.value === id) comparePicker.value = '';
    for (const option of comparePicker.options) option.disabled = Boolean(country && option.value === id);
    comparePicker.disabled = !country;
    const second = countryById.get(comparePicker.value);
    compared = layers.get(comparePicker.value);
    comparison.hidden = !second;
    panel.hidden = !country || Boolean(second);
    comparison.parentElement.classList.toggle('politics-comparing',Boolean(second));
    map?.invalidateSize({pan:false});
    if (!country) {
      if (map) map.fitBounds(world,{animate:animated});
      return;
    }
    if (second) {
      [country,second].forEach((entry, index) => {
        const fields = Array.from(comparisonRows,row => row.cells[index+1]);
        renderFacts(entry,profiles?.[entry.id],fields);
      });
    } else {
      renderFacts(country,profiles?.[id],[heading,government,legislature,elections,source]);
    }
    if (!active) return;
    active.setStyle({...styleFor(id),...selectedStyle}).bringToFront();
    let bounds = active.getBounds();
    if (compared) {
      compared.setStyle({...styleFor(second.id),...selectedStyle,color:'#63c7fc',dashArray:'5 4'}).bringToFront();
      if (bounds.isValid()) bounds = L.latLngBounds(bounds.getSouthWest(),bounds.getNorthEast()).extend(compared.getBounds());
      else bounds = compared.getBounds();
    }
    if (bounds.isValid() && bounds.getEast()-bounds.getWest() < 175) {
      map.fitBounds(bounds,{maxZoom:7,padding:[22,22],animate:animated});
    } else if (second) {
      map.fitBounds(world,{animate:animated});
    } else {
      map.setView([country.center[1],country.center[0]],2,{animate:animated});
    }
  }

  const L = window.L;
  if (L) {
    map = L.map('politics-map',{scrollWheelZoom:false,minZoom:0,maxZoom:8,zoomSnap:.25}).fitBounds(world);
    L.geoJSON(countries.map(countryFeature),{
      style:feature => styleFor(feature.id),
      onEachFeature(feature,layer) {
        layers.set(feature.id,layer);
        const label = document.createElement('span');
        label.textContent = feature.properties.name;
        layer.bindTooltip(label,{sticky:true});
        layer.on({
          click:() => select(feature.id),
          mouseover:() => { if (layer !== active && layer !== compared) layer.setStyle({fillOpacity:1}); },
          mouseout:() => { if (layer !== active && layer !== compared) layer.setStyle(styleFor(feature.id)); },
        });
      },
    }).addTo(map);
    map.attributionControl.setPrefix(false).addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a>');
  } else {
    document.getElementById('politics-map').hidden = true;
  }
  function applyFilter() {
    const category = governmentFilter.value;
    const previous = picker.value;
    const previousComparison = comparePicker.value;
    const visible = countries.filter(({id}) => !category || categoryById.get(id) === category);
    const visibleIds = new Set(visible.map(({id}) => id));
    for (const [id,layer] of layers) {
      if (visibleIds.has(id)) layer.addTo(map);
      else layer.remove();
    }
    picker.replaceChildren(new Option('Choose a country or territory',''),
      ...visible.map(({id,name}) => new Option(name,id)));
    comparePicker.replaceChildren(new Option('Choose a second country',''),
      ...visible.map(({id,name}) => new Option(name,id)));
    if (visibleIds.has(previousComparison)) comparePicker.value = previousComparison;
    select(visibleIds.has(previous) ? previous : '');
    status.textContent = !profiles ? 'The political profiles could not load. Refresh the page to try again.' :
      visible.length + ' countries and territories shown. ' +
      (map ? 'Click the map or choose from the list.' : 'Choose from the list.');
  }
  applyFilter();
  reset.disabled = false;
  governmentFilter.addEventListener('change',applyFilter);
  picker.addEventListener('change',() => select(picker.value));
  comparePicker.addEventListener('change',() => select(picker.value));
  reset.addEventListener('click',() => {
    governmentFilter.value = '';
    picker.value = '';
    applyFilter();
  });
  const requested = new URLSearchParams(location.search).get('country');
  if (countryById.has(requested)) select(requested);
}

mountPolitics().catch(() => {
  status.textContent = 'The country atlas could not load. Refresh the page to try again.';
});
