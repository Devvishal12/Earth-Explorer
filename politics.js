import {getPlaceData} from './place-data.js';

const picker = document.getElementById('politics-country');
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
const baseStyle = {color:'#7e9caa',weight:1,fillColor:'#3b6972',fillOpacity:.83};
const selectedStyle = {color:'#ffe2a2',weight:2,fillColor:'#c77739',fillOpacity:.92};
const missing = 'Not listed in the source.';
const world = [[-60,-180],[84,180]];

function countryFeature(country) {
  return {
    type:'Feature', id:country.id,
    properties:{name:country.name},
    geometry:{type:'MultiPolygon',coordinates:country.polygons.map(([,polygon]) => polygon)},
  };
}

function renderFacts(country, profile) {
  panel.hidden = false;
  heading.textContent = country.name;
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
  picker.append(...countries.map(({id,name}) => new Option(name,id)));
  picker.disabled = false;

  let map;
  let active;
  const layers = new Map();
  function select(id) {
    active?.setStyle(baseStyle);
    active = layers.get(id);
    const country = countryById.get(id);
    picker.value = country ? id : '';
    panel.hidden = !country;
    if (!country) {
      if (map) map.fitBounds(world,{animate:animated});
      return;
    }
    renderFacts(country,profiles?.[id]);
    if (!active) return;
    active.setStyle(selectedStyle).bringToFront();
    const bounds = active.getBounds();
    if (bounds.isValid() && bounds.getEast()-bounds.getWest() < 175) {
      map.fitBounds(bounds,{maxZoom:7,padding:[22,22],animate:animated});
    } else {
      map.setView([country.center[1],country.center[0]],2,{animate:animated});
    }
  }

  const L = window.L;
  if (L) {
    map = L.map('politics-map',{scrollWheelZoom:false,minZoom:0,maxZoom:8,zoomSnap:.25}).fitBounds(world);
    L.geoJSON(countries.map(countryFeature),{
      style:baseStyle,
      onEachFeature(feature,layer) {
        layers.set(feature.id,layer);
        const label = document.createElement('span');
        label.textContent = feature.properties.name;
        layer.bindTooltip(label,{sticky:true});
        layer.on({
          click:() => select(feature.id),
          mouseover:() => { if (layer !== active) layer.setStyle({fillOpacity:1}); },
          mouseout:() => { if (layer !== active) layer.setStyle(baseStyle); },
        });
      },
    }).addTo(map);
    map.attributionControl.setPrefix(false).addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a>');
    reset.disabled = false;
  } else {
    document.getElementById('politics-map').hidden = true;
  }
  status.textContent = profiles
    ? (map ? 'Click a country on the map or choose it from the list.' : 'Map unavailable. Choose a country from the list.')
    : 'The political profiles could not load. Refresh the page to try again.';
  picker.addEventListener('change',() => select(picker.value));
  reset.addEventListener('click',() => select(''));
  const requested = new URLSearchParams(location.search).get('country');
  if (countryById.has(requested)) select(requested);
}

mountPolitics().catch(() => {
  status.textContent = 'The country atlas could not load. Refresh the page to try again.';
});
